import { BrightnessSlider } from "@/src/components/BrightnessSlider";
import { LampButton } from "@/src/components/LampButton";
import { SingleNodeTelemetryCard } from "@/src/components/NodeTelemetryCard";
import { useConnection } from "@/src/context/ConnectionContext";
import { useDebounce } from "@/src/hooks/useDebounce";
import { useSingleDevicePresence } from "@/src/hooks/useDevicePresence";
import { publish } from "@/src/services/api";
import { FirebaseService } from "@/src/services/firebase";
import { isUIEnabled } from "@/src/utils/devConfig";
import { MqttTopics } from "@/src/utils/topics";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef, useState } from "react";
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

interface LampState {
  id: number;
  isOn: boolean;
  isPending: boolean;
}

// Button -> Physical Lamp mapping pattern:
// Button 1 -> Lamp 1
// Button 2 -> Lamp 2
// Button 3 -> Lamp 3
// Button 4 -> Lamp 4
// Button 5 -> Lamp 6
// Button 6 -> Lamp 7
// Button 7 -> Lamp 8
// Button 8 -> Lamp 9
// Button 9 -> Lamp 9
const BUTTON_TO_LAMP_MAP: Record<number, number> = {
  1: 1,
  2: 2,
  3: 3,
  4: 4,
  5: 6,
  6: 7,
  7: 8,
  8: 9,
  9: 9,
};

// Physical Lamp -> Buttons that control and display it
const LAMP_TO_BUTTONS_MAP: Record<number, number[]> = {
  1: [1],
  2: [2],
  3: [3],
  4: [4],
  5: [], // Lamp 5 is skipped
  6: [5],
  7: [6],
  8: [7],
  9: [8, 9],
};

const VIEW_MODE_KEY = "tamizh_lamps_view_mode";
const { height: SCREEN_HEIGHT } = Dimensions.get("window");

export default function OilLampsScreen() {
  const { isConnected } = useConnection();
  const isLampOnline = useSingleDevicePresence("tamizhAruvi/lamps/online");

  const [viewMode, setViewMode] = useState<"guest" | "team">("guest");
  const [lamps, setLamps] = useState<LampState[]>(
    Array.from({ length: 9 }, (_, i) => ({
      id: i + 1,
      isOn: false,
      isPending: false,
    })),
  );

  const [brightness, setBrightness] = useState<number>(35);
  const debouncedBrightness = useDebounce(brightness, 250);

  const isFirstLoad = useRef(true);

  // Restore saved view mode preference
  useEffect(() => {
    AsyncStorage.getItem(VIEW_MODE_KEY)
      .then((saved) => {
        if (saved === "guest" || saved === "team") {
          setViewMode(saved);
        }
      })
      .catch(() => { });
  }, []);

  const handleModeChange = (mode: "guest" | "team") => {
    setViewMode(mode);
    try {
      Haptics.selectionAsync().catch(() => { });
    } catch {
      // ignore
    }
    AsyncStorage.setItem(VIEW_MODE_KEY, mode).catch(() => { });
  };

  // Subscribe to Firebase state changes & initial load
  useEffect(() => {
    const unsubscribeFunctions: (() => void)[] = [];

    for (let physicalLampId = 1; physicalLampId <= 9; physicalLampId++) {
      const unsubscribe = FirebaseService.subscribeToDeviceState(
        `tamizhAruvi/lamps/lamp${physicalLampId}`,
        (value) => {
          if (isFirstLoad.current) return;
          const isOn = value === "ON";
          const affectedButtons = LAMP_TO_BUTTONS_MAP[physicalLampId] || [];
          if (affectedButtons.length === 0) return;

          setLamps((prev) =>
            prev.map((lamp) =>
              affectedButtons.includes(lamp.id)
                ? { ...lamp, isOn, isPending: false }
                : lamp,
            ),
          );
        },
      );
      unsubscribeFunctions.push(unsubscribe);

      // Initial fetch of physical lamp state to sync UI
      FirebaseService.getDeviceState(
        `tamizhAruvi/lamps/lamp${physicalLampId}`,
      ).then((val) => {
        if (val !== null) {
          const isOn = val === "ON";
          const affectedButtons = LAMP_TO_BUTTONS_MAP[physicalLampId] || [];
          if (affectedButtons.length > 0) {
            setLamps((prev) =>
              prev.map((lamp) =>
                affectedButtons.includes(lamp.id)
                  ? { ...lamp, isOn, isPending: false }
                  : lamp,
              ),
            );
          }
        }
      });
    }

    // Subscribe to Brightness
    const unsubscribeBrightness = FirebaseService.subscribeToDeviceState(
      "tamizhAruvi/lamps/brightness",
      (value) => {
        if (value !== null) {
          const parsed = parseInt(value, 10);
          if (!isNaN(parsed)) {
            setBrightness(Math.max(0, Math.min(100, parsed)));
          }
        }
      },
    );
    unsubscribeFunctions.push(unsubscribeBrightness);

    // Initial fetch of brightness
    FirebaseService.getDeviceState("tamizhAruvi/lamps/brightness").then(
      (val) => {
        if (val) {
          const parsed = parseInt(val, 10);
          if (!isNaN(parsed)) {
            setBrightness(Math.max(0, Math.min(100, parsed)));
          }
        }
      },
    );

    isFirstLoad.current = false;

    return () => unsubscribeFunctions.forEach((unsub) => unsub());
  }, []);

  // Publish brightness changes when debounced value updates
  useEffect(() => {
    if (!isUIEnabled(isConnected)) return;
    const updateBrightness = async () => {
      try {
        const strVal = debouncedBrightness.toString();
        await Promise.all([
          FirebaseService.setDeviceState(
            "tamizhAruvi/lamps/brightness",
            strVal,
          ),
          publish("kirus-108lights/lamps/brightness", strVal),
          publish("tamizhAruvi/lamps/brightness", strVal),
        ]);
      } catch (err) {
        console.error("Failed to update lamp brightness:", err);
      }
    };
    updateBrightness();
  }, [debouncedBrightness, isConnected]);

  const handleBrightnessChange = (val: number) => {
    if (!isUIEnabled(isConnected)) return;
    setBrightness(val);
  };

  // Toggle a single lamp button according to mapping
  const handleLampToggle = async (buttonId: number) => {
    if (!isUIEnabled(isConnected)) return;

    const targetLampId = BUTTON_TO_LAMP_MAP[buttonId] ?? buttonId;
    const affectedButtons = LAMP_TO_BUTTONS_MAP[targetLampId] ?? [buttonId];

    const currentButton = lamps.find((lamp) => lamp.id === buttonId);
    const newStatus = !currentButton?.isOn;
    const statusText = newStatus ? "ON" : "OFF";

    // Optimistic UI update: sync all buttons controlling this physical lamp
    setLamps((prev) =>
      prev.map((lamp) =>
        affectedButtons.includes(lamp.id)
          ? { ...lamp, isOn: newStatus, isPending: true }
          : lamp,
      ),
    );

    try {
      // Update Firebase for target physical lamp
      await FirebaseService.setDeviceState(
        `tamizhAruvi/lamps/lamp${targetLampId}`,
        statusText,
      );
      // Update MQTT topic for target physical lamp
      await publish(MqttTopics.LAMPS.POWER(targetLampId), statusText);

      // Remove pending status
      setLamps((prev) =>
        prev.map((lamp) =>
          affectedButtons.includes(lamp.id)
            ? { ...lamp, isPending: false }
            : lamp,
        ),
      );
    } catch (error) {
      console.error(
        `Failed to toggle physical lamp ${targetLampId} (button ${buttonId}):`,
        error,
      );
      // Revert UI on error
      setLamps((prev) =>
        prev.map((lamp) =>
          affectedButtons.includes(lamp.id)
            ? { ...lamp, isOn: !newStatus, isPending: false }
            : lamp,
        ),
      );
    }
  };

  // Toggle all lamps
  const handleAllLampsToggle = async (turnOn: boolean) => {
    if (!isUIEnabled(isConnected)) return;

    const statusText = turnOn ? "ON" : "OFF";
    setLamps((prev) =>
      prev.map((lamp) => ({ ...lamp, isOn: turnOn, isPending: true })),
    );

    try {
      const promises = [];
      if (turnOn) {
        // Ignite all mapped physical lamps (1, 2, 3, 4, 6, 7, 8, 9)
        const controlledLampIds = Array.from(
          new Set(Object.values(BUTTON_TO_LAMP_MAP)),
        );
        for (const lampId of controlledLampIds) {
          promises.push(
            FirebaseService.setDeviceState(
              `tamizhAruvi/lamps/lamp${lampId}`,
              "ON",
            ),
          );
          promises.push(publish(MqttTopics.LAMPS.POWER(lampId), "ON"));
        }
        // Ensure unmapped lamp 5 is OFF
        promises.push(
          FirebaseService.setDeviceState("tamizhAruvi/lamps/lamp5", "OFF"),
        );
        promises.push(publish(MqttTopics.LAMPS.POWER(5), "OFF"));
      } else {
        // Extinguish all physical lamps (1 through 9)
        for (let i = 1; i <= 9; i++) {
          promises.push(
            FirebaseService.setDeviceState(
              `tamizhAruvi/lamps/lamp${i}`,
              "OFF",
            ),
          );
          promises.push(publish(MqttTopics.LAMPS.POWER(i), "OFF"));
        }
      }
      await Promise.all(promises);

      setLamps((prev) => prev.map((lamp) => ({ ...lamp, isPending: false })));
    } catch (error) {
      console.error("Failed to toggle all lamps:", error);
      setLamps((prev) =>
        prev.map((lamp) => ({ ...lamp, isOn: !turnOn, isPending: false })),
      );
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

  const renderLampTree = (variant: "circle" | "image") => {
    const isGuest = variant === "image";
    const horizontalBranchStyle = [
      styles.horizontalBranch,
      isGuest && styles.horizontalBranchGuest,
    ];
    const verticalBranchStyle = [
      styles.verticalBranch,
      isGuest && styles.verticalBranchGuest,
    ];

    return (
      <View style={[styles.treeContainer, isGuest && styles.guestTreeContainer]}>
        {/* Row 1: Single centered (Lamp 1) */}
        <View style={styles.centeredRow}>
          <LampButton
            id={lamps[0].id}
            isOn={lamps[0].isOn}
            onToggle={() => handleLampToggle(lamps[0].id)}
            isPending={lamps[0].isPending}
            size={isGuest ? 90 : 85}
            variant={variant}
          />
        </View>
        <View style={verticalBranchStyle} />

        {/* Row 2: Horizontal pair (Lamps 2 & 3) */}
        <View style={styles.rowContainer}>
          <LampButton
            id={lamps[1].id}
            isOn={lamps[1].isOn}
            onToggle={() => handleLampToggle(lamps[1].id)}
            isPending={lamps[1].isPending}
            size={isGuest ? 90 : 85}
            variant={variant}
          />
          <View style={horizontalBranchStyle} />
          <LampButton
            id={lamps[2].id}
            isOn={lamps[2].isOn}
            onToggle={() => handleLampToggle(lamps[2].id)}
            isPending={lamps[2].isPending}
            size={isGuest ? 90 : 85}
            variant={variant}
          />
        </View>
        <View style={verticalBranchStyle} />

        {/* Row 3: Single centered (Lamp 4) */}
        <View style={styles.centeredRow}>
          <LampButton
            id={lamps[3].id}
            isOn={lamps[3].isOn}
            onToggle={() => handleLampToggle(lamps[3].id)}
            isPending={lamps[3].isPending}
            size={isGuest ? 90 : 85}
            variant={variant}
          />
        </View>
        <View style={verticalBranchStyle} />

        {/* Row 4: Horizontal pair (Lamps 5 & 6) */}
        <View style={styles.rowContainer}>
          <LampButton
            id={lamps[4].id}
            isOn={lamps[4].isOn}
            onToggle={() => handleLampToggle(lamps[4].id)}
            isPending={lamps[4].isPending}
            size={isGuest ? 90 : 85}
            variant={variant}
          />
          <View style={horizontalBranchStyle} />
          <LampButton
            id={lamps[5].id}
            isOn={lamps[5].isOn}
            onToggle={() => handleLampToggle(lamps[5].id)}
            isPending={lamps[5].isPending}
            size={isGuest ? 90 : 85}
            variant={variant}
          />
        </View>
        <View style={verticalBranchStyle} />

        {/* Row 5: Single centered (Lamp 7) */}
        <View style={styles.centeredRow}>
          <LampButton
            id={lamps[6].id}
            isOn={lamps[6].isOn}
            onToggle={() => handleLampToggle(lamps[6].id)}
            isPending={lamps[6].isPending}
            size={isGuest ? 90 : 85}
            variant={variant}
          />
        </View>
        <View style={verticalBranchStyle} />

        {/* Row 6: Horizontal pair (Lamps 8 & 9) */}
        <View style={styles.rowContainer}>
          <LampButton
            id={lamps[7].id}
            isOn={lamps[7].isOn}
            onToggle={() => handleLampToggle(lamps[7].id)}
            isPending={lamps[7].isPending}
            size={isGuest ? 90 : 85}
            variant={variant}
          />
          <View style={horizontalBranchStyle} />
          <LampButton
            id={lamps[8].id}
            isOn={lamps[8].isOn}
            onToggle={() => handleLampToggle(lamps[8].id)}
            isPending={lamps[8].isPending}
            size={isGuest ? 90 : 85}
            variant={variant}
          />
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={[]}>
      <StatusBar style="dark" />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        {viewMode === "guest" ? (
          <>
            {/* Guest View: Full viewport dedicated to ceremonial lamp tree presentation */}
            <View style={styles.guestViewportWrapper}>
              <View style={styles.guestHeader}>
                <Text style={styles.guestPretitle}>தமிழருவி 2026</Text>
                <Text style={styles.guestTitle}>மங்கல விளக்கு</Text>
                <Text style={styles.guestSubtitle}>
                  Traditional Auspicious 9-Flame Stage Lamp
                </Text>
              </View>

              {/* Ceremonial Lamp Tree with Realistic Diya Images */}
              {renderLampTree("image")}
            </View>

            {/* Subtle Operator Switch: Scroll down to reveal */}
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

            <View style={styles.header}>
              <Text style={styles.title}>மங்கல விளக்கு</Text>
              <Text style={styles.subtitle}>
                Traditional 9-Flame Stage Lamp Tree
              </Text>
            </View>

            {/* Group Controls for Team */}
            <View style={styles.groupControls}>
              <TouchableOpacity
                style={[
                  styles.groupButton,
                  styles.allOnButton,
                  !isUIEnabled(isConnected) && styles.buttonDisabled,
                ]}
                onPress={() => handleAllLampsToggle(true)}
                disabled={!isUIEnabled(isConnected)}
                activeOpacity={0.85}
              >
                <Text style={styles.groupButtonText}>Ignite All Lamps</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.groupButton,
                  styles.allOffButton,
                  !isUIEnabled(isConnected) && styles.buttonDisabled,
                ]}
                onPress={() => handleAllLampsToggle(false)}
                disabled={!isUIEnabled(isConnected)}
                activeOpacity={0.85}
              >
                <Text style={[styles.groupButtonText, styles.allOffButtonText]}>
                  Extinguish All
                </Text>
              </TouchableOpacity>
            </View>

            {/* Team Tree Container with Circular Buttons */}
            {renderLampTree("circle")}

            {/* Lamp Power / Brightness Slider */}
            <View style={styles.sliderCard}>
              <BrightnessSlider
                value={brightness}
                onValueChange={handleBrightnessChange}
                disabled={!isUIEnabled(isConnected)}
                label="Lamp Power / Intensity"
              />
            </View>

            {/* Unified Lamp Telemetry & Hardware Link Card */}
            <SingleNodeTelemetryCard
              title="Lamp Telemetry & Network"
              deviceName="9-Oil Lamps ESP32 Driver"
              isOnline={isLampOnline}
              topic="tamizhAruvi/lamps/online"
              icon="flame-outline"
              subtitle="Direct ESP32 PWM driver for 9 ceremonial flames"
              extraRows={[
                {
                  label: "Active Flames",
                  value: `${lamps.filter((lamp) => lamp.isOn).length} of 9 Lit`,
                  bold: true,
                },
                {
                  label: "Network Mesh",
                  value: isConnected ? "Connected" : "Disconnected",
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
  content: {
    alignItems: "center",
    padding: 16,
    paddingBottom: Platform.OS === "android" ? 90 : 70,
    flexGrow: 1,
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

  // Guest Viewport Wrapper
  guestViewportWrapper: {
    minHeight: Math.max(600, SCREEN_HEIGHT - (Platform.OS === "android" ? 170 : 150)),
    justifyContent: "center",
    alignItems: "center",
    width: "100%",
    paddingVertical: 10,
  },

  // Scroll Down Toggle Section for Guest View
  scrollDownToggleSection: {
    paddingTop: 50,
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

  // Guest Header
  guestHeader: {
    alignItems: "center",
    marginBottom: 20,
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

  // Team Group Controls
  groupControls: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 20,
    gap: 12,
    width: "100%",
  },
  groupButton: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 14,
    alignItems: "center",
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 5,
    elevation: 2,
  },
  allOnButton: {
    backgroundColor: "#d97706",
    borderWidth: 1,
    borderColor: "#b45309",
  },
  allOffButton: {
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: "#cbd5e1",
  },
  groupButtonText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#ffffff",
  },
  allOffButtonText: {
    color: "#1e293b",
  },
  buttonDisabled: {
    opacity: 0.5,
  },

  // Tree Structure
  treeContainer: {
    width: "100%",
    alignItems: "center",
    position: "relative",
    marginBottom: 16,
  },
  guestTreeContainer: {
    marginVertical: 4,
  },
  centeredRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 4,
  },
  rowContainer: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 4,
  },
  horizontalBranch: {
    width: 36,
    height: 4,
    backgroundColor: "#cbd5e1",
    marginHorizontal: 4,
    borderRadius: 2,
  },
  horizontalBranchGuest: {
    backgroundColor: "#d97706",
    height: 3,
    opacity: 0.5,
  },
  verticalBranch: {
    width: 4,
    height: 30,
    backgroundColor: "#cbd5e1",
    marginVertical: 3,
    borderRadius: 2,
  },
  verticalBranchGuest: {
    backgroundColor: "#d97706",
    width: 3,
    height: 26,
    opacity: 0.5,
  },

  // Team Telemetry Card
  statusCard: {
    backgroundColor: "#ffffff",
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
    width: "100%",
    marginTop: 4,
  },
  statusTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: "#0f172a",
    marginBottom: 10,
    letterSpacing: -0.2,
  },
  statusInfoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 4,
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

  // Team Slider Card
  sliderCard: {
    backgroundColor: "#ffffff",
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
    width: "100%",
    marginTop: 16,
    marginBottom: 12,
  },
});

