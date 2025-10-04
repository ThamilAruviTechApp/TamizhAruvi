import { MaterialIcons } from '@expo/vector-icons';
import {
  HStack,
  Slider,
  SliderFilledTrack,
  SliderThumb,
  SliderTrack,
  Text
} from '@gluestack-ui/themed';
import React from 'react';
import { View } from 'react-native';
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
}) => {
  // Use the prop value directly instead of local state
  const currentValue = value || brightness;

  const handleValueChange = (newValue: number) => {
    const boundedValue = Math.round(Math.max(min, Math.min(max, newValue)));
    if (onBrightnessChange) onBrightnessChange(boundedValue);
    if (onValueChange) onValueChange(boundedValue);
  };

  return (
    <View style={{ backgroundColor: Theme.colors.white, padding: 16, borderRadius: Theme.borderRadius.lg }}>
      <HStack style={{ justifyContent: 'space-between', marginBottom: 8 }}>
        <Text style={{ color: Theme.colors.textSecondary, fontSize: 16 }}>
          {label}
        </Text>
        <Text style={{ color: Theme.colors.primary, fontSize: 16, fontWeight: 'bold' }}>
          {Math.round(currentValue)}%
        </Text>
      </HStack>
      <Slider
        value={currentValue}
        onChange={handleValueChange}
        minValue={min}
        maxValue={max}
        step={step}
        isDisabled={disabled}
        borderRadius="full"
        borderWidth={2}
        borderColor={Theme.colors.border}>
        <SliderTrack style={{ backgroundColor: Theme.colors.border }}>
          <SliderFilledTrack 
            style={{ backgroundColor: disabled ? Theme.colors.gray : Theme.colors.primary }}
          />
        </SliderTrack>
        <SliderThumb
          style={{
            backgroundColor: disabled ? Theme.colors.gray : Theme.colors.primary,
            padding: 8,
            width: 36,
            borderWidth: 1,
            borderColor: Theme.colors.white,
          }}
        >
          <MaterialIcons 
            name="brightness-medium" 
            size={19} 
            color={Theme.colors.white}
          />
        </SliderThumb>
      </Slider>
    </View>
  );
};

