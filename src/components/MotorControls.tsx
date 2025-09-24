import React, { useState } from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Theme } from '../utils/theme';
import { BrightnessSlider } from './BrightnessSlider';

export interface MotorControlsProps {
  speed: number;
  direction: 'forward' | 'reverse' | 'stop';
  isRunning: boolean;
  onSpeedChange: (speed: number) => void;
  onDirectionChange: (direction: 'forward' | 'reverse' | 'stop') => void;
  onEmergencyStop: () => void;
  style?: any;
  disabled?: boolean;
}

export const MotorControls: React.FC<MotorControlsProps> = ({
  speed,
  direction,
  isRunning,
  onSpeedChange,
  onDirectionChange,
  onEmergencyStop,
  style,
  disabled = false,
}) => {
  const [isLongPressing, setIsLongPressing] = useState(false);

  const handleEmergencyStop = () => {
    Alert.alert(
      'Emergency Stop',
      'Are you sure you want to stop the motor immediately?',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'STOP',
          style: 'destructive',
          onPress: onEmergencyStop,
        },
      ]
    );
  };

  const getDirectionIcon = (dir: 'forward' | 'reverse' | 'stop') => {
    switch (dir) {
      case 'forward':
        return '▶️';
      case 'reverse':
        return '◀️';
      case 'stop':
        return '⏹️';
      default:
        return '⏹️';
    }
  };

  const getDirectionColor = (dir: 'forward' | 'reverse' | 'stop') => {
    if (disabled) return Theme.colors.textSecondary;
    
    switch (dir) {
      case 'forward':
        return direction === 'forward' ? Theme.colors.deviceOn : Theme.colors.textSecondary;
      case 'reverse':
        return direction === 'reverse' ? Theme.colors.deviceOn : Theme.colors.textSecondary;
      case 'stop':
        return direction === 'stop' ? Theme.colors.deviceOff : Theme.colors.textSecondary;
      default:
        return Theme.colors.textSecondary;
    }
  };

  return (
    <View style={[styles.container, style]}>
      <Text style={styles.title}>Motor Controls</Text>
      
      {/* Speed Control */}
      <View style={styles.speedSection}>
        <BrightnessSlider
          value={speed}
          onValueChange={onSpeedChange}
          label="Speed"
          min={0}
          max={100}
          step={5}
          disabled={disabled}
        />
      </View>

      {/* Direction Controls */}
      <View style={styles.directionSection}>
        <Text style={styles.sectionLabel}>Direction</Text>
        <View style={styles.directionButtons}>
          <TouchableOpacity
            style={[
              styles.directionButton,
              { backgroundColor: getDirectionColor('reverse') },
              disabled && styles.disabledButton,
            ]}
            onPress={() => !disabled && onDirectionChange('reverse')}
            activeOpacity={0.7}
            accessibilityLabel="Reverse direction"
            accessibilityRole="button"
            accessibilityState={{ selected: direction === 'reverse', disabled }}
          >
            <Text style={styles.directionIcon}>{getDirectionIcon('reverse')}</Text>
            <Text style={styles.directionText}>Reverse</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.directionButton,
              { backgroundColor: getDirectionColor('stop') },
              disabled && styles.disabledButton,
            ]}
            onPress={() => !disabled && onDirectionChange('stop')}
            activeOpacity={0.7}
            accessibilityLabel="Stop motor"
            accessibilityRole="button"
            accessibilityState={{ selected: direction === 'stop', disabled }}
          >
            <Text style={styles.directionIcon}>{getDirectionIcon('stop')}</Text>
            <Text style={styles.directionText}>Stop</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.directionButton,
              { backgroundColor: getDirectionColor('forward') },
              disabled && styles.disabledButton,
            ]}
            onPress={() => !disabled && onDirectionChange('forward')}
            activeOpacity={0.7}
            accessibilityLabel="Forward direction"
            accessibilityRole="button"
            accessibilityState={{ selected: direction === 'forward', disabled }}
          >
            <Text style={styles.directionIcon}>{getDirectionIcon('forward')}</Text>
            <Text style={styles.directionText}>Forward</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Status Display */}
      <View style={styles.statusSection}>
        <Text style={styles.statusLabel}>Status:</Text>
        <View style={styles.statusInfo}>
          <Text style={[styles.statusText, { color: isRunning ? Theme.colors.deviceOn : Theme.colors.deviceOff }]}>
            {isRunning ? 'RUNNING' : 'STOPPED'}
          </Text>
          <Text style={styles.statusDetail}>
            {direction.toUpperCase()} at {speed}%
          </Text>
        </View>
      </View>

      {/* Emergency Stop */}
      <TouchableOpacity
        style={[styles.emergencyButton, disabled && styles.disabledButton]}
        onPress={() => !disabled && handleEmergencyStop()}
        onLongPress={() => !disabled && handleEmergencyStop()}
        onPressIn={() => setIsLongPressing(true)}
        onPressOut={() => setIsLongPressing(false)}
        activeOpacity={0.8}
        accessibilityLabel="Emergency stop"
        accessibilityHint="Double tap to stop motor immediately"
        accessibilityRole="button"
        disabled={disabled}
      >
        <Text style={styles.emergencyText}>EMERGENCY STOP</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: Theme.spacing.md,
    backgroundColor: Theme.colors.white,
    borderRadius: Theme.borderRadius.lg,
    ...Theme.shadows.md,
  },
  title: {
    fontSize: Theme.fonts.size.lg,
    fontWeight: Theme.fonts.weight.bold,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.black,
    textAlign: 'center',
    marginBottom: Theme.spacing.md,
  },
  speedSection: {
    marginBottom: Theme.spacing.lg,
  },
  directionSection: {
    marginBottom: Theme.spacing.lg,
  },
  sectionLabel: {
    fontSize: Theme.fonts.size.md,
    fontWeight: Theme.fonts.weight.semibold,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.black,
    marginBottom: Theme.spacing.sm,
  },
  directionButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Theme.spacing.sm,
  },
  directionButton: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: Theme.spacing.md,
    borderRadius: Theme.borderRadius.md,
    borderWidth: 2,
    borderColor: Theme.colors.white,
    ...Theme.shadows.sm,
  },
  directionIcon: {
    fontSize: 24,
    marginBottom: Theme.spacing.xs,
  },
  directionText: {
    fontSize: Theme.fonts.size.sm,
    fontWeight: Theme.fonts.weight.medium,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.white,
  },
  statusSection: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Theme.spacing.lg,
    padding: Theme.spacing.sm,
    backgroundColor: Theme.colors.surfaceSecondary,
    borderRadius: Theme.borderRadius.md,
  },
  statusLabel: {
    fontSize: Theme.fonts.size.md,
    fontWeight: Theme.fonts.weight.semibold,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.black,
  },
  statusInfo: {
    alignItems: 'flex-end',
  },
  statusText: {
    fontSize: Theme.fonts.size.md,
    fontWeight: Theme.fonts.weight.bold,
    fontFamily: Theme.fonts.family.regular,
  },
  statusDetail: {
    fontSize: Theme.fonts.size.sm,
    color: Theme.colors.textSecondary,
    fontFamily: Theme.fonts.family.regular,
  },
  emergencyButton: {
    backgroundColor: Theme.colors.error,
    padding: Theme.spacing.md,
    borderRadius: Theme.borderRadius.md,
    alignItems: 'center',
    ...Theme.shadows.lg,
  },
  emergencyIcon: {
    fontSize: 32,
    marginBottom: Theme.spacing.xs,
  },
  emergencyText: {
    fontSize: Theme.fonts.size.md,
    fontWeight: Theme.fonts.weight.bold,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.white,
    letterSpacing: 1,
  },
  disabledButton: {
    opacity: 0.5,
  },
});