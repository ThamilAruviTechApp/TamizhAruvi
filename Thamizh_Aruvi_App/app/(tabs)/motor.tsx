import { MotorControls, MotorStopButton } from "@/src/components/MotorControls";
import { useConnection } from "@/src/context/ConnectionContext";
import { useDebounce } from "@/src/hooks/useDebounce";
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

  const [viewMode, setViewMode] = useState<"guest" | "team">("guest");
  const [motorState, setMotorState] = useState<MotorState>({
    speed: 0,
    direction: "stop",
    isRunning: false,
  });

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

    try {
      // Send MQTT commands for immediate hardware control
      await Promise.all([
        publish("tamizhAruvi/motor/direction", direction),
        publish("tamizhAruvi/motor/command", direction.toUpperCase()),
        // Also send legacy FORWARD / STOP command for maximum firmware compatibility
        ...(isOpening ? [publish("tamizhAruvi/motor/command", "FORWARD")] : []),
        ...(direction === "stop"
          ? [
              publish("tamizhAruvi/motor/speed", "0"),
              publish("tamizhAruvi/motor/command", "STOP"),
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
          ? [FirebaseService.setDeviceState("tamizhAruvi/motor/speed", "0")]
          : []),
      ]);
    } catch (error) {
      console.error("Failed to update motor direction:", error);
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
            <View style={styles.statusCard}>
              <View style={styles.statusHeaderRow}>
                <Text style={styles.statusTitle}>Motor Telemetry</Text>
                <View style={styles.telemetryBadge}>
                  <Text style={styles.telemetryBadgeText}>LIVE SENSORS</Text>
                </View>
              </View>
              <View style={styles.statusRow}>
                <Text style={styles.statusLabel}>Drive Motion</Text>
                <Text
                  style={[styles.statusValBold, { textTransform: "uppercase" }]}
                >
                  {motorState.direction === "open" ||
                  motorState.direction === "forward"
                    ? "OPEN"
                    : "STOP"}
                </Text>
              </View>
              <View style={styles.statusRow}>
                <Text style={styles.statusLabel}>Rig State</Text>
                <Text
                  style={[
                    styles.statusValBold,
                    { color: motorState.isRunning ? "#059669" : "#64748b" },
                  ]}
                >
                  {motorState.isRunning ? "OPENING" : "STOPPED"}
                </Text>
              </View>
              <View style={styles.statusRow}>
                <Text style={styles.statusLabel}>Target Speed</Text>
                <Text style={styles.statusValBold}>
                  {motorState.isRunning
                    ? `${motorState.speed || 75}%`
                    : "0% (IDLE)"}
                </Text>
              </View>
              <View style={styles.statusRow}>
                <Text style={styles.statusLabel}>Network Mesh</Text>
                <Text
                  style={[
                    styles.statusValBold,
                    { color: isConnected ? "#059669" : "#e11d48" },
                  ]}
                >
                  {isConnected ? "ONLINE" : "DISCONNECTED"}
                </Text>
              </View>
            </View>

            {/* Dedicated STOP Button Moved Below Telemetry for Team Control */}
            <MotorStopButton
              direction={motorState.direction}
              isRunning={motorState.isRunning}
              onStop={() => handleDirectionChange("stop")}
              disabled={!isUIEnabled(isConnected)}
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
});
