import * as Haptics from "expo-haptics";
import React, { useEffect } from "react";
import {
  Animated,
  Image,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

const lampOnImg = require("@/assets/images/lamp_on.png");
const lampOffImg = require("@/assets/images/lamp_off.png");

export interface LampButtonProps {
  id: number;
  isOn: boolean;
  onToggle: (id: number, isOn: boolean) => void;
  isPending?: boolean;
  size?: number;
  style?: any;
  variant?: "circle" | "image";
}

export const LampButton: React.FC<LampButtonProps> = ({
  id,
  isOn,
  onToggle,
  isPending = false,
  size = 80,
  style,
  variant = "circle",
}) => {
  const scaleValue = React.useMemo(() => new Animated.Value(1), []);
  const glowValue = React.useMemo(() => new Animated.Value(0), []);

  useEffect(() => {
    glowValue.stopAnimation();

    if (isOn && !isPending && Platform.OS !== "web") {
      const glowAnimation = Animated.loop(
        Animated.sequence([
          Animated.timing(glowValue, {
            toValue: 1,
            duration: 1200,
            useNativeDriver: false,
          }),
          Animated.timing(glowValue, {
            toValue: 0.3,
            duration: 1200,
            useNativeDriver: false,
          }),
        ]),
      );
      glowAnimation.start();

      return () => glowAnimation.stop();
    } else {
      glowValue.setValue(0);
    }
  }, [isOn, isPending, glowValue]);

  const handlePress = () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    } catch {
      // ignore
    }

    Animated.sequence([
      Animated.timing(scaleValue, {
        toValue: 0.92,
        duration: 90,
        useNativeDriver: Platform.OS !== "web",
      }),
      Animated.timing(scaleValue, {
        toValue: 1,
        duration: 90,
        useNativeDriver: Platform.OS !== "web",
      }),
    ]).start();

    onToggle(id, !isOn);
  };

  // ==========================================
  // GUEST VIEW: Traditional Image Representation
  // ==========================================
  if (variant === "image") {
    const imgWidth = size;
    const imgHeight = Math.round(size * 1.08);

    return (
      <Animated.View
        style={[
          {
            transform: [{ scale: scaleValue }],
          },
          style,
        ]}
      >
        <TouchableOpacity
          style={[
            styles.imageTouchWrapper,
            { width: imgWidth, height: imgHeight },
            isOn && styles.imageTouchWrapperOn,
            isPending && styles.buttonPending,
          ]}
          onPress={handlePress}
          activeOpacity={0.78}
          accessibilityLabel={`Lamp ${id}`}
          accessibilityHint={`Turn lamp ${id} ${isOn ? "off" : "on"}`}
          accessibilityRole="button"
          accessibilityState={{ selected: isOn }}
        >
          {/* Radiant Halo Glow behind lit flame */}
          {isOn && <View style={styles.imageGlowAura} />}

          {/* Diya / Oil Lamp Image */}
          <Image
            source={isOn ? lampOnImg : lampOffImg}
            style={{ width: imgWidth, height: imgHeight }}
            resizeMode="contain"
          />

          {/* Number Badge at the base of the lamp */}
          <View
            style={[
              styles.imageBadge,
              isOn ? styles.imageBadgeOn : styles.imageBadgeOff,
            ]}
          >
            <Text
              style={[
                styles.imageBadgeText,
                isOn ? styles.imageBadgeTextOn : styles.imageBadgeTextOff,
              ]}
            >
              {id}
            </Text>
          </View>
        </TouchableOpacity>
      </Animated.View>
    );
  }

  // ==========================================
  // TEAM VIEW: Original Circle Controls
  // ==========================================
  const getButtonColor = () => {
    if (isPending) return "#f59e0b";
    return isOn ? "#d97706" : "#ffffff";
  };

  const getBorderColor = () => {
    if (isPending) return "#f59e0b";
    return isOn ? "#b45309" : "#cbd5e1";
  };

  const getShadowStyle = () => {
    if (Platform.OS === "web") {
      return isOn && !isPending
        ? {
            boxShadow: "0 0 20px rgba(245, 158, 11, 0.45)",
          }
        : {};
    } else {
      return isOn && !isPending
        ? {
            shadowColor: "#f59e0b",
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.6,
            shadowRadius: 10,
            elevation: 6,
          }
        : {
            shadowColor: "#0f172a",
            shadowOffset: { width: 0, height: 1 },
            shadowOpacity: 0.05,
            shadowRadius: 3,
            elevation: 1,
          };
    }
  };

  return (
    <Animated.View
      style={[
        {
          transform: [{ scale: scaleValue }],
        },
        style,
      ]}
    >
      <TouchableOpacity
        style={[
          styles.button,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: getButtonColor(),
            borderColor: getBorderColor(),
          },
          getShadowStyle(),
        ]}
        onPress={handlePress}
        activeOpacity={0.8}
        accessibilityLabel={`Lamp ${id}`}
        accessibilityHint={`Turn lamp ${id} ${isOn ? "off" : "on"}`}
        accessibilityRole="button"
        accessibilityState={{ selected: isOn }}
      >
        <Text
          style={[
            styles.lampNumber,
            { fontSize: size * 0.25, color: isOn ? "#ffffff" : "#0f172a" },
          ]}
        >
          {id}
        </Text>
        <Text
          style={[
            styles.lampStatus,
            { fontSize: size * 0.15, color: isOn ? "#fef3c7" : "#64748b" },
          ]}
        >
          {isPending ? "WAIT" : isOn ? "ON" : "OFF"}
        </Text>
      </TouchableOpacity>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  button: {
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 2.5,
  },
  lampNumber: {
    fontWeight: "800",
    fontFamily: Platform.select({
      ios: "Menlo",
      android: "monospace",
      web: "monospace",
    }),
    textAlign: "center",
  },
  lampStatus: {
    fontWeight: "700",
    letterSpacing: 0.5,
    fontFamily: Platform.select({
      ios: "Menlo",
      android: "monospace",
      web: "monospace",
    }),
    textAlign: "center",
    marginTop: 1,
  },
  buttonPending: {
    opacity: 0.7,
  },

  // Image Variant Styles (Guest View)
  imageTouchWrapper: {
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  imageTouchWrapperOn: {
    ...Platform.select({
      ios: {
        shadowColor: "#f59e0b",
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.65,
        shadowRadius: 14,
      },
      android: {
        elevation: 8,
      },
    }),
  },
  imageGlowAura: {
    position: "absolute",
    width: "115%",
    height: "115%",
    borderRadius: 60,
    backgroundColor: "rgba(245, 158, 11, 0.16)",
  },
  imageBadge: {
    position: "absolute",
    bottom: -2,
    alignSelf: "center",
    paddingHorizontal: 8,
    paddingVertical: 1,
    borderRadius: 10,
    borderWidth: 1,
  },
  imageBadgeOn: {
    backgroundColor: "#d97706",
    borderColor: "#f59e0b",
  },
  imageBadgeOff: {
    backgroundColor: "#ffffff",
    borderColor: "#cbd5e1",
  },
  imageBadgeText: {
    fontSize: 10,
    fontWeight: "800",
    fontFamily: Platform.select({
      ios: "Menlo",
      android: "monospace",
      web: "monospace",
    }),
  },
  imageBadgeTextOn: {
    color: "#ffffff",
  },
  imageBadgeTextOff: {
    color: "#475569",
  },
});