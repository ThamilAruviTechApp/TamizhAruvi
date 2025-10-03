import Slider from '@react-native-community/slider';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Theme } from '../utils/theme';

interface BrightnessSliderProps {
  brightness?: number;
  value?: number;
  onBrightnessChange?: (brightness: number) => void;
  onValueChange?: (value: number) => void;
  disabled?: boolean;
  label?: string;
  min?: number;
  max?: number;
  step?: number;
  minimumValue?: number;
  maximumValue?: number;
}

export const BrightnessSlider: React.FC<BrightnessSliderProps> = ({
  brightness = 0,
  value = 0,
  onBrightnessChange,
  onValueChange,
  disabled = false,
  label = 'Brightness',
  min = 0,
  max = 100,
  step = 1,
  minimumValue,
  maximumValue,
}) => {
  // Use either brightness or value, prioritizing value if both are provided
  const initialValue = typeof value !== 'undefined' ? value : brightness;
  const [localValue, setLocalValue] = useState(initialValue);
  const [lastEmittedValue, setLastEmittedValue] = useState(initialValue);
  
  // Timeout reference for debouncing
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  // Handler that calls either onBrightnessChange or onValueChange
  const handleValueChange = (newValue: number) => {
    // Skip if the value is the same as last emitted (prevents duplicate updates)
    if (newValue === lastEmittedValue) return;
    
    setLastEmittedValue(newValue);
    
    if (onBrightnessChange) onBrightnessChange(newValue);
    if (onValueChange) onValueChange(newValue);
  };
  
  // Clean up any existing timer on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    // Update local state when props change, but only if it's different
    // from our current value to avoid unnecessary re-renders
    const newValue = typeof value !== 'undefined' ? value : brightness;
    if (newValue !== localValue) {
      setLocalValue(newValue);
      setLastEmittedValue(newValue);
    }
  }, [brightness, value, localValue]);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.label}>{label}</Text>
        <Text style={styles.value}>{Math.round(localValue)}%</Text>
      </View>
      <Slider
        style={styles.slider}
        value={localValue}
        onValueChange={(val) => {
          // Update local value immediately for smooth UI experience
          setLocalValue(val);
          
          // Clear any existing timer
          if (timerRef.current) {
            clearTimeout(timerRef.current);
          }
          
          // Only emit value changes after a short delay to avoid spamming updates
          timerRef.current = setTimeout(() => {
            handleValueChange(val);
          }, 100); // 100ms debounce
        }}
        // When sliding is complete, ensure the value is persisted
        onSlidingComplete={(val) => {
          // Make sure we're using the final value from the slider event
          setLocalValue(val);
          handleValueChange(val);
        }}
        minimumValue={minimumValue ?? min}
        maximumValue={maximumValue ?? max}
        step={step}
        thumbTintColor={disabled ? Theme.colors.gray : Theme.colors.primary}
        minimumTrackTintColor={Theme.colors.primary}
        maximumTrackTintColor={Theme.colors.border}
        disabled={disabled}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
    paddingVertical: Theme.spacing.sm,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Theme.spacing.xs,
  },
  label: {
    fontSize: Theme.fonts.size.md,
    fontWeight: Theme.fonts.weight.medium,
    color: Theme.colors.textSecondary,
    fontFamily: Theme.fonts.family.regular,
  },
  value: {
    fontSize: Theme.fonts.size.md,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.primary,
    fontFamily: Theme.fonts.family.regular,
  },
  slider: {
    height: 40,
    width: '100%',
  },
});