import React from 'react';
import { Platform, StyleSheet, Text, TouchableOpacity } from 'react-native';
import { Theme } from '../utils/theme';

export interface SequenceButtonProps {
  sequence: number;
  isSelected: boolean;
  onPress: (sequence: number) => void;
  disabled?: boolean;
  size?: number;
  style?: any;
}

export const SequenceButton: React.FC<SequenceButtonProps> = ({
  sequence,
  isSelected,
  onPress,
  disabled = false,
  size = 80,
  style,
}) => {
  return (
    <TouchableOpacity
      onPress={() => !disabled && onPress(sequence)}
      style={[
        styles.button,
        {
          width: size,
          height: size,
          backgroundColor: disabled ? Theme.colors.surfaceSecondary 
            : isSelected ? Theme.colors.primary 
            : Theme.colors.background,
          borderColor: disabled ? Theme.colors.borderSecondary
            : isSelected ? Theme.colors.primary 
            : Theme.colors.border,
          opacity: disabled ? 0.5 : 1,
        },
        style
      ]}
      activeOpacity={disabled ? 1 : 0.7}
    >
      <Text
        style={[
          styles.text,
          {
            color: isSelected ? Theme.colors.textInverse : Theme.colors.text,
            fontSize: size * 0.4,
          }
        ]}
      >
        {sequence}
      </Text>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  button: {
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 2,
    ...Platform.select({
      web: {
        cursor: 'pointer',
        transition: 'all 0.2s ease',
      },
      default: {},
    }),
  },
  text: {
    fontWeight: 'bold',
  },
});