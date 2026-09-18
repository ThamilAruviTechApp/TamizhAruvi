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
    if (isPending) return '#f59e0b';
    return isOn ? '#d97706' : '#ffffff';
  };

  const getBorderColor = () => {
    if (isPending) return '#f59e0b';
    return isOn ? '#b45309' : '#cbd5e1';
  };

  // Web-compatible shadow styles
  const getShadowStyle = () => {
    if (Platform.OS === 'web') {
      return isOn && !isPending ? {
        boxShadow: '0 0 20px rgba(245, 158, 11, 0.45)',
      } : {};
    } else {
      return isOn && !isPending ? {
        shadowColor: '#f59e0b',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.6,
        shadowRadius: 10,
        elevation: 6,
      } : {
        shadowColor: '#0f172a',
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
        accessibilityHint={`Turn lamp ${id} ${isOn ? 'off' : 'on'}`}
        accessibilityRole="button"
        accessibilityState={{ selected: isOn }}
      >
        <Text style={[styles.lampNumber, { fontSize: size * 0.25, color: isOn ? '#ffffff' : '#0f172a' }]}>{id}</Text>
        <Text style={[styles.lampStatus, { fontSize: size * 0.15, color: isOn ? '#fef3c7' : '#64748b' }]}>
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
    borderWidth: 2.5,
  },
  lampNumber: {
    fontWeight: '800',
    fontFamily: Platform.select({
      ios: 'Menlo',
      android: 'monospace',
      web: 'monospace',
    }),
    textAlign: 'center',
  },
  lampStatus: {
    fontWeight: '700',
    letterSpacing: 0.5,
    fontFamily: Platform.select({
      ios: 'Menlo',
      android: 'monospace',
      web: 'monospace',
    }),
    textAlign: 'center',
    marginTop: 1,
  },
});