import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Theme } from '../utils/theme';

export interface Pattern {
  id: string;
  name: string;
  description: string;
  icon: string;
}

interface PatternPickerProps {
  patterns: Pattern[];
  selectedPattern: string;
  onPatternSelect: (patternId: string) => void;
  label?: string;
  style?: any;
  disabled?: boolean;
}

export const PatternPicker: React.FC<PatternPickerProps> = ({
  patterns,
  selectedPattern,
  onPatternSelect,
  label = 'Pattern',
  style,
  disabled = false,
}) => {
  return (
    <View style={[styles.container, style]}>
      <Text style={styles.label}>{label}</Text>
      
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.patternContainer}
        style={styles.scrollView}
      >
        {patterns.map((pattern) => {
          const isSelected = pattern.id === selectedPattern;
          return (
            <TouchableOpacity
              key={pattern.id}
              style={[
                styles.patternButton,
                isSelected && styles.selectedPatternButton,
                disabled && styles.disabledButton,
              ]}
              onPress={() => !disabled && onPatternSelect(pattern.id)}
              activeOpacity={0.7}
              accessibilityLabel={`Pattern ${pattern.name}`}
              accessibilityHint={pattern.description}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected, disabled }}
            >
              <Text style={[styles.patternIcon, isSelected && styles.selectedPatternIcon]}>
                {pattern.icon}
              </Text>
              <Text style={[styles.patternName, isSelected && styles.selectedPatternName]}>
                {pattern.name}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingVertical: Theme.spacing.md,
  },
  label: {
    fontSize: Theme.fonts.size.md,
    fontWeight: Theme.fonts.weight.semibold,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.black,
    marginBottom: Theme.spacing.sm,
  },
  scrollView: {
    flexGrow: 0,
  },
  patternContainer: {
    paddingHorizontal: Theme.spacing.sm,
  },
  patternButton: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Theme.spacing.md,
    paddingVertical: Theme.spacing.sm,
    marginHorizontal: Theme.spacing.xs,
    borderRadius: Theme.borderRadius.lg,
    backgroundColor: Theme.colors.white,
    borderWidth: 2,
    borderColor: Theme.colors.border,
    minWidth: 80,
    ...Theme.shadows.sm,
  },
  selectedPatternButton: {
    backgroundColor: Theme.colors.accent,
    borderColor: Theme.colors.primary,
  },
  disabledButton: {
    opacity: 0.5,
  },
  patternIcon: {
    fontSize: 24,
    marginBottom: Theme.spacing.xs,
  },
  selectedPatternIcon: {
    // Icon color doesn't change, but we could add effects here
  },
  patternName: {
    fontSize: Theme.fonts.size.sm,
    fontWeight: Theme.fonts.weight.medium,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.black,
    textAlign: 'center',
  },
  selectedPatternName: {
    color: Theme.colors.primary,
    fontWeight: Theme.fonts.weight.bold,
  },
});