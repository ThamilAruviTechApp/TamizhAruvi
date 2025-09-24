import React, { useEffect, useRef } from 'react';
import { TouchableOpacity, Text, StyleSheet, Animated, Platform } from 'react-native';
import { Theme } from '../utils/theme';

export interface LampButtonProps {
  id: number;
  isOn: boolean;
  onToggle: (id: number, isOn: boolean) => void;
  isPending?: boolean;
  size?: number;
  style?: any;
}

export const LampButton: React.FC<LampButtonProps> = ({
  id,
  isOn,
  onToggle,
  isPending = false,
  size = 80,
  style,
}) => {
  const scaleValue = new Animated.Value(1);
  const glowValue = new Animated.Value(0);

  useEffect(() => {
    // Stop any existing animations
    glowValue.stopAnimation();
    
    // Glow animation when lamp is on (only for native platforms)
    if (isOn && !isPending && Platform.OS !== 'web') {
      const glowAnimation = Animated.loop(
        Animated.sequence([
          Animated.timing(glowValue, {
            toValue: 1,
            duration: 1000,
            useNativeDriver: false,
          }),
          Animated.timing(glowValue, {
            toValue: 0.3,
            duration: 1000,
            useNativeDriver: false,
          }),
        ])
      );
      glowAnimation.start();
      
      return () => glowAnimation.stop();
    } else {
      glowValue.setValue(0);
    }
  }, [isOn, isPending, glowValue]);

  const handlePress = () => {
    // Scale animation on press
    Animated.sequence([
      Animated.timing(scaleValue, {
        toValue: 0.95,
        duration: 100,
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.timing(scaleValue, {
        toValue: 1,
        duration: 100,
        useNativeDriver: Platform.OS !== 'web',
      }),
    ]).start();

    onToggle(id, !isOn);
  };

  const getButtonColor = () => {
    if (isPending) return Theme.colors.devicePending || '#FFA500';
    return isOn ? (Theme.colors.deviceOn || '#4CAF50') : (Theme.colors.deviceOff || '#757575');
  };

  // Web-compatible shadow styles
  const getShadowStyle = () => {
    if (Platform.OS === 'web') {
      return isOn && !isPending ? {
        boxShadow: `0 0 20px ${Theme.colors.accent || '#4CAF50'}40`,
      } : {};
    } else {
      return isOn && !isPending ? {
        shadowColor: Theme.colors.accent || '#4CAF50',
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.8,
        shadowRadius: 15,
        elevation: 10,
      } : {};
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
          },
          getShadowStyle(),
        ]}
        onPress={handlePress}
        activeOpacity={0.8}
        accessibilityLabel={`Lamp ${id}`}
        accessibilityHint={`Turn lamp ${id} ${isOn ? 'off' : 'on'}`}
        accessibilityRole="button"
        accessibilityState={{ selected: isOn }}
      >
        <Text style={[styles.lampNumber, { fontSize: size * 0.25 }]}>{id}</Text>
        <Text style={[styles.lampStatus, { fontSize: size * 0.15 }]}>
          {isPending ? 'WAIT' : isOn ? 'ON' : 'OFF'}
        </Text>
      </TouchableOpacity>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  button: {
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: Theme.colors.white || '#FFFFFF',
  },
  lampNumber: {
    color: Theme.colors.white || '#FFFFFF',
    fontWeight: Theme.fonts.weight.bold || '700',
    fontFamily: Platform.select({
      ios: 'System',
      android: 'Roboto',
      web: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    }),
    textAlign: 'center',
  },
  lampStatus: {
    color: Theme.colors.white || '#FFFFFF',
    fontWeight: Theme.fonts.weight.medium || '500',
    fontFamily: Platform.select({
      ios: 'System',
      android: 'Roboto',
      web: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    }),
    textAlign: 'center',
    marginTop: 2,
  },
});