import { BrightnessSlider } from "@/src/components/BrightnessSlider";
import { LampButton } from "@/src/components/LampButton";
import { useConnection } from "@/src/context/ConnectionContext";
import { useDebounce } from "@/src/hooks/useDebounce";
import { publish } from "@/src/services/api";
import { FirebaseService } from "@/src/services/firebase";
import { isUIEnabled } from "@/src/utils/devConfig";
import { MqttTopics } from "@/src/utils/topics";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef, useState } from "react";
import {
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

export default function OilLampsScreen() {
  const { isConnected } = useConnection();

  const [lamps, setLamps] = useState<LampState[]>(
    Array.from({ length: 9 }, (_, i) => ({
      id: i + 1,
      isOn: false,
      isPending: false,
    })),
  );

  const [brightness, setBrightness] = useState<number>(40);
  const debouncedBrightness = useDebounce(brightness, 250);

  const isFirstLoad = useRef(true);

  // Subscribe to Firebase state changes
  useEffect(() => {
    const unsubscribeFunctions: (() => void)[] = [];

    for (let i = 1; i <= 9; i++) {
      const unsubscribe = FirebaseService.subscribeToDeviceState(
        `tamizhAruvi/lamps/lamp${i}`,
        (value) => {
          if (isFirstLoad.current) return;
          const isOn = value === "ON";
          setLamps((prev) =>
            prev.map((lamp) =>
              lamp.id === i ? { ...lamp, isOn, isPending: false } : lamp,
            ),
          );
        },
      );
      unsubscribeFunctions.push(unsubscribe);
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

  // Toggle a single lamp
  const handleLampToggle = async (id: number) => {
    if (!isUIEnabled(isConnected)) return;

    const currentLamp = lamps.find((lamp) => lamp.id === id);
    const newStatus = !currentLamp?.isOn;
    const statusText = newStatus ? "ON" : "OFF";

    // Optimistic UI update
    setLamps((prev) =>
      prev.map((lamp) =>
        lamp.id === id ? { ...lamp, isOn: newStatus, isPending: true } : lamp,
      ),
    );

    try {
      // Update Firebase
      await FirebaseService.setDeviceState(
        `tamizhAruvi/lamps/lamp${id}`,
        statusText,
      );
      // Update MQTT
      await publish(MqttTopics.LAMPS.POWER(id), statusText);

      // Remove pending
      setLamps((prev) =>
        prev.map((lamp) =>
          lamp.id === id ? { ...lamp, isPending: false } : lamp,
        ),
      );
    } catch (error) {
      console.error(`Failed to toggle lamp ${id}:`, error);
      // Revert UI
      setLamps((prev) =>
        prev.map((lamp) =>
          lamp.id === id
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
      for (let i = 1; i <= 9; i++) {
        promises.push(
          FirebaseService.setDeviceState(
            `tamizhAruvi/lamps/lamp${i}`,
            statusText,
          ),
        );
        promises.push(publish(MqttTopics.LAMPS.POWER(i), statusText));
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

  return (
    <SafeAreaView style={styles.container} edges={[]}>
      <StatusBar style="dark" />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        <View style={styles.header}>
          <Text style={styles.title}>மங்கல விளக்கு</Text>
          <Text style={styles.subtitle}>
            Traditional 9-Flame Stage Lamp Tree
          </Text>
        </View>

        {/* Group Controls */}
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

        {/* Tree Container */}
        <View style={styles.treeContainer}>
          {/* Row 1: Single centered (Lamp 1) */}
          <View style={styles.centeredRow}>
            <LampButton
              id={lamps[0].id}
              isOn={lamps[0].isOn}
              onToggle={() => handleLampToggle(lamps[0].id)}
              isPending={lamps[0].isPending}
              size={85}
            />
          </View>
          <View style={styles.verticalBranch} />

          {/* Row 2: Horizontal pair (Lamps 2 & 3) */}
          <View style={styles.rowContainer}>
            <LampButton
              id={lamps[1].id}
              isOn={lamps[1].isOn}
              onToggle={() => handleLampToggle(lamps[1].id)}
              isPending={lamps[1].isPending}
              size={85}
            />
            <View style={styles.horizontalBranch} />
            <LampButton
              id={lamps[2].id}
              isOn={lamps[2].isOn}
              onToggle={() => handleLampToggle(lamps[2].id)}
              isPending={lamps[2].isPending}
              size={85}
            />
          </View>
          <View style={styles.verticalBranch} />

          {/* Row 3: Single centered (Lamp 4) */}
          <View style={styles.centeredRow}>
            <LampButton
              id={lamps[3].id}
              isOn={lamps[3].isOn}
              onToggle={() => handleLampToggle(lamps[3].id)}
              isPending={lamps[3].isPending}
              size={85}
            />
          </View>
          <View style={styles.verticalBranch} />

          {/* Row 4: Horizontal pair (Lamps 5 & 6) */}
          <View style={styles.rowContainer}>
            <LampButton
              id={lamps[4].id}
              isOn={lamps[4].isOn}
              onToggle={() => handleLampToggle(lamps[4].id)}
              isPending={lamps[4].isPending}
              size={85}
            />
            <View style={styles.horizontalBranch} />
            <LampButton
              id={lamps[5].id}
              isOn={lamps[5].isOn}
              onToggle={() => handleLampToggle(lamps[5].id)}
              isPending={lamps[5].isPending}
              size={85}
            />
          </View>
          <View style={styles.verticalBranch} />

          {/* Row 5: Single centered (Lamp 7) */}
          <View style={styles.centeredRow}>
            <LampButton
              id={lamps[6].id}
              isOn={lamps[6].isOn}
              onToggle={() => handleLampToggle(lamps[6].id)}
              isPending={lamps[6].isPending}
              size={85}
            />
          </View>
          <View style={styles.verticalBranch} />

          {/* Row 6: Horizontal pair (Lamps 8 & 9) */}
          <View style={styles.rowContainer}>
            <LampButton
              id={lamps[7].id}
              isOn={lamps[7].isOn}
              onToggle={() => handleLampToggle(lamps[7].id)}
              isPending={lamps[7].isPending}
              size={85}
            />
            <View style={styles.horizontalBranch} />
            <LampButton
              id={lamps[8].id}
              isOn={lamps[8].isOn}
              onToggle={() => handleLampToggle(lamps[8].id)}
              isPending={lamps[8].isPending}
              size={85}
            />
          </View>
        </View>

        {/* Lamp Power / Brightness Slider */}
        <View style={styles.sliderCard}>
          <BrightnessSlider
            value={brightness}
            onValueChange={handleBrightnessChange}
            disabled={!isUIEnabled(isConnected)}
            label="Lamp Power / Intensity"
          />
        </View>

        {/* Status Card */}
        <View style={styles.statusCard}>
          <Text style={styles.statusTitle}>Lamp Array Telemetry</Text>
          <View style={styles.statusInfoRow}>
            <Text style={styles.statusLabel}>Active Flames</Text>
            <Text style={styles.statusValBold}>
              {lamps.filter((lamp) => lamp.isOn).length} of 9 Lit
            </Text>
          </View>
          <View style={styles.statusInfoRow}>
            <Text style={styles.statusLabel}>Network Mesh</Text>
            <Text
              style={[
                styles.statusValBold,
                { color: isConnected ? "#059669" : "#e11d48" },
              ]}
            >
              {isConnected ? "Connected" : "Disconnected"}
            </Text>
          </View>
        </View>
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
  },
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
  treeContainer: {
    width: "100%",
    alignItems: "center",
    position: "relative",
    marginBottom: 16,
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
  verticalBranch: {
    width: 4,
    height: 30,
    backgroundColor: "#cbd5e1",
    marginVertical: 3,
    borderRadius: 2,
  },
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
