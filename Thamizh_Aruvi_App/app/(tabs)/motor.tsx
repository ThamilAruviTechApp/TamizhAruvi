import { MotorControls } from '@/src/components/MotorControls';
import { useConnection } from '@/src/context/ConnectionContext';
import { useDebounce } from '@/src/hooks/useDebounce';
import { publish } from '@/src/services/api';
import { FirebaseService } from '@/src/services/firebase';
import { isUIEnabled } from '@/src/utils/devConfig';
import { Theme } from '@/src/utils/theme';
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
  const { isConnected } = useConnection();

  const [motorState, setMotorState] = useState<MotorState>({
    speed: 0,
    direction: 'stop',
    isRunning: false,
  });

  const debouncedSpeed = useDebounce(motorState.speed, 250);

  // Load device state and subscribe to Firebase updates
  useEffect(() => {
    const unsubscribeFunctions: (() => void)[] = [];

    // Subscribe to motor state changes
    const speedUnsubscribe = FirebaseService.subscribeToDeviceState(
      'tamizhAruvi/motor/speed',
      (value) => {
        if (value !== null) {
          const parsedSpeed = parseInt(value);
          if (!isNaN(parsedSpeed)) {
            setMotorState(prev => ({ ...prev, speed: parsedSpeed }));
          }
        }
      }
    );
    unsubscribeFunctions.push(speedUnsubscribe);

    const directionUnsubscribe = FirebaseService.subscribeToDeviceState(
      'tamizhAruvi/motor/direction',
      (value) => {
        const direction = (value || 'stop') as 'forward' | 'reverse' | 'stop';
        setMotorState(prev => ({ ...prev, direction }));
      }
    );
    unsubscribeFunctions.push(directionUnsubscribe);

    const powerUnsubscribe = FirebaseService.subscribeToDeviceState(
      'tamizhAruvi/motor/power',
      (value) => {
        const isRunning = value === 'ON';
        setMotorState(prev => ({ ...prev, isRunning }));
      }
    );
    unsubscribeFunctions.push(powerUnsubscribe);

    return () => {
      unsubscribeFunctions.forEach(unsub => unsub());
    };
  }, []);

  // Send speed updates when debounced value changes
  useEffect(() => {
    const updateSpeed = async () => {
      if (!isUIEnabled(isConnected)) return;
      try {
        // Update Firebase state (syncs across devices)
        await FirebaseService.setDeviceState('tamizhAruvi/motor/speed', debouncedSpeed.toString());
        
        // Send MQTT command for hardware control
        await publish('tamizhAruvi/motor/speed', debouncedSpeed.toString());
      } catch (error) {
        console.error('Failed to update motor speed:', error);
      }
    };
    updateSpeed();
  }, [debouncedSpeed, isConnected]);

  const handleSpeedChange = async (speed: number) => {
    if (!isUIEnabled(isConnected)) return;
    setMotorState(prev => ({ ...prev, speed }));
    
    try {
      // Send MQTT command for immediate hardware control
      await publish('tamizhAruvi/motor/speed', speed.toString());
      
      // Update Firebase state (syncs across devices)
      await FirebaseService.setDeviceState('tamizhAruvi/motor/speed', speed.toString());
    } catch (error) {
      console.error('Failed to update motor speed:', error);
    }
  };

  const handleDirectionChange = async (direction: 'forward' | 'reverse' | 'stop') => {
    if (!isUIEnabled(isConnected)) return;
    setMotorState(prev => ({ 
      ...prev, 
      direction,
      isRunning: direction !== 'stop',
      speed: direction === 'stop' ? 0 : prev.speed
    }));

    try {
      // Send MQTT commands for immediate hardware control
      await Promise.all([
        publish('tamizhAruvi/motor/direction', direction),
        publish('tamizhAruvi/motor/command', direction.toUpperCase()),
        // If stopping, also set speed to 0
        ...(direction === 'stop' ? [publish('tamizhAruvi/motor/speed', '0')] : []),
      ]);

      // Update Firebase state (syncs across devices)
      await Promise.all([
        FirebaseService.setDeviceState('tamizhAruvi/motor/direction', direction),
        FirebaseService.setDeviceState('tamizhAruvi/motor/status', direction === 'stop' ? 'STOPPED' : 'RUNNING'),
        // If stopping, also update speed to 0
        ...(direction === 'stop' ? [FirebaseService.setDeviceState('tamizhAruvi/motor/speed', '0')] : []),
      ]);
    } catch (error) {
      console.error('Failed to update motor direction:', error);
    }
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
          disabled={!isUIEnabled(isConnected)}
        />

        {/* Status Display */}
        <View style={styles.statusCard}>
          <Text style={styles.statusTitle}>Motor Status</Text>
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