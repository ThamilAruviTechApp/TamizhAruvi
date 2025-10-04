import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Theme } from '../utils/theme';
import { SequenceButton } from './SequenceButton';

export interface SequenceButtonsProps {
  activeSequence: number;
  onSelectSequence: (sequence: number) => void;
  disabled?: boolean;
}

export const SequenceButtons: React.FC<SequenceButtonsProps> = ({
  activeSequence,
  onSelectSequence,
  disabled = false,
}) => {
  const sequences = [0, 1, 2, 3];

  return (
    <View style={styles.container}>
      {sequences.map((sequence) => (
        <SequenceButton
          key={sequence}
          sequence={sequence}
          isSelected={sequence === activeSequence}
          onPress={onSelectSequence}
          disabled={disabled}
          style={styles.button}
        />
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Theme.spacing.sm,
  },
  button: {
    flex: 1,
  },
});