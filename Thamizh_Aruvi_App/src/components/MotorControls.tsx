import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Theme } from '../utils/theme';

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

  const getButtonStyles = (dir: 'forward' | 'reverse' | 'stop') => {
    const isActive = direction === dir;
    const baseStyle = [
      styles.directionButton,
      disabled && styles.disabledButton,
    ];
    
    if (disabled) {
      return {
        styles: [...baseStyle, { backgroundColor: Theme.colors.gray }],
        activeOpacity: 1
      };
    }
    
    if (isActive) {
      let color;
      switch (dir) {
        case 'forward':
          color = Theme.colors.success;
          break;
        case 'reverse':
          color = Theme.colors.warning;
          break;
        case 'stop':
          color = Theme.colors.error;
          break;
      }
      
      return {
        styles: [
          ...baseStyle, 
          { 
            backgroundColor: color,
            borderColor: color,
            transform: [{ scale: 1.05 }]
          }
        ],
        activeOpacity: 0.8
      };
    }
    
    return {
      styles: [...baseStyle, { backgroundColor: Theme.colors.white }],
      activeOpacity: 0.6
    };
  };

  return (
    <View style={[styles.container, style]}>
      <Text style={styles.title}>Motor Controls</Text>
      
      {/* Direction Indicator */}
      <View style={styles.statusIndicator}>
        <Text style={[
          styles.statusIndicatorText, 
          { color: isRunning ? Theme.colors.deviceOn : Theme.colors.deviceOff }
        ]}>
          {isRunning ? 
            (direction === 'forward' ? 'MOVING UP' : 'MOVING DOWN') : 
            'STOPPED'}
        </Text>
      </View>
      
      {/* Vertical Direction Controls */}
      <View style={styles.verticalControls}>
        {/* Up Button (Forward) */}
        <TouchableOpacity
          style={getButtonStyles('forward').styles}
          onPress={() => {
            if (!disabled) {
              onDirectionChange('forward');
              onSpeedChange(75); // Set a default speed when going forward
            }
          }}
          activeOpacity={getButtonStyles('forward').activeOpacity}
          accessibilityLabel="Move Up"
          accessibilityRole="button"
          accessibilityState={{ selected: direction === 'forward', disabled }}
        >
          <Ionicons 
            name="chevron-up-circle" 
            size={48} 
            color={direction === 'forward' ? Theme.colors.white : Theme.colors.text} 
          />
          <Text style={[
            styles.directionText, 
            {color: direction === 'forward' ? Theme.colors.white : Theme.colors.text}
          ]}>
            UP
          </Text>
        </TouchableOpacity>

        {/* Stop Button */}
        <TouchableOpacity
          style={getButtonStyles('stop').styles}
          onPress={() => !disabled && onDirectionChange('stop')}
          activeOpacity={getButtonStyles('stop').activeOpacity}
          accessibilityLabel="Stop motor"
          accessibilityRole="button"
          accessibilityState={{ selected: direction === 'stop', disabled }}
        >
          <Ionicons 
            name="stop-circle" 
            size={48} 
            color={direction === 'stop' ? Theme.colors.white : Theme.colors.text} 
          />
          <Text style={[
            styles.directionText, 
            {color: direction === 'stop' ? Theme.colors.white : Theme.colors.text}
          ]}>
            STOP
          </Text>
        </TouchableOpacity>

        {/* Down Button (Reverse) */}
        <TouchableOpacity
          style={getButtonStyles('reverse').styles}
          onPress={() => {
            if (!disabled) {
              onDirectionChange('reverse');
              onSpeedChange(75); // Set a default speed when going reverse
            }
          }}
          activeOpacity={getButtonStyles('reverse').activeOpacity}
          accessibilityLabel="Move Down"
          accessibilityRole="button"
          accessibilityState={{ selected: direction === 'reverse', disabled }}
        >
          <Ionicons 
            name="chevron-down-circle" 
            size={48} 
            color={direction === 'reverse' ? Theme.colors.white : Theme.colors.text} 
          />
          <Text style={[
            styles.directionText, 
            {color: direction === 'reverse' ? Theme.colors.white : Theme.colors.text}
          ]}>
            DOWN
          </Text>
        </TouchableOpacity>
      </View>

      {/* We've removed the old status section since we have the indicator at the top */}

      {/* Emergency Stop */}
      <TouchableOpacity
        style={[styles.emergencyButton, disabled && styles.disabledButton]}
        onPress={() => !disabled && handleEmergencyStop()}
        onLongPress={() => !disabled && handleEmergencyStop()}
        onPressIn={() => setIsLongPressing(true)}
        onPressOut={() => setIsLongPressing(false)}
        activeOpacity={0.8}
        accessibilityLabel="Emergency stop"
        accessibilityHint="Tap to stop motor immediately"
        accessibilityRole="button"
        disabled={disabled}
      >
        <Ionicons name="alert-circle" size={32} color={Theme.colors.white} />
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
  statusIndicator: {
    backgroundColor: Theme.colors.surfaceSecondary,
    borderRadius: Theme.borderRadius.lg,
    paddingVertical: Theme.spacing.md,
    paddingHorizontal: Theme.spacing.md,
    marginVertical: Theme.spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Theme.colors.border,
    minHeight: 60,
    width: '100%',
  },
  statusIndicatorText: {
    fontSize: Theme.fonts.size.lg,
    fontWeight: Theme.fonts.weight.bold,
    fontFamily: Theme.fonts.family.regular,
    letterSpacing: 1.5,
    textAlign: 'center',
  },
  verticalControls: {
    alignItems: 'center',
    width: '100%',
    justifyContent: 'space-between',
    marginVertical: Theme.spacing.xl,
  },
  directionButton: {
    width: '90%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Theme.spacing.lg,
    marginBottom: Theme.spacing.lg,
    borderRadius: Theme.borderRadius.lg,
    borderWidth: 2,
    borderColor: Theme.colors.border,
    ...Theme.shadows.md,
    minHeight: 100,
    elevation: 3,
  },
  directionText: {
    fontSize: Theme.fonts.size.lg,
    fontWeight: Theme.fonts.weight.bold,
    fontFamily: Theme.fonts.family.regular,
    marginTop: Theme.spacing.sm,
    letterSpacing: 1,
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
    justifyContent: 'center',
    flexDirection: 'row',
    marginTop: Theme.spacing.lg,
    ...Theme.shadows.lg,
  },
  emergencyText: {
    fontSize: Theme.fonts.size.md,
    fontWeight: Theme.fonts.weight.bold,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.white,
    letterSpacing: 1,
    marginLeft: Theme.spacing.sm,
  },
  disabledButton: {
    opacity: 0.5,
  },
});