import Slider from '@react-native-community/slider';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Theme } from '../utils/theme';

interface BrightnessSliderProps {
  brightness: number;
  onBrightnessChange: (brightness: number) => void;
  disabled?: boolean;
  label?: string;
}

export const BrightnessSlider: React.FC<BrightnessSliderProps> = ({
  brightness,
  onBrightnessChange,
  disabled = false,
  label = 'Brightness',
}) => {
  const [localBrightness, setLocalBrightness] = useState(brightness);

  useEffect(() => {
    setLocalBrightness(brightness);
  }, [brightness]);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.label}>{label}</Text>
        <Text style={styles.value}>{Math.round(localBrightness)}%</Text>
      </View>
      <Slider
        style={styles.slider}
        value={localBrightness}
        onValueChange={setLocalBrightness}
        onSlidingComplete={() => onBrightnessChange(localBrightness)}
        minimumValue={0}
        maximumValue={100}
        step={1}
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