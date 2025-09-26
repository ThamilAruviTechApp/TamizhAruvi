import React, { useEffect, useRef, useState } from 'react';
import { PanResponder, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Theme } from '../utils/theme';

interface BrightnessSliderProps {
  brightness: number;
  onBrightnessChange: (value: number) => void;
  label?: string;
  min?: number;
  max?: number;
  step?: number;
  style?: any;
  disabled?: boolean;
}

export const BrightnessSlider: React.FC<BrightnessSliderProps> = ({
  brightness,
  onBrightnessChange,
  label = 'Brightness',
  min = 0,
  max = 100,
  step = 1,
  style,
  disabled = false,
}) => {
  const [displayValue, setDisplayValue] = useState(isNaN(brightness) ? min : brightness);
  const [sliderWidth, setSliderWidth] = useState(200);
  const [isSliding, setIsSliding] = useState(false);
  
  useEffect(() => {
    if (!isSliding && !isNaN(brightness)) {
      setDisplayValue(brightness);
    }
  }, [brightness, isSliding]);

  const percentage = ((displayValue - min) / (max - min)) * 100;

  const sliderRef = useRef<View>(null);

  const getLocationX = (evt: any) => {
    if (Platform.OS === 'web') {
      // On web, handle both mouse and touch events
      let clientX;
      if (evt.touches && evt.touches.length > 0) {
        // Touch event
        clientX = evt.touches[0].clientX;
      } else if (evt.changedTouches && evt.changedTouches.length > 0) {
        // Touch end event
        clientX = evt.changedTouches[0].clientX;
      } else {
        // Mouse event
        clientX = evt.clientX;
      }
      
      // Find the slider container to get its bounds
      const sliderElement = evt.currentTarget;
      const rect = sliderElement.getBoundingClientRect();
      return clientX - rect.left;
    } else {
      // On native, use locationX
      return evt.nativeEvent.locationX;
    }
  };

  const panResponder = PanResponder.create({
    onStartShouldSetPanResponder: () => !disabled,
    onMoveShouldSetPanResponder: () => !disabled,
    onPanResponderGrant: (evt) => {
      setIsSliding(true);
      // Handle initial touch position
      const locationX = getLocationX(evt);
      const newPercentage = Math.max(0, Math.min(100, (locationX / sliderWidth) * 100));
      const newValue = min + (newPercentage / 100) * (max - min);
      const roundedValue = Math.round(newValue / step) * step;
      setDisplayValue(roundedValue);
    },
    onPanResponderMove: (evt, gestureState) => {
      const locationX = getLocationX(evt);
      const newPercentage = Math.max(0, Math.min(100, (locationX / sliderWidth) * 100));
      const newValue = min + (newPercentage / 100) * (max - min);
      const roundedValue = Math.round(newValue / step) * step;
      setDisplayValue(roundedValue);
      onBrightnessChange(roundedValue);
    },
    onPanResponderRelease: () => {
      setIsSliding(false);
      onBrightnessChange(displayValue);
    },
  });

  const getBrightnessIcon = () => {
    if (displayValue === 0) return '🌑';
    if (displayValue < 25) return '🌘';
    if (displayValue < 50) return '🌗';
    if (displayValue < 75) return '🌖';
    return '🌕';
  };

  const handleButtonChange = (delta: number) => {
    if (disabled) return;
    const newValue = Math.max(min, Math.min(max, displayValue + delta));
    setDisplayValue(newValue);
    onBrightnessChange(newValue);
  };

  const handleTrackPress = (evt: any) => {
    if (disabled || isSliding) return;
    
    const locationX = getLocationX(evt);
    const newPercentage = Math.max(0, Math.min(100, (locationX / sliderWidth) * 100));
    const newValue = min + (newPercentage / 100) * (max - min);
    const roundedValue = Math.round(newValue / step) * step;
    setDisplayValue(roundedValue);
    onBrightnessChange(roundedValue);
  };

  return (
    <View style={[styles.container, style]}>
      <View style={styles.header}>
        <Text style={styles.label}>{label}</Text>
        <View style={styles.valueContainer}>
          <Text style={styles.icon}>{getBrightnessIcon()}</Text>
          <Text style={styles.value}>{Math.round(displayValue)}%</Text>
        </View>
      </View>
      
      <View style={styles.controlsContainer}>
        <TouchableOpacity
          style={[styles.adjustButton, (disabled || displayValue <= min) && styles.buttonDisabled]}
          onPress={() => handleButtonChange(-10)}
          disabled={disabled || displayValue <= min}
        >
          <Text style={styles.buttonText}>-</Text>
        </TouchableOpacity>

        <View
          ref={sliderRef}
          style={[
            styles.sliderContainer,
            Platform.OS === 'web' && {
              cursor: disabled ? 'not-allowed' : 'pointer',
            } as any
          ]}
          onLayout={(event) => setSliderWidth(event.nativeEvent.layout.width)}
          {...panResponder.panHandlers}
          {...(Platform.OS === 'web' && {
            onClick: handleTrackPress,
          })}
        >
          <View style={styles.track}>
            <View
              style={[
                styles.fill,
                {
                  width: `${percentage}%`,
                },
              ]}
            />
            <View
              style={[
                styles.thumb,
                {
                  left: `${percentage}%`,
                  transform: [{ translateX: -12 }],
                },
              ]}
            />
          </View>
        </View>

        <TouchableOpacity
          style={[styles.adjustButton, (disabled || displayValue >= max) && styles.buttonDisabled]}
          onPress={() => handleButtonChange(10)}
          disabled={disabled || displayValue >= max}
        >
          <Text style={styles.buttonText}>+</Text>
        </TouchableOpacity>
      </View>
      
      <View style={styles.tickContainer}>
        <Text style={styles.tickLabel}>{min}%</Text>
        <Text style={styles.tickLabel}>50%</Text>
        <Text style={styles.tickLabel}>{max}%</Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingVertical: Theme.spacing.md,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Theme.spacing.sm,
  },
  label: {
    fontSize: Theme.fonts.size.md,
    fontWeight: Theme.fonts.weight.semibold,
    fontFamily: Platform.select({
      ios: 'System',
      android: 'Roboto', 
      web: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    }),
    color: Theme.colors.black,
  },
  valueContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  icon: {
    fontSize: 18,
    marginRight: Theme.spacing.xs,
  },
  value: {
    fontSize: Theme.fonts.size.md,
    fontWeight: Theme.fonts.weight.bold,
    fontFamily: Platform.select({
      ios: 'System',
      android: 'Roboto',
      web: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    }),
    color: Theme.colors.primary,
    minWidth: 45,
    textAlign: 'right',
  },
  controlsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Theme.spacing.sm,
  },
  adjustButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: Theme.colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: Theme.spacing.xs,
  },
  buttonDisabled: {
    backgroundColor: Theme.colors.textSecondary,
  },
  buttonText: {
    fontSize: Theme.fonts.size.lg,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.white,
  },
  sliderContainer: {
    flex: 1,
    height: 40,
    justifyContent: 'center',
    marginHorizontal: Theme.spacing.sm,
  },
  track: {
    height: 6,
    backgroundColor: Theme.colors.borderSecondary,
    borderRadius: 3,
    position: 'relative',
  },
  fill: {
    height: 6,
    backgroundColor: Theme.colors.accent,
    borderRadius: 3,
    position: 'absolute',
    left: 0,
    top: 0,
  },
  thumb: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: Theme.colors.accent,
    borderWidth: 2,
    borderColor: Theme.colors.white,
    position: 'absolute',
    top: -9,
    ...(Platform.OS === 'web' ? {
      boxShadow: '0 2px 8px rgba(0,0,0,0.25)',
    } : {
      shadowColor: '#000',
      shadowOffset: {
        width: 0,
        height: 2,
      },
      shadowOpacity: 0.25,
      shadowRadius: 3.84,
      elevation: 5,
    }),
  },
  tickContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: Theme.spacing.md,
    marginTop: Theme.spacing.xs,
  },
  tickLabel: {
    fontSize: Theme.fonts.size.xs,
    color: Theme.colors.textSecondary,
    fontFamily: Platform.select({
      ios: 'System',
      android: 'Roboto',
      web: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    }),
  },
});