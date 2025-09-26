import { MotorControls } from '@/src/components/MotorControls';
import { useConnection } from '@/src/context/ConnectionContext';
import { publish } from '@/src/services/api';
import { isUIEnabled } from '@/src/utils/devConfig';
import { Theme } from '@/src/utils/theme';
import { MqttTopics } from '@/src/utils/topics';
import { StatusBar } from 'expo-status-bar';
import React, { useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

interface MotorState {
  speed: number;
  direction: 'forward' | 'reverse' | 'stop';
  isRunning: boolean;
}

export default function MotorScreen() {
  const { isConnected } = useConnection();

  const [motorState, setMotorState] = useState<MotorState>({
    speed: 0,
    direction: 'stop',
    isRunning: false,
  });

  const handleSpeedChange = (speed: number) => {
    if (!isUIEnabled(isConnected)) return;
    setMotorState(prev => ({ ...prev, speed }));
    publish(MqttTopics.MOTOR.SPEED, String(speed));
  };

  const handleDirectionChange = (direction: 'forward' | 'reverse' | 'stop') => {
    if (!isUIEnabled(isConnected)) return;
    const isRunning = direction !== 'stop' && motorState.speed > 0;
    setMotorState(prev => ({ ...prev, direction, isRunning }));
    publish(MqttTopics.MOTOR.DIRECTION, direction);
    publish(MqttTopics.MOTOR.POWER, isRunning ? 'ON' : 'OFF');
  };

  const handleEmergencyStop = () => {
    if (!isUIEnabled(isConnected)) return;
    setMotorState({ speed: 0, direction: 'stop', isRunning: false });
    publish(MqttTopics.MOTOR.POWER, 'OFF');
    publish(MqttTopics.SYSTEM.EMERGENCY_STOP, 'TRIGGERED');
  };

  return (
    <SafeAreaView style={styles.container} edges={[]}>
      <StatusBar style="auto" />
      <ScrollView style={styles.scrollView} contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.title}>Launch Motor</Text>
          <Text style={styles.subtitle}>Control the main motor</Text>
        </View>

        <MotorControls
          speed={motorState.speed}
          direction={motorState.direction}
          isRunning={motorState.isRunning}
          onSpeedChange={handleSpeedChange}
          onDirectionChange={handleDirectionChange}
          onEmergencyStop={handleEmergencyStop}
          disabled={!isUIEnabled(isConnected)}
        />

        {/* Status Display */}
        <View style={styles.statusCard}>
          <Text style={styles.statusTitle}>Motor Status</Text>
          <Text style={styles.statusText}>
            Speed: {motorState.speed}%
          </Text>
          <Text style={styles.statusText}>
            Direction: {motorState.direction}
          </Text>
          <Text style={styles.statusText}>
            Status: {motorState.isRunning ? 'Running' : 'Stopped'}
          </Text>
          <Text style={styles.statusText}>
            Connection: {isConnected ? 'Connected' : 'Disconnected'}
          </Text>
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
  statusText: {
    fontSize: Theme.fonts.size.md,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.black,
    marginBottom: Theme.spacing.sm,
    textAlign: 'center',
  },
});