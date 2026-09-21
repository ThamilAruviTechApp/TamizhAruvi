import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React, { useEffect } from "react";
import {
  Animated,
  Easing,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

export interface MotorControlsProps {
  speed?: number;
  direction: "open" | "forward" | "reverse" | "stop";
  isRunning: boolean;
  onSpeedChange: (speed: number) => void;
  onDirectionChange: (direction: "open" | "stop") => void;
  style?: any;
  disabled?: boolean;
  viewMode?: "guest" | "team";
  showStopButton?: boolean;
}

export interface MotorStopButtonProps {
  direction: "open" | "forward" | "reverse" | "stop";
  isRunning: boolean;
  onStop: () => void;
  disabled?: boolean;
  style?: any;
}

/**
 * Dedicated Emergency / Rig Stop Button for Team View
 * Designed to be placed right below the Telemetry card so team can halt rig from any device.
 */
export const MotorStopButton: React.FC<MotorStopButtonProps> = ({
  direction,
  isRunning,
  onStop,
  disabled = false,
  style,
}) => {
  const isStopActive = !isRunning || direction === "stop";

  const handleStop = () => {
    if (disabled) return;
    try {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(
        () => {},
      );
    } catch {
      // ignore
    }
    onStop();
  };

  return (
    <View style={[styles.stopContainer, style]}>
      <TouchableOpacity
        style={[
          styles.teamStopButton,
          isStopActive
            ? styles.teamStopButtonInactive
            : styles.teamStopButtonActive,
          disabled && styles.disabledButton,
        ]}
        onPress={handleStop}
        activeOpacity={0.75}
        accessibilityLabel="Emergency Stop Launch Motor Rig"
        accessibilityRole="button"
        disabled={disabled}
      >
        <View style={styles.stopButtonContent}>
          <View
            style={[
              styles.stopIconCircle,
              isStopActive
                ? styles.stopIconCircleInactive
                : styles.stopIconCircleActive,
            ]}
          >
            <Ionicons
              name={isStopActive ? "stop-circle-outline" : "stop"}
              size={32}
              color={isStopActive ? "#94a3b8" : "#ffffff"}
            />
          </View>
          <View style={styles.stopTextContainer}>
            <Text
              style={[
                styles.stopMainText,
                { color: isStopActive ? "#475569" : "#ffffff" },
              ]}
            >
              {isStopActive ? "MOTOR RIG HALTED" : "STOP RIG (EMERGENCY)"}
            </Text>
            <Text
              style={[
                styles.stopSubText,
                { color: isStopActive ? "#94a3b8" : "#fecdd3" },
              ]}
            >
              {isStopActive
                ? "Rig is currently stopped"
                : "Tap to immediately freeze motor motion"}
            </Text>
          </View>
        </View>
      </TouchableOpacity>
    </View>
  );
};

export const MotorControls: React.FC<MotorControlsProps> = ({
  speed,
  direction,
  isRunning,
  onSpeedChange,
  onDirectionChange,
  style,
  disabled = false,
  viewMode = "team",
  showStopButton = false,
}) => {
  const isOpenActive =
    isRunning && (direction === "open" || direction === "forward");
  const isStopActive = !isRunning || direction === "stop";

  // Pulse animation for the grand ceremonial guest launch button
  const pulseScale = React.useMemo(() => new Animated.Value(1), []);
  const pulseOpacity = React.useMemo(() => new Animated.Value(0.4), []);

  useEffect(() => {
    // Continuous subtle breathing ring animation
    const pulseAnim = Animated.loop(
      Animated.sequence([
        Animated.parallel([
          Animated.timing(pulseScale, {
            toValue: isOpenActive ? 1.25 : 1.15,
            duration: isOpenActive ? 1000 : 1600,
            easing: Easing.out(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(pulseOpacity, {
            toValue: 0.05,
            duration: isOpenActive ? 1000 : 1600,
            useNativeDriver: true,
          }),
        ]),
        Animated.parallel([
          Animated.timing(pulseScale, {
            toValue: 1.0,
            duration: 0,
            useNativeDriver: true,
          }),
          Animated.timing(pulseOpacity, {
            toValue: isOpenActive ? 0.6 : 0.4,
            duration: 0,
            useNativeDriver: true,
          }),
        ]),
      ]),
    );

    pulseAnim.start();

    return () => {
      pulseAnim.stop();
    };
  }, [isOpenActive, pulseOpacity, pulseScale]);

  const handleLaunchPress = () => {
    if (disabled) return;
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
    } catch {
      // ignore
    }
    onDirectionChange("open");
    onSpeedChange(75);
  };

  const handleStopPress = () => {
    if (disabled) return;
    try {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(
        () => {},
      );
    } catch {
      // ignore
    }
    onDirectionChange("stop");
  };

  // ==========================================
  // GUEST VIEW: Grand Ceremonial Book Launch
  // ==========================================
  if (viewMode === "guest") {
    return (
      <View style={[styles.guestContainer, style]}>
        {/* Cultural Event Banner */}
        {/* <View style={styles.ceremonyBadge}>
          <Ionicons name="sparkles" size={16} color="#d97706" style={{ marginRight: 6 }} />
          <Text style={styles.ceremonyBadgeText}>தமிழ் அருவி • நூல் வெளியீட்டு விழா</Text>
          <Ionicons name="sparkles" size={16} color="#d97706" style={{ marginLeft: 6 }} />
        </View> */}

        {/* Live Status Pill */}
        {/* <View
          style={[
            styles.guestStatusPill,
            isOpenActive
              ? styles.guestStatusPillActive
              : styles.guestStatusPillReady,
          ]}
        >
          <View
            style={[
              styles.guestStatusDot,
              { backgroundColor: isOpenActive ? "#059669" : "#d97706" },
            ]}
          />
          <Text
            style={[
              styles.guestStatusText,
              { color: isOpenActive ? "#047857" : "#b45309" },
            ]}
          >
            {isOpenActive
              ? "நூல் வெளியிடப்படுகிறது • UNVEILING IN PROGRESS"
              : " வெளியிட தயாராக உள்ளது • READY FOR LAUNCH"}
          </Text>
        </View> */}

        {/* Grand Ceremonial Launch Button (Main Attraction) */}
        <View style={styles.heroButtonWrapper}>
          {/* Animated Pulsing Halo Ring 1 */}
          <Animated.View
            style={[
              styles.haloRing,
              isOpenActive ? styles.haloRingActive : styles.haloRingReady,
              {
                transform: [{ scale: pulseScale }],
                opacity: pulseOpacity,
              },
            ]}
          />

          {/* Secondary Soft Glow Circle */}
          <View
            style={[
              styles.haloRingGlow,
              isOpenActive
                ? styles.haloRingGlowActive
                : styles.haloRingGlowReady,
            ]}
          />

          {/* Main VIP Pressable Button */}
          <TouchableOpacity
            style={[
              styles.guestHeroButton,
              isOpenActive
                ? styles.guestHeroButtonActive
                : styles.guestHeroButtonReady,
              disabled && styles.disabledButton,
            ]}
            onPress={handleLaunchPress}
            activeOpacity={0.82}
            accessibilityLabel="நூல் வெளியீடு - Launch Book Rig"
            accessibilityRole="button"
            disabled={disabled}
          >
            {/* Inner Golden Border / Accent Ring */}
            <View style={styles.innerBorderRing}>
              {/* Icon Container */}
              <View
                style={[
                  styles.guestIconCircle,
                  isOpenActive
                    ? styles.guestIconCircleActive
                    : styles.guestIconCircleReady,
                ]}
              >
                <Ionicons
                  name={isOpenActive ? "book" : "book-outline"}
                  size={54}
                  color={isOpenActive ? "#ffffff" : "#d97706"}
                />
              </View>

              {/* Title & Call to Action */}
              {/* <Text style={styles.guestButtonTamilText}>நூல் வெளியீடு</Text> */}
              <View style={styles.guestEngRow}>
                <Ionicons
                  name="play"
                  size={14}
                  color={isOpenActive ? "#a7f3d0" : "#fef08a"}
                  style={{ marginRight: 5 }}
                />
                <Text style={styles.guestButtonEngText}>
                  {isOpenActive ? "LAUNCHING" : "LAUNCH"}
                </Text>
              </View>
            </View>
          </TouchableOpacity>
        </View>

        {/* Ceremonial Instruction Subtitle */}
        {/* <View style={styles.ceremonyHintBox}>
          <Text style={styles.ceremonyHintTamil}>
            {isOpenActive
              ? "திரை விலக்கப்பட்டு நூல் மேடையில் வெளிவருகிறது..."
              : "மாண்புமிகு சிறப்பு விருந்தினர் பொத்தானை அழுத்தி நூலை வெளியிடுக"}
          </Text>
          <Text style={styles.ceremonyHintEnglish}>
            {isOpenActive
              ? "Curtain opening rig & stage lift are in motion"
              : "Press to initiate curtain reveal & lift"}
          </Text>
        </View> */}
      </View>
    );
  }

  // ==========================================
  // TEAM VIEW: Operator Controls
  // ==========================================
  return (
    <View style={[styles.container, style]}>
      {/* Rig Status Indicator */}
      <View
        style={[
          styles.statusIndicator,
          isOpenActive && styles.statusIndicatorOpen,
          isStopActive && styles.statusIndicatorStop,
        ]}
      >
        <Text
          style={[
            styles.statusIndicatorText,
            { color: isOpenActive ? "#059669" : "#e11d48" },
          ]}
        >
          {isOpenActive ? "RIG OPENING / RUNNING" : "RIG STOPPED"}
        </Text>
      </View>

      {/* Primary Launch Action */}
      <View style={styles.controlsContainer}>
        {/* Open / Launch Button */}
        <TouchableOpacity
          style={[
            styles.actionButton,
            isOpenActive ? styles.openButtonActive : styles.openButtonInactive,
            disabled && styles.disabledButton,
          ]}
          onPress={handleLaunchPress}
          activeOpacity={0.8}
          accessibilityLabel="Open Launch Motor Rig"
          accessibilityRole="button"
          disabled={disabled}
        >
          <Ionicons
            name="play-circle"
            size={36}
            color={isOpenActive ? "#ffffff" : "#059669"}
          />
          <View style={{ alignItems: "center" }}>
            <Text
              style={[
                styles.actionButtonText,
                { color: isOpenActive ? "#ffffff" : "#059669" },
              ]}
            >
              LAUNCH
            </Text>
            <Text
              style={[
                styles.actionButtonSub,
                { color: isOpenActive ? "#ecfdf5" : "#059669" },
              ]}
            >
              Trigger Curtain Reveal
            </Text>
          </View>
        </TouchableOpacity>

        {/* Optional Stop button if requested inside container */}
        {showStopButton && (
          <TouchableOpacity
            style={[
              styles.actionButton,
              isStopActive
                ? styles.stopButtonActive
                : styles.stopButtonInactive,
              disabled && styles.disabledButton,
            ]}
            onPress={handleStopPress}
            activeOpacity={0.8}
            accessibilityLabel="Stop Launch Motor Rig"
            accessibilityRole="button"
            disabled={disabled}
          >
            <Ionicons
              name="stop-circle"
              size={36}
              color={isStopActive ? "#ffffff" : "#e11d48"}
            />
            <Text
              style={[
                styles.actionButtonText,
                { color: isStopActive ? "#ffffff" : "#e11d48" },
              ]}
            >
              STOP
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  // Team View Styles
  container: {
    padding: 18,
    backgroundColor: "#ffffff",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  statusIndicator: {
    backgroundColor: "#f8fafc",
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    marginBottom: 16,
  },
  statusIndicatorOpen: {
    backgroundColor: "#ecfdf5",
    borderColor: "#a7f3d0",
  },
  statusIndicatorStop: {
    backgroundColor: "#fff1f2",
    borderColor: "#fecdd3",
  },
  statusIndicatorText: {
    fontSize: 15,
    fontWeight: "800",
    letterSpacing: 1.2,
    textAlign: "center",
  },
  controlsContainer: {
    gap: 14,
    alignItems: "center",
    width: "100%",
  },
  actionButton: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 18,
    borderRadius: 16,
    borderWidth: 2,
    gap: 12,
  },
  openButtonActive: {
    backgroundColor: "#059669",
    borderColor: "#047857",
    shadowColor: "#059669",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  openButtonInactive: {
    backgroundColor: "#f0fdf4",
    borderColor: "#86efac",
  },
  stopButtonActive: {
    backgroundColor: "#e11d48",
    borderColor: "#be123c",
    shadowColor: "#e11d48",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  stopButtonInactive: {
    backgroundColor: "#ffffff",
    borderColor: "#fecdd3",
  },
  actionButtonText: {
    fontSize: 18,
    fontWeight: "800",
    letterSpacing: 1.2,
  },
  actionButtonSub: {
    fontSize: 11,
    fontWeight: "600",
    marginTop: 2,
  },
  disabledButton: {
    opacity: 0.45,
  },

  // Stop Button (Positioned Below Telemetry in Team View)
  stopContainer: {
    marginTop: 16,
    width: "100%",
  },
  teamStopButton: {
    width: "100%",
    paddingVertical: 16,
    paddingHorizontal: 18,
    borderRadius: 18,
    borderWidth: 2,
  },
  teamStopButtonActive: {
    backgroundColor: "#e11d48",
    borderColor: "#be123c",
    shadowColor: "#e11d48",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 5,
  },
  teamStopButtonInactive: {
    backgroundColor: "#ffffff",
    borderColor: "#cbd5e1",
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  stopButtonContent: {
    flexDirection: "row",
    alignItems: "center",
  },
  stopIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 14,
  },
  stopIconCircleActive: {
    backgroundColor: "rgba(255, 255, 255, 0.2)",
  },
  stopIconCircleInactive: {
    backgroundColor: "#f1f5f9",
  },
  stopTextContainer: {
    flex: 1,
  },
  stopMainText: {
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: 0.8,
  },
  stopSubText: {
    fontSize: 12,
    fontWeight: "500",
    marginTop: 2,
  },

  // ==========================================
  // Guest View Styles (Grand Presentation Mode)
  // ==========================================
  guestContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
    width: "100%",
  },
  ceremonyBadge: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#fef3c7",
    paddingVertical: 7,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#fde68a",
    marginBottom: 14,
  },
  ceremonyBadgeText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#92400e",
    letterSpacing: 0.3,
  },
  guestStatusPill: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 28,
  },
  guestStatusPillReady: {
    backgroundColor: "#fffbeb",
    borderColor: "#fde68a",
  },
  guestStatusPillActive: {
    backgroundColor: "#ecfdf5",
    borderColor: "#a7f3d0",
  },
  guestStatusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 8,
  },
  guestStatusText: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.6,
  },

  // Hero Button
  heroButtonWrapper: {
    width: 250,
    height: 250,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
    marginVertical: 10,
  },
  haloRing: {
    position: "absolute",
    width: 246,
    height: 246,
    borderRadius: 123,
    borderWidth: 3,
  },
  haloRingReady: {
    borderColor: "#f59e0b",
  },
  haloRingActive: {
    borderColor: "#10b981",
  },
  haloRingGlow: {
    position: "absolute",
    width: 228,
    height: 228,
    borderRadius: 114,
  },
  haloRingGlowReady: {
    backgroundColor: "rgba(245, 158, 11, 0.08)",
  },
  haloRingGlowActive: {
    backgroundColor: "rgba(16, 185, 129, 0.12)",
  },
  guestHeroButton: {
    width: 210,
    height: 210,
    borderRadius: 105,
    alignItems: "center",
    justifyContent: "center",
    elevation: 10,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 16,
  },
  guestHeroButtonReady: {
    backgroundColor: "#065f46", // Rich ceremonial deep emerald
    borderColor: "#fbbf24", // Radiant golden rim
    borderWidth: 4,
    shadowColor: "#059669",
  },
  guestHeroButtonActive: {
    backgroundColor: "#047857", // Bright emerald on active launch
    borderColor: "#6ee7b7", // Glowing mint/emerald border
    borderWidth: 5,
    shadowColor: "#10b981",
  },
  innerBorderRing: {
    width: 190,
    height: 190,
    borderRadius: 95,
    borderWidth: 1.5,
    borderColor: "rgba(255, 255, 255, 0.25)",
    alignItems: "center",
    justifyContent: "center",
    padding: 8,
  },
  guestIconCircle: {
    width: 76,
    height: 76,
    borderRadius: 38,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  guestIconCircleReady: {
    backgroundColor: "#fef3c7",
    borderWidth: 1.5,
    borderColor: "#fcd34d",
  },
  guestIconCircleActive: {
    backgroundColor: "rgba(255, 255, 255, 0.2)",
    borderWidth: 1.5,
    borderColor: "#a7f3d0",
  },
  guestButtonTamilText: {
    fontSize: 22,
    fontWeight: "900",
    color: "#ffffff",
    letterSpacing: 0.5,
    textAlign: "center",
    marginTop: 2,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.4,
        shadowRadius: 2,
      },
      android: {
        textShadowColor: "rgba(0,0,0,0.4)",
        textShadowOffset: { width: 0, height: 1 },
        textShadowRadius: 3,
      },
    }),
  },
  guestEngRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  guestButtonEngText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#fef08a",
    letterSpacing: 1.5,
  },
  ceremonyHintBox: {
    alignItems: "center",
    marginTop: 28,
    paddingHorizontal: 20,
  },
  ceremonyHintTamil: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1e293b",
    textAlign: "center",
    marginBottom: 4,
  },
  ceremonyHintEnglish: {
    fontSize: 12,
    fontWeight: "500",
    color: "#64748b",
    textAlign: "center",
  },
});
