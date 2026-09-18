import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Theme } from '../utils/theme';

export interface MotorControlsProps {
  speed?: number;
  direction: 'open' | 'forward' | 'reverse' | 'stop';
  isRunning: boolean;
  onSpeedChange: (speed: number) => void;
  onDirectionChange: (direction: 'open' | 'stop') => void;
  style?: any;
  disabled?: boolean;
}

export const MotorControls: React.FC<MotorControlsProps> = ({
  speed,
  direction,
  isRunning,
  onSpeedChange,
  onDirectionChange,
  style,
  disabled = false,
}) => {
  const isOpenActive = isRunning && (direction === 'open' || direction === 'forward');
  const isStopActive = !isRunning || direction === 'stop';

  return (
    <View style={[styles.container, style]}>
      {/* Rig Status Indicator */}
      <View
        style={[
          styles.statusIndicator,
          isOpenActive && styles.statusIndicatorOpen,
          isStopActive && styles.statusIndicatorStop,
        ]}
      >
        <Text
          style={[
            styles.statusIndicatorText,
            { color: isOpenActive ? '#059669' : '#e11d48' },
          ]}
        >
          {isOpenActive ? 'RIG OPENING / RUNNING' : 'RIG STOPPED'}
        </Text>
      </View>

      {/* Primary Action Controls: Only OPEN and STOP */}
      <View style={styles.controlsContainer}>
        {/* Open Button */}
        <TouchableOpacity
          style={[
            styles.actionButton,
            isOpenActive ? styles.openButtonActive : styles.openButtonInactive,
            disabled && styles.disabledButton,
          ]}
          onPress={() => {
            if (!disabled) {
              onDirectionChange('open');
              onSpeedChange(75);
            }
          }}
          activeOpacity={0.8}
          accessibilityLabel="Open Launch Motor Rig"
          accessibilityRole="button"
          disabled={disabled}
        >
          <Ionicons
            name="play-circle"
            size={40}
            color={isOpenActive ? '#ffffff' : '#059669'}
          />
          <Text
            style={[
              styles.actionButtonText,
              { color: isOpenActive ? '#ffffff' : '#059669' },
            ]}
          >
            OPEN
          </Text>
        </TouchableOpacity>

        {/* Stop Button */}
        <TouchableOpacity
          style={[
            styles.actionButton,
            isStopActive ? styles.stopButtonActive : styles.stopButtonInactive,
            disabled && styles.disabledButton,
          ]}
          onPress={() => {
            if (!disabled) {
              onDirectionChange('stop');
            }
          }}
          activeOpacity={0.8}
          accessibilityLabel="Stop Launch Motor Rig"
          accessibilityRole="button"
          disabled={disabled}
        >
          <Ionicons
            name="stop-circle"
            size={40}
            color={isStopActive ? '#ffffff' : '#e11d48'}
          />
          <Text
            style={[
              styles.actionButtonText,
              { color: isStopActive ? '#ffffff' : '#e11d48' },
            ]}
          >
            STOP
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: 18,
    backgroundColor: '#ffffff',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  statusIndicator: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 20,
  },
  statusIndicatorOpen: {
    backgroundColor: '#ecfdf5',
    borderColor: '#a7f3d0',
  },
  statusIndicatorStop: {
    backgroundColor: '#fff1f2',
    borderColor: '#fecdd3',
  },
  statusIndicatorText: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 1.5,
    textAlign: 'center',
  },
  controlsContainer: {
    gap: 16,
    alignItems: 'center',
    width: '100%',
  },
  actionButton: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 20,
    borderRadius: 14,
    borderWidth: 2,
    gap: 12,
  },
  openButtonActive: {
    backgroundColor: '#059669',
    borderColor: '#047857',
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 3,
  },
  openButtonInactive: {
    backgroundColor: '#ffffff',
    borderColor: '#a7f3d0',
  },
  stopButtonActive: {
    backgroundColor: '#e11d48',
    borderColor: '#be123c',
    shadowColor: '#e11d48',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 3,
  },
  stopButtonInactive: {
    backgroundColor: '#ffffff',
    borderColor: '#fecdd3',
  },
  actionButtonText: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  disabledButton: {
    opacity: 0.4,
  },
});