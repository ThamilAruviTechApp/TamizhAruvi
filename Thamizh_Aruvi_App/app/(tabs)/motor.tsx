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
  direction: 'open' | 'forward' | 'reverse' | 'stop';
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
        const direction = (value || 'stop') as 'open' | 'forward' | 'reverse' | 'stop';
        setMotorState(prev => ({
          ...prev,
          direction,
          isRunning: direction === 'open' || direction === 'forward',
        }));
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

  const handleDirectionChange = async (direction: 'open' | 'stop') => {
    if (!isUIEnabled(isConnected)) return;
    const isOpening = direction === 'open';
    setMotorState(prev => ({ 
      ...prev, 
      direction,
      isRunning: isOpening,
      speed: isOpening ? (prev.speed || 75) : 0,
    }));

    try {
      // Send MQTT commands for immediate hardware control
      await Promise.all([
        publish('tamizhAruvi/motor/direction', direction),
        publish('tamizhAruvi/motor/command', direction.toUpperCase()),
        // Also send legacy FORWARD / STOP command for maximum firmware compatibility
        ...(isOpening ? [publish('tamizhAruvi/motor/command', 'FORWARD')] : []),
        ...(direction === 'stop' ? [publish('tamizhAruvi/motor/speed', '0'), publish('tamizhAruvi/motor/command', 'STOP')] : []),
      ]);

      // Update Firebase state (syncs across devices)
      await Promise.all([
        FirebaseService.setDeviceState('tamizhAruvi/motor/direction', direction),
        FirebaseService.setDeviceState('tamizhAruvi/motor/status', isOpening ? 'RUNNING' : 'STOPPED'),
        FirebaseService.setDeviceState('tamizhAruvi/motor/power', isOpening ? 'ON' : 'OFF'),
        ...(direction === 'stop' ? [FirebaseService.setDeviceState('tamizhAruvi/motor/speed', '0')] : []),
      ]);
    } catch (error) {
      console.error('Failed to update motor direction:', error);
    }
  };


  return (
    <SafeAreaView style={styles.container} edges={[]}>
      <StatusBar style="dark" />
      <ScrollView
        showsVerticalScrollIndicator={false}
        style={styles.scrollView}
        contentContainerStyle={styles.content}
      >
        <View style={styles.header}>
          <Text style={styles.title}>Launch Motor Rig</Text>
          <Text style={styles.subtitle}>
            Curtain Reveal Rig & Hydraulic Lift Controller
          </Text>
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
          <Text style={styles.statusTitle}>Motor Telemetry</Text>
          <View style={styles.statusRow}>
            <Text style={styles.statusLabel}>Drive Motion</Text>
            <Text style={[styles.statusValBold, { textTransform: 'uppercase' }]}>
              {motorState.direction === 'open' || motorState.direction === 'forward' ? 'OPEN' : 'STOP'}
            </Text>
          </View>
          <View style={styles.statusRow}>
            <Text style={styles.statusLabel}>Rig State</Text>
            <Text
              style={[
                styles.statusValBold,
                { color: motorState.isRunning ? '#059669' : '#64748b' },
              ]}
            >
              {motorState.isRunning ? 'OPENING' : 'STOPPED'}
            </Text>
          </View>
          <View style={styles.statusRow}>
            <Text style={styles.statusLabel}>Network Mesh</Text>
            <Text
              style={[
                styles.statusValBold,
                { color: isConnected ? '#059669' : '#e11d48' },
              ]}
            >
              {isConnected ? 'ONLINE' : 'DISCONNECTED'}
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
    backgroundColor: '#f8fafc',
  },
  scrollView: {
    flex: 1,
  },
  content: {
    padding: 16,
    paddingBottom: Platform.OS === 'android' ? 90 : 70,
  },
  header: {
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0f172a',
    textAlign: 'center',
    marginBottom: 4,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 12,
    fontWeight: '500',
    color: '#64748b',
    textAlign: 'center',
  },
  statusCard: {
    backgroundColor: '#ffffff',
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginTop: 16,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  statusTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 10,
    letterSpacing: -0.2,
  },
  statusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  statusLabel: {
    fontSize: 12,
    fontWeight: '500',
    color: '#64748b',
  },
  statusValBold: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0f172a',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
});