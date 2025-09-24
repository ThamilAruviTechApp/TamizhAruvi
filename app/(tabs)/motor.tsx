import { MotorControls } from '@/src/components/MotorControls';
import { useDebouncedPublish } from '@/src/hooks/useDebouncedPublish';
import { useMqtt } from '@/src/hooks/useMqtt';
import { isUIEnabled, shouldUseMqtt } from '@/src/utils/devConfig';
import { Theme } from '@/src/utils/theme';
import { MqttTopics } from '@/src/utils/topics';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

interface MotorState {
  speed: number;
  direction: 'forward' | 'reverse' | 'stop';
  isRunning: boolean;
}

export default function MotorScreen() {
  const { isConnected, lastMessage, emergencyStop } = useMqtt();
  const { debouncedPublish } = useDebouncedPublish({ delay: 200 });
  
  const [motorState, setMotorState] = useState<MotorState>({
    speed: 0,
    direction: 'stop',
    isRunning: false,
  });

  // Listen for motor state updates
  useEffect(() => {
    if (lastMessage) {
      try {
        if (lastMessage.topic === MqttTopics.MOTOR.SPEED_STATE) {
          const state = JSON.parse(lastMessage.payload);
          setMotorState(prev => ({ ...prev, speed: state.speed }));
        } else if (lastMessage.topic === MqttTopics.MOTOR.DIRECTION_STATE) {
          const state = JSON.parse(lastMessage.payload);
          setMotorState(prev => ({ ...prev, direction: state.direction }));
        } else if (lastMessage.topic === MqttTopics.MOTOR.POWER_STATE) {
          const state = JSON.parse(lastMessage.payload);
          setMotorState(prev => ({ ...prev, isRunning: state.isRunning }));
        }
      } catch (error) {
        console.error('Failed to parse motor state:', error);
      }
    }
  }, [lastMessage]);

  const handleSpeedChange = async (speed: number) => {
    // Always allow UI updates for immediate feedback
    setMotorState(prev => ({ ...prev, speed }));

    // Only send MQTT commands if we should use MQTT
    if (shouldUseMqtt(isConnected)) {
      try {
        await debouncedPublish(
          MqttTopics.MOTOR.SPEED_SET,
          { speed, timestamp: new Date().toISOString() }
        );
      } catch (error) {
        console.error('Failed to change motor speed:', error);
      }
    }
  };

  const handleDirectionChange = async (direction: 'forward' | 'reverse' | 'stop') => {
    // Always allow UI updates for immediate feedback
    setMotorState(prev => ({ ...prev, direction }));

    // Only send MQTT commands if we should use MQTT
    if (shouldUseMqtt(isConnected)) {
      try {
        await debouncedPublish(
          MqttTopics.MOTOR.DIRECTION_SET,
          { direction, timestamp: new Date().toISOString() }
        );

        // Also update power state
        const isRunning = direction !== 'stop' && motorState.speed > 0;
        await debouncedPublish(
          MqttTopics.MOTOR.POWER_SET,
          { isRunning, timestamp: new Date().toISOString() }
        );
      } catch (error) {
        console.error('Failed to change motor direction:', error);
      }
    }
  };

  const handleEmergencyStop = async () => {
    try {
      // Send emergency stop to system-wide topic
      await emergencyStop();
      
      // Also send motor-specific emergency stop
      await debouncedPublish(
        MqttTopics.MOTOR.EMERGENCY_STOP,
        { 
          action: 'emergency_stop',
          source: 'mobile_app',
          timestamp: new Date().toISOString() 
        }
      );

      // Update local state immediately
      setMotorState(prev => ({ 
        ...prev, 
        direction: 'stop', 
        speed: 0, 
        isRunning: false 
      }));
    } catch (error) {
      console.error('Emergency stop failed:', error);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={[]}>
      <StatusBar style="auto" />
      <ScrollView style={styles.scrollView} contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.title}>Launch Motor</Text>
          <Text style={styles.subtitle}>Control motor speed and direction</Text>
        </View>
      {/* Motor Controls */}
      <MotorControls
        speed={motorState.speed}
        direction={motorState.direction}
        isRunning={motorState.isRunning}
        onSpeedChange={handleSpeedChange}
        onDirectionChange={handleDirectionChange}
        onEmergencyStop={handleEmergencyStop}
        disabled={!isUIEnabled(isConnected)}
        style={styles.motorControls}
      />

      {/* Detailed Status */}
      <View style={styles.statusCard}>
        <Text style={styles.statusTitle}>Motor Status</Text>
        
        <View style={styles.statusGrid}>
          <View style={styles.statusItem}>
            <Text style={styles.statusLabel}>Speed</Text>
            <Text style={[styles.statusValue, { fontSize: Theme.fonts.size.xl }]}>
              {motorState.speed}%
            </Text>
          </View>
          
          <View style={styles.statusItem}>
            <Text style={styles.statusLabel}>Direction</Text>
            <Text style={[styles.statusValue, { fontSize: Theme.fonts.size.xl }]}>
              {motorState.direction.toUpperCase()}
            </Text>
          </View>
        </View>

        <View style={styles.statusRow}>
          <Text style={styles.statusLabel}>Motor Status:</Text>
          <Text style={[styles.statusValue, { 
            color: motorState.isRunning ? Theme.colors.deviceOn : Theme.colors.deviceOff 
          }]}>
            {motorState.isRunning ? 'RUNNING' : 'STOPPED'}
          </Text>
        </View>

        <View style={styles.statusRow}>
          <Text style={styles.statusLabel}>Connection:</Text>
          <Text style={[styles.statusValue, { 
            color: isConnected ? Theme.colors.connected : Theme.colors.disconnected 
          }]}>
            {isConnected ? 'Connected' : 'Disconnected'}
          </Text>
        </View>
      </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Theme.colors.background,
  },
  scrollView: {
    flex: 1,
  },
  content: {
    padding: Theme.spacing.md,
    paddingBottom: Platform.OS === 'android' ? Theme.spacing['4xl'] : Theme.spacing['2xl'],
  },
  header: {
    alignItems: 'center',
    marginBottom: Theme.spacing.lg,
  },
  title: {
    fontSize: Theme.fonts.size.title,
    fontWeight: Theme.fonts.weight.bold,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.primary,
    textAlign: 'center',
    marginBottom: Theme.spacing.xs,
  },
  subtitle: {
    fontSize: Theme.fonts.size.md,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.textSecondary,
    textAlign: 'center',
    marginBottom: Theme.spacing.lg,
  },
  warningCard: {
    backgroundColor: Theme.colors.warning,
    padding: Theme.spacing.md,
    borderRadius: Theme.borderRadius.lg,
    marginBottom: Theme.spacing.lg,
    alignItems: 'center',
    ...Theme.shadows.md,
  },
  warningIcon: {
    fontSize: 32,
    marginBottom: Theme.spacing.xs,
  },
  warningTitle: {
    fontSize: Theme.fonts.size.lg,
    fontWeight: Theme.fonts.weight.bold,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.white,
    marginBottom: Theme.spacing.sm,
  },
  warningText: {
    fontSize: Theme.fonts.size.sm,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.white,
    textAlign: 'center',
    lineHeight: Theme.fonts.lineHeight.relaxed * Theme.fonts.size.sm,
  },
  motorControls: {
    marginBottom: Theme.spacing.lg,
  },
  statusCard: {
    backgroundColor: Theme.colors.white,
    padding: Theme.spacing.md,
    borderRadius: Theme.borderRadius.lg,
    marginBottom: Theme.spacing.lg,
    ...Theme.shadows.md,
  },
  statusTitle: {
    fontSize: Theme.fonts.size.lg,
    fontWeight: Theme.fonts.weight.semibold,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.black,
    marginBottom: Theme.spacing.md,
    textAlign: 'center',
  },
  statusGrid: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: Theme.spacing.lg,
  },
  statusItem: {
    alignItems: 'center',
  },
  statusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Theme.spacing.sm,
  },
  statusLabel: {
    fontSize: Theme.fonts.size.md,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.textSecondary,
  },
  statusValue: {
    fontSize: Theme.fonts.size.md,
    fontWeight: Theme.fonts.weight.semibold,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.black,
  },
  guideCard: {
    backgroundColor: Theme.colors.info,
    padding: Theme.spacing.md,
    borderRadius: Theme.borderRadius.lg,
    ...Theme.shadows.md,
  },
  guideTitle: {
    fontSize: Theme.fonts.size.lg,
    fontWeight: Theme.fonts.weight.semibold,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.white,
    marginBottom: Theme.spacing.md,
    textAlign: 'center',
  },
  guideText: {
    fontSize: Theme.fonts.size.sm,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.white,
    marginBottom: Theme.spacing.xs,
    lineHeight: Theme.fonts.lineHeight.relaxed * Theme.fonts.size.sm,
  },
  guideStep: {
    fontWeight: Theme.fonts.weight.bold,
  },
});