import { MotorControls, MotorStopButton } from "@/src/components/MotorControls";
import { SingleNodeTelemetryCard } from "@/src/components/NodeTelemetryCard";
import { useConnection } from "@/src/context/ConnectionContext";
import { useDebounce } from "@/src/hooks/useDebounce";
import { useSingleDevicePresence } from "@/src/hooks/useDevicePresence";
import { publish } from "@/src/services/api";
import { FirebaseService } from "@/src/services/firebase";
import { isUIEnabled } from "@/src/utils/devConfig";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import {
  Dimensions,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

interface MotorState {
  speed: number;
  direction: "open" | "forward" | "reverse" | "stop";
  isRunning: boolean;
}

const VIEW_MODE_KEY = "tamizh_motor_view_mode";
const { height: SCREEN_HEIGHT } = Dimensions.get("window");

export default function MotorScreen() {
  const { isConnected } = useConnection();
  const isMotorOnline = useSingleDevicePresence("tamizhAruvi/motor/online");

  const [viewMode, setViewMode] = useState<"guest" | "team">("guest");
  const [motorState, setMotorState] = useState<MotorState>({
    speed: 0,
    direction: "stop",
    isRunning: false,
  });

  // SFX States (Smoke Power GPIO 14, Smoke Trigger GPIO 25, Lights on GPIO 27, 18, 4)
  const [smokeOn, setSmokeOn] = useState(false);
  const [lights, setLights] = useState<[boolean, boolean, boolean]>([false, false, false]);

  const debouncedSpeed = useDebounce(motorState.speed, 250);

  // Restore saved view mode preference
  useEffect(() => {
    AsyncStorage.getItem(VIEW_MODE_KEY)
      .then((saved) => {
        if (saved === "guest" || saved === "team") {
          setViewMode(saved);
        }
      })
      .catch(() => {});
  }, []);

  const handleModeChange = (mode: "guest" | "team") => {
    setViewMode(mode);
    try {
      Haptics.selectionAsync().catch(() => {});
    } catch {
      // ignore
    }
    AsyncStorage.setItem(VIEW_MODE_KEY, mode).catch(() => {});
  };

  // Load device state and subscribe to Firebase updates
  useEffect(() => {
    const unsubscribeFunctions: (() => void)[] = [];

    // Subscribe to motor state changes
    const speedUnsubscribe = FirebaseService.subscribeToDeviceState(
      "tamizhAruvi/motor/speed",
      (value) => {
        if (value !== null) {
          const parsedSpeed = parseInt(value);
          if (!isNaN(parsedSpeed)) {
            setMotorState((prev) => ({ ...prev, speed: parsedSpeed }));
          }
        }
      },
    );
    unsubscribeFunctions.push(speedUnsubscribe);

    const directionUnsubscribe = FirebaseService.subscribeToDeviceState(
      "tamizhAruvi/motor/direction",
      (value) => {
        const direction = (value || "stop") as
          | "open"
          | "forward"
          | "reverse"
          | "stop";
        setMotorState((prev) => ({
          ...prev,
          direction,
          isRunning: direction === "open" || direction === "forward",
        }));
      },
    );
    unsubscribeFunctions.push(directionUnsubscribe);

    const powerUnsubscribe = FirebaseService.subscribeToDeviceState(
      "tamizhAruvi/motor/power",
      (value) => {
        const isRunning = value === "ON";
        setMotorState((prev) => ({ ...prev, isRunning }));
      },
    );
    unsubscribeFunctions.push(powerUnsubscribe);

    // Subscribe to Smoke Machine (GPIO 14 Power, GPIO 25 0.5s Clock Pulse)
    const smokeUnsubscribe = FirebaseService.motor.subscribeSmoke((value) => {
      if (value !== null) {
        const val = value.toUpperCase();
        if (val === "DROPPING" || val === "ON") {
          setSmokeOn(true);
        } else if (val === "READY" || val === "OFF") {
          setSmokeOn(false);
        }
      }
    });
    unsubscribeFunctions.push(smokeUnsubscribe);

    // Subscribe to 3 Stage Light channels (GPIO 27, 18, 4)
    for (let i = 1; i <= 3; i++) {
      const lightUnsub = FirebaseService.motor.subscribeLight(i, (val) => {
        if (val !== null) {
          const on = val.toUpperCase() === "ON";
          setLights((prev) => {
            const next = [...prev] as [boolean, boolean, boolean];
            next[i - 1] = on;
            return next;
          });
        }
      });
      unsubscribeFunctions.push(lightUnsub);
    }

    return () => {
      unsubscribeFunctions.forEach((unsub) => unsub());
    };
  }, []);

  // Send speed updates when debounced value changes
  useEffect(() => {
    const updateSpeed = async () => {
      if (!isUIEnabled(isConnected)) return;
      try {
        // Update Firebase state (syncs across devices)
        await FirebaseService.setDeviceState(
          "tamizhAruvi/motor/speed",
          debouncedSpeed.toString(),
        );

        // Send MQTT command for hardware control
        await publish("tamizhAruvi/motor/speed", debouncedSpeed.toString());
      } catch (error) {
        console.error("Failed to update motor speed:", error);
      }
    };
    updateSpeed();
  }, [debouncedSpeed, isConnected]);

  const handleSpeedChange = async (speed: number) => {
    if (!isUIEnabled(isConnected)) return;
    setMotorState((prev) => ({ ...prev, speed }));

    try {
      // Send MQTT command for immediate hardware control
      await publish("tamizhAruvi/motor/speed", speed.toString());

      // Update Firebase state (syncs across devices)
      await FirebaseService.setDeviceState(
        "tamizhAruvi/motor/speed",
        speed.toString(),
      );
    } catch (error) {
      console.error("Failed to update motor speed:", error);
    }
  };

  const handleDirectionChange = async (direction: "open" | "stop") => {
    if (!isUIEnabled(isConnected)) return;
    const isOpening = direction === "open";
    setMotorState((prev) => ({
      ...prev,
      direction,
      isRunning: isOpening,
      speed: isOpening ? prev.speed || 75 : 0,
    }));

    if (direction === "stop") {
      setSmokeOn(false);
      setLights([false, false, false]);
    }

    try {
      // Send MQTT commands for immediate hardware control
      await Promise.all([
        publish("tamizhAruvi/motor/direction", direction),
        publish("tamizhAruvi/motor/command", direction.toUpperCase()),
        ...(isOpening ? [publish("tamizhAruvi/motor/command", "FORWARD")] : []),
        ...(direction === "stop"
          ? [
              publish("tamizhAruvi/motor/speed", "0"),
              publish("tamizhAruvi/motor/command", "STOP"),
              publish("tamizhAruvi/motor/smoke", "OFF"),
              publish("tamizhAruvi/motor/lights/all", "OFF"),
              publish("tamizhAruvi/system/emergency-stop", "TRIGGERED"),
            ]
          : []),
      ]);

      // Update Firebase state (syncs across devices)
      await Promise.all([
        FirebaseService.setDeviceState(
          "tamizhAruvi/motor/direction",
          direction,
        ),
        FirebaseService.setDeviceState(
          "tamizhAruvi/motor/status",
          isOpening ? "RUNNING" : "STOPPED",
        ),
        FirebaseService.setDeviceState(
          "tamizhAruvi/motor/power",
          isOpening ? "ON" : "OFF",
        ),
        ...(direction === "stop"
          ? [
              FirebaseService.setDeviceState("tamizhAruvi/motor/speed", "0"),
              FirebaseService.motor.emergencyStop(),
            ]
          : []),
      ]);
    } catch (error) {
      console.error("Failed to update motor direction:", error);
    }
  };

  const handleSmokeRelease = async () => {
    if (!isUIEnabled(isConnected) || smokeOn) return;
    setSmokeOn(true);

    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
      await Promise.all([
        publish("tamizhAruvi/motor/smoke", "DROP"),
        FirebaseService.motor.setSmoke("ON"),
      ]);
    } catch (e) {
      console.error("Failed to trigger smoke drop pulse:", e);
    }

    // Auto-return button to normal ready state after 0.5s clock pulse
    setTimeout(() => {
      setSmokeOn(false);
      FirebaseService.motor.setSmoke("OFF").catch(() => {});
    }, 600);
  };

  const handleAllLightsToggle = async (on: boolean) => {
    if (!isUIEnabled(isConnected)) return;
    setLights([on, on, on]);
    try {
      Haptics.selectionAsync().catch(() => {});
      await Promise.all([
        publish("tamizhAruvi/motor/lights/all", on ? "ON" : "OFF"),
        FirebaseService.motor.setLightsAll(on ? "ON" : "OFF"),
      ]);
    } catch (e) {
      console.error("Failed to toggle all lights:", e);
    }
  };

  const handleLightToggle = async (index: 1 | 2 | 3) => {
    if (!isUIEnabled(isConnected)) return;
    const current = lights[index - 1];
    const next = !current;
    setLights((prev) => {
      const copy = [...prev] as [boolean, boolean, boolean];
      copy[index - 1] = next;
      return copy;
    });
    try {
      Haptics.selectionAsync().catch(() => {});
      await Promise.all([
        publish(`tamizhAruvi/motor/lights/${index}`, next ? "ON" : "OFF"),
        FirebaseService.motor.setLight(index, next ? "ON" : "OFF"),
      ]);
    } catch (e) {
      console.error(`Failed to toggle light ${index}:`, e);
    }
  };

  const renderModeToggle = () => (
    <View style={styles.toggleRow}>
      <View style={styles.togglePill}>
        <TouchableOpacity
          style={[
            styles.toggleBtn,
            viewMode === "guest" && styles.toggleBtnActiveGuest,
          ]}
          onPress={() => handleModeChange("guest")}
          activeOpacity={0.7}
          accessibilityLabel="Switch to Guest View"
          accessibilityRole="button"
        >
          <Ionicons
            name="sparkles"
            size={14}
            color={viewMode === "guest" ? "#059669" : "#64748b"}
            style={{ marginRight: 6 }}
          />
          <Text
            style={[
              styles.toggleText,
              viewMode === "guest" && styles.toggleTextActiveGuest,
            ]}
          >
            Guest View
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.toggleBtn,
            viewMode === "team" && styles.toggleBtnActiveTeam,
          ]}
          onPress={() => handleModeChange("team")}
          activeOpacity={0.7}
          accessibilityLabel="Switch to Team View"
          accessibilityRole="button"
        >
          <Ionicons
            name="construct-outline"
            size={14}
            color={viewMode === "team" ? "#4f46e5" : "#64748b"}
            style={{ marginRight: 6 }}
          />
          <Text
            style={[
              styles.toggleText,
              viewMode === "team" && styles.toggleTextActiveTeam,
            ]}
          >
            Team View
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={[]}>
      <StatusBar style="dark" />
      <ScrollView
        showsVerticalScrollIndicator={false}
        style={styles.scrollView}
        contentContainerStyle={styles.content}
      >
        {viewMode === "guest" ? (
          <>
            {/* Full viewport for guest: Only header and grand Launch button */}
            <View style={styles.guestViewportWrapper}>
              <View style={styles.guestHeader}>
                <Text style={styles.guestPretitle}>தமிழருவி 2026</Text>
                <Text style={styles.guestTitle}>இதழ் வெளியீடு</Text>
                <Text style={styles.guestSubtitle}>
                  Thamizharuvi 2026 - Book Launch
                </Text>
              </View>

              <MotorControls
                speed={motorState.speed}
                direction={motorState.direction}
                isRunning={motorState.isRunning}
                onSpeedChange={handleSpeedChange}
                onDirectionChange={handleDirectionChange}
                disabled={!isUIEnabled(isConnected)}
                viewMode="guest"
                showStopButton={false}
              />
            </View>

            {/* Subtle toggle moved down below the viewport: scroll down to access */}
            <View style={styles.scrollDownToggleSection}>
              <View style={styles.scrollIndicator}>
                <Ionicons name="chevron-down" size={14} color="#94a3b8" />
                <Text style={styles.scrollIndicatorText}>OPERATOR SWITCH</Text>
              </View>
              {renderModeToggle()}
            </View>
          </>
        ) : (
          <>
            {/* Team View: Mode Toggle easily accessible at the top */}
            {renderModeToggle()}

            {/* Screen Header */}
            <View style={styles.header}>
              <Text style={styles.title}>Book Launch</Text>
              <Text style={styles.subtitle}>
                Curtain Reveal Rig & Hydraulic Lift Controller
              </Text>
            </View>

            {/* Motor Controls (Rig launch for Team) */}
            <MotorControls
              speed={motorState.speed}
              direction={motorState.direction}
              isRunning={motorState.isRunning}
              onSpeedChange={handleSpeedChange}
              onDirectionChange={handleDirectionChange}
              disabled={!isUIEnabled(isConnected)}
              viewMode="team"
              showStopButton={false}
            />

            {/* Status & Telemetry Display */}
            {/* Dedicated STOP Button Directly Below Motor Controls */}
            <MotorStopButton
              direction={motorState.direction}
              isRunning={motorState.isRunning}
              onStop={() => handleDirectionChange("stop")}
              disabled={!isUIEnabled(isConnected)}
            />

            {/* Stage SFX Card (Smoke Machine & Stage Lights) */}
            <View style={styles.sfxCard}>
              <View style={styles.sfxCardHeaderRow}>
                <View style={styles.sfxTitleWithIcon}>
                  <Ionicons name="sparkles" size={16} color="#d97706" />
                  <Text style={styles.sfxCardTitle}>Stage FX Controls</Text>
                </View>
                <View style={styles.sfxHeaderBadge}>
                  <Text style={styles.sfxHeaderBadgeText}>AUX RELAYS</Text>
                </View>
              </View>

              {/* 1. Smoke / Fog Machine Module (GPIO 14 Power, GPIO 25 0.5s Clock Pulse) */}
              <View style={styles.sfxModuleBox}>
                <View style={styles.moduleHeaderRow}>
                  <View style={styles.moduleTitleRow}>
                    <Ionicons
                      name="cloudy"
                      size={15}
                      color={smokeOn ? "#d97706" : "#64748b"}
                    />
                    <Text style={styles.moduleTitle}>Fog Machine</Text>
                    <View style={styles.pinTagPower}>
                      <Text style={styles.pinTagPowerText}>PWR: P14 (ALWAYS ON)</Text>
                    </View>
                    <View style={styles.pinTagTrigger}>
                      <Text style={styles.pinTagTriggerText}>CLOCK: P25 (0.5s LOW)</Text>
                    </View>
                  </View>

                  <View
                    style={[
                      styles.sfxStatusBadge,
                      { backgroundColor: smokeOn ? "#fef3c7" : "#f1f5f9" },
                    ]}
                  >
                    <View
                      style={[
                        styles.sfxStatusDot,
                        { backgroundColor: smokeOn ? "#d97706" : "#94a3b8" },
                      ]}
                    />
                    <Text
                      style={[
                        styles.sfxStatusBadgeText,
                        { color: smokeOn ? "#b45309" : "#64748b" },
                      ]}
                    >
                      {smokeOn ? "0.5s LOW PULSE" : "READY (P25 HIGH)"}
                    </Text>
                  </View>
                </View>

                {/* Single Fog Drop Clock Trigger Button */}
                <TouchableOpacity
                  style={[
                    styles.fogToggleBtn,
                    smokeOn ? styles.fogToggleBtnActive : styles.fogToggleBtnInactive,
                    (!isUIEnabled(isConnected) || smokeOn) && styles.buttonDisabled,
                  ]}
                  onPress={handleSmokeRelease}
                  disabled={!isUIEnabled(isConnected) || smokeOn}
                  activeOpacity={0.85}
                  accessibilityLabel={smokeOn ? "Dropping Fog (0.5s Low Pulse Active)" : "Release Fog Drop Clock Pulse"}
                  accessibilityRole="button"
                >
                  <View
                    style={[
                      styles.fogIconWrap,
                      smokeOn ? styles.fogIconWrapActive : styles.fogIconWrapInactive,
                    ]}
                  >
                    <Ionicons
                      name={smokeOn ? "cloudy" : "cloudy-outline"}
                      size={20}
                      color={smokeOn ? "#ffffff" : "#d97706"}
                    />
                  </View>

                  <View style={styles.fogBtnTextGroup}>
                    <Text
                      style={[
                        styles.fogMainText,
                        smokeOn ? styles.fogMainTextActive : styles.fogMainTextInactive,
                      ]}
                    >
                      {smokeOn ? "DROPPING FOG (0.5s LOW)..." : "RELEASE FOG DROP (0.5s PULSE)"}
                    </Text>
                    <Text
                      style={[
                        styles.fogSubText,
                        smokeOn ? styles.fogSubTextActive : styles.fogSubTextInactive,
                      ]}
                    >
                      {smokeOn
                        ? "P25 LOW active • Fog releasing on drop pulse..."
                        : "P25 idle HIGH • Tap to drop 0.5s LOW clock signal"}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.fogSwitchIndicator,
                      smokeOn
                        ? styles.fogSwitchIndicatorActive
                        : styles.fogSwitchIndicatorInactive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.fogSwitchText,
                        smokeOn
                          ? styles.fogSwitchTextActive
                          : styles.fogSwitchTextInactive,
                      ]}
                    >
                      {smokeOn ? "PULSE" : "DROP"}
                    </Text>
                  </View>
                </TouchableOpacity>
              </View>

              {/* 2. Stage Lights Module (GPIO 27, 18, 4) */}
              <View style={[styles.sfxModuleBox, { marginTop: 10 }]}>
                <View style={styles.moduleHeaderRow}>
                  <View style={styles.moduleTitleRow}>
                    <Ionicons
                      name="sunny"
                      size={15}
                      color={lights.some(Boolean) ? "#d97706" : "#64748b"}
                    />
                    <Text style={styles.moduleTitle}>Stage Spotlights</Text>
                  </View>

                  <TouchableOpacity
                    style={[
                      styles.allLightsBtn,
                      lights.every(Boolean) ? styles.allLightsBtnOn : styles.allLightsBtnOff,
                      !isUIEnabled(isConnected) && styles.buttonDisabled,
                    ]}
                    onPress={() => handleAllLightsToggle(!lights.every(Boolean))}
                    disabled={!isUIEnabled(isConnected)}
                    activeOpacity={0.8}
                  >
                    <Ionicons
                      name={lights.every(Boolean) ? "flash" : "flash-outline"}
                      size={12}
                      color={lights.every(Boolean) ? "#b45309" : "#64748b"}
                    />
                    <Text
                      style={[
                        styles.allLightsBtnText,
                        { color: lights.every(Boolean) ? "#b45309" : "#475569" },
                      ]}
                    >
                      {lights.every(Boolean) ? "ALL LIGHTS ON" : "ALL OFF"}
                    </Text>
                  </TouchableOpacity>
                </View>

                {/* 3 Compact Symmetrical Spotlight Buttons */}
                <View style={styles.lightChannelsRow}>
                  {[
                    { id: 1, pin: 27, label: "Spot 1" },
                    { id: 2, pin: 18, label: "Spot 2" },
                    { id: 3, pin: 4, label: "Spot 3" },
                  ].map((item) => {
                    const isOn = lights[item.id - 1];
                    return (
                      <TouchableOpacity
                        key={item.id}
                        style={[
                          styles.lightPill,
                          isOn ? styles.lightPillActive : styles.lightPillInactive,
                          !isUIEnabled(isConnected) && styles.buttonDisabled,
                        ]}
                        onPress={() => handleLightToggle(item.id as 1 | 2 | 3)}
                        disabled={!isUIEnabled(isConnected)}
                        activeOpacity={0.8}
                      >
                        <View style={styles.lightPillTopRow}>
                          <View
                            style={[
                              styles.lightDot,
                              { backgroundColor: isOn ? "#d97706" : "#cbd5e1" },
                            ]}
                          />
                          <Text
                            style={[
                              styles.lightPinLabel,
                              { color: isOn ? "#b45309" : "#94a3b8" },
                            ]}
                          >
                            P{item.pin}
                          </Text>
                        </View>
                        <Ionicons
                          name={isOn ? "bulb" : "bulb-outline"}
                          size={18}
                          color={isOn ? "#d97706" : "#94a3b8"}
                          style={{ marginVertical: 3 }}
                        />
                        <Text
                          style={[
                            styles.lightPillName,
                            { color: isOn ? "#0f172a" : "#64748b" },
                          ]}
                          numberOfLines={1}
                        >
                          {item.label}
                        </Text>
                        <View
                          style={[
                            styles.lightStatusBadge,
                            { backgroundColor: isOn ? "#fef3c7" : "#e2e8f0" },
                          ]}
                        >
                          <Text
                            style={[
                              styles.lightStatusBadgeText,
                              { color: isOn ? "#b45309" : "#64748b" },
                            ]}
                          >
                            {isOn ? "ON" : "OFF"}
                          </Text>
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            </View>

            {/* Unified Launch Rig Telemetry & Network Card */}
            <SingleNodeTelemetryCard
              title="Launch Rig"
              deviceName="Book Reveal Winch Driver"
              isOnline={isMotorOnline}
              topic="tamizhAruvi/motor/online"
              icon="rocket-outline"
              subtitle="ESP32 Launch Rig: Motor (P26), Smoke (P14, P25), Lights (P27,18,4)"
              extraRows={[
                {
                  label: "Motor Rig",
                  value: motorState.isRunning ? "FORWARD / RUNNING (P26)" : "STOPPED / IDLE (P26)",
                  color: motorState.isRunning ? "#059669" : "#64748b",
                  bold: true,
                },
                {
                  label: "Target Speed",
                  value: motorState.isRunning ? `${motorState.speed || 75}%` : "0% (IDLE)",
                  bold: true,
                },
                {
                  label: "Smoke Machine",
                  value: smokeOn
                    ? "0.5s LOW PULSE ACTIVE (P25 LOW, P14 PWR)"
                    : "READY / IDLE (P25 HIGH, P14 PWR)",
                  color: smokeOn ? "#d97706" : "#64748b",
                  bold: true,
                },
                {
                  label: "Stage Lights",
                  value: `${lights.filter(Boolean).length} / 3 Active (P27, P18, P4)`,
                  color: lights.some(Boolean) ? "#f59e0b" : "#64748b",
                  bold: true,
                },
                {
                  label: "Network Mesh",
                  value: isConnected ? "ONLINE (Synced)" : "DISCONNECTED",
                  color: isConnected ? "#059669" : "#e11d48",
                  bold: true,
                },
              ]}
            />
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f8fafc",
  },
  scrollView: {
    flex: 1,
  },
  content: {
    padding: 16,
    paddingBottom: Platform.OS === "android" ? 90 : 70,
    flexGrow: 1,
  },

  // Guest Viewport Wrapper - Fills the viewport so only the launch button is visible
  guestViewportWrapper: {
    minHeight: Math.max(540, SCREEN_HEIGHT - (Platform.OS === "android" ? 170 : 150)),
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: 10,
  },

  // Scroll Down Toggle Section for Guest View
  scrollDownToggleSection: {
    paddingTop: 60,
    paddingBottom: Platform.OS === "android" ? 70 : 50,
    alignItems: "center",
    justifyContent: "center",
  },
  scrollIndicator: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginBottom: 10,
    opacity: 0.6,
  },
  scrollIndicatorText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#94a3b8",
    letterSpacing: 1,
  },

  // Subtle Mode Switcher
  toggleRow: {
    alignItems: "center",
    marginBottom: 16,
    marginTop: 2,
  },
  togglePill: {
    flexDirection: "row",
    backgroundColor: "#e2e8f0",
    borderRadius: 24,
    padding: 4,
    borderWidth: 1,
    borderColor: "#cbd5e1",
  },
  toggleBtn: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 7,
    paddingHorizontal: 16,
    borderRadius: 20,
  },
  toggleBtnActiveGuest: {
    backgroundColor: "#ffffff",
    shadowColor: "#059669",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 3,
    elevation: 2,
  },
  toggleBtnActiveTeam: {
    backgroundColor: "#ffffff",
    shadowColor: "#4f46e5",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 3,
    elevation: 2,
  },
  toggleText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#64748b",
  },
  toggleTextActiveGuest: {
    color: "#059669",
    fontWeight: "800",
  },
  toggleTextActiveTeam: {
    color: "#4f46e5",
    fontWeight: "800",
  },

  // Guest Header
  guestHeader: {
    alignItems: "center",
    marginBottom: 14,
  },
  guestPretitle: {
    fontSize: 11,
    fontWeight: "800",
    color: "#d97706",
    letterSpacing: 2,
    textTransform: "uppercase",
    marginBottom: 4,
  },
  guestTitle: {
    fontSize: 24,
    fontWeight: "900",
    color: "#0f172a",
    textAlign: "center",
    letterSpacing: -0.4,
    marginBottom: 4,
  },
  guestSubtitle: {
    fontSize: 12,
    fontWeight: "600",
    color: "#64748b",
    textAlign: "center",
  },

  // Team Header
  header: {
    alignItems: "center",
    marginBottom: 16,
  },
  title: {
    fontSize: 22,
    fontWeight: "800",
    color: "#0f172a",
    textAlign: "center",
    marginBottom: 4,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 12,
    fontWeight: "500",
    color: "#64748b",
    textAlign: "center",
  },

  // Telemetry Card in Team View
  statusCard: {
    backgroundColor: "#ffffff",
    padding: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    marginTop: 16,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  statusHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  statusTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: "#0f172a",
    letterSpacing: -0.2,
  },
  telemetryBadge: {
    backgroundColor: "#f1f5f9",
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  telemetryBadgeText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#475569",
    letterSpacing: 0.5,
  },
  statusRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 5,
    borderBottomWidth: 1,
    borderBottomColor: "#f8fafc",
  },
  statusLabel: {
    fontSize: 12,
    fontWeight: "500",
    color: "#64748b",
  },
  statusValBold: {
    fontSize: 12,
    fontWeight: "800",
    color: "#0f172a",
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },
  buttonDisabled: {
    opacity: 0.45,
  },

  // SFX Card Styles
  sfxCard: {
    backgroundColor: "#ffffff",
    borderRadius: 18,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  sfxCardHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  sfxTitleWithIcon: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  sfxCardTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: "#0f172a",
    letterSpacing: -0.2,
  },
  sfxHeaderBadge: {
    backgroundColor: "#fef3c7",
    borderWidth: 1,
    borderColor: "#fde68a",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  sfxHeaderBadgeText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#b45309",
    letterSpacing: 0.5,
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },
  sfxModuleBox: {
    backgroundColor: "#f8fafc",
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: "#f1f5f9",
  },
  moduleHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  moduleTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  moduleTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#1e293b",
  },
  pinTagPower: {
    backgroundColor: "#fef3c7",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginLeft: 2,
    borderWidth: 0.5,
    borderColor: "#fde68a",
  },
  pinTagPowerText: {
    fontSize: 9.5,
    fontWeight: "800",
    color: "#b45309",
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },
  pinTagTrigger: {
    backgroundColor: "#e0e7ff",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginLeft: 2,
    borderWidth: 0.5,
    borderColor: "#c7d2fe",
  },
  pinTagTriggerText: {
    fontSize: 9.5,
    fontWeight: "800",
    color: "#4338ca",
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },
  sfxStatusBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    gap: 5,
  },
  sfxStatusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  sfxStatusBadgeText: {
    fontSize: 10,
    fontWeight: "800",
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },
  fogToggleBtn: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1.5,
    gap: 12,
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 5,
    elevation: 2,
  },
  fogToggleBtnInactive: {
    backgroundColor: "#ffffff",
    borderColor: "#e2e8f0",
  },
  fogToggleBtnActive: {
    backgroundColor: "#fffbeb",
    borderColor: "#f59e0b",
    shadowColor: "#f59e0b",
    shadowOpacity: 0.2,
  },
  fogIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  fogIconWrapInactive: {
    backgroundColor: "#fffbeb",
    borderWidth: 1,
    borderColor: "#fde68a",
  },
  fogIconWrapActive: {
    backgroundColor: "#d97706",
  },
  fogBtnTextGroup: {
    flex: 1,
  },
  fogMainText: {
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: -0.2,
  },
  fogMainTextInactive: {
    color: "#1e293b",
  },
  fogMainTextActive: {
    color: "#92400e",
  },
  fogSubText: {
    fontSize: 11,
    marginTop: 2,
    lineHeight: 14,
  },
  fogSubTextInactive: {
    color: "#64748b",
  },
  fogSubTextActive: {
    color: "#b45309",
  },
  fogSwitchIndicator: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  fogSwitchIndicatorInactive: {
    backgroundColor: "#f1f5f9",
  },
  fogSwitchIndicatorActive: {
    backgroundColor: "#d97706",
  },
  fogSwitchText: {
    fontSize: 11,
    fontWeight: "800",
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },
  fogSwitchTextInactive: {
    color: "#64748b",
  },
  fogSwitchTextActive: {
    color: "#ffffff",
  },
  allLightsBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  allLightsBtnOn: {
    backgroundColor: "#fef3c7",
    borderColor: "#fde68a",
  },
  allLightsBtnOff: {
    backgroundColor: "#ffffff",
    borderColor: "#e2e8f0",
  },
  allLightsBtnText: {
    fontSize: 10,
    fontWeight: "800",
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },
  lightChannelsRow: {
    flexDirection: "row",
    gap: 8,
  },
  lightPill: {
    flex: 1,
    backgroundColor: "#ffffff",
    borderRadius: 10,
    borderWidth: 1.5,
    paddingVertical: 8,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  lightPillActive: {
    backgroundColor: "#fffbeb",
    borderColor: "#f59e0b",
    shadowColor: "#f59e0b",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 3,
    elevation: 2,
  },
  lightPillInactive: {
    backgroundColor: "#ffffff",
    borderColor: "#e2e8f0",
  },
  lightPillTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginBottom: 2,
  },
  lightDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  lightPinLabel: {
    fontSize: 9,
    fontWeight: "800",
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },
  lightPillName: {
    fontSize: 12,
    fontWeight: "700",
    marginBottom: 4,
    textAlign: "center",
  },
  lightStatusBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 4,
  },
  lightStatusBadgeText: {
    fontSize: 9,
    fontWeight: "800",
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
  },
});
