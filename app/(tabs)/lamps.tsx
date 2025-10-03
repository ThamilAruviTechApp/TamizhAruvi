import { LampButton } from '@/src/components/LampButton';
import { useConnection } from '@/src/context/ConnectionContext';
import { publish } from '@/src/services/api';
import { FirebaseService } from '@/src/services/firebase';
import { isUIEnabled } from '@/src/utils/devConfig';
import { Theme } from '@/src/utils/theme';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

interface LampState {
  id: number;
  isOn: boolean;
  isPending: boolean;
}

export default function OilLampsScreen() {
  const { isConnected } = useConnection();
  
  const [lamps, setLamps] = useState<LampState[]>([
    { id: 1, isOn: false, isPending: false },
    { id: 2, isOn: false, isPending: false },
    { id: 3, isOn: false, isPending: false },
    { id: 4, isOn: false, isPending: false },
    { id: 5, isOn: false, isPending: false },
  ]);

  // Load device state on mount and subscribe to Firebase updates
  useEffect(() => {
    const unsubscribeFunctions: (() => void)[] = [];

    // Subscribe to each lamp state
    for (let i = 1; i <= 5; i++) {
      const unsubscribe = FirebaseService.subscribeToDeviceState(
        `tamizhAruvi/lamps/lamp${i}`,
        (value) => {
          const isOn = value === 'ON';
          setLamps(prev => prev.map(lamp => 
            lamp.id === i ? { ...lamp, isOn, isPending: false } : lamp
          ));
        }
      );
      unsubscribeFunctions.push(unsubscribe);
    }

    return () => {
      unsubscribeFunctions.forEach(unsub => unsub());
    };
  }, []);

  const handleLampToggle = async (id: number) => {
    if (!isUIEnabled(isConnected)) return;

    const currentLamp = lamps.find(lamp => lamp.id === id);
    const newStatus = !currentLamp?.isOn;
    const statusText = newStatus ? 'ON' : 'OFF';
    
    // Optimistic update
    setLamps(prev => prev.map(lamp => 
      lamp.id === id ? { ...lamp, isOn: newStatus, isPending: true } : lamp
    ));

    try {
      // Update Firebase state (this will sync across all devices)
      await FirebaseService.setDeviceState(`tamizhAruvi/lamps/lamp${id}`, statusText);
      
      // Send MQTT command for hardware control
      await publish(`tamizhAruvi/lamps/lamp${id}`, statusText);
      
      setLamps(prev => prev.map(lamp => 
        lamp.id === id ? { ...lamp, isPending: false } : lamp
      ));
    } catch (error) {
      console.error(`Failed to toggle lamp ${id}:`, error);
      // Revert on error
      setLamps(prev => prev.map(lamp => 
        lamp.id === id ? { ...lamp, isOn: !newStatus, isPending: false } : lamp
      ));
    }
  };

  const handleAllLampsToggle = async (turnOn: boolean) => {
    if (!isUIEnabled(isConnected)) return;

    const statusText = turnOn ? 'ON' : 'OFF';

    // Optimistic update
    setLamps(prev => prev.map(lamp => ({ ...lamp, isOn: turnOn, isPending: true })));

    try {
      // Update Firebase state for all lamps (this will sync across all devices)
      const promises = [];
      for (let i = 1; i <= 5; i++) {
        promises.push(FirebaseService.setDeviceState(`tamizhAruvi/lamps/lamp${i}`, statusText));
        promises.push(publish(`tamizhAruvi/lamps/lamp${i}`, statusText));
      }
      
      await Promise.all(promises);
      setLamps(prev => prev.map(lamp => ({ ...lamp, isPending: false })));
    } catch (error) {
      console.error('Failed to toggle all lamps:', error);
      // Revert on error
      setLamps(prev => prev.map(lamp => ({ ...lamp, isOn: !turnOn, isPending: false })));
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={[]}>
      <StatusBar style="auto" />
      <ScrollView style={styles.scrollView} contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.title}>Oil Lamps</Text>
          <Text style={styles.subtitle}>Control traditional lighting</Text>
        </View>

        {/* Group Controls */}
        <View style={styles.groupControls}>
          <TouchableOpacity
            style={[styles.groupButton, styles.allOnButton]}
            onPress={() => handleAllLampsToggle(true)}
            disabled={!isUIEnabled(isConnected)}
          >
            <Text style={styles.groupButtonText}>All ON</Text>
          </TouchableOpacity>
          
          <TouchableOpacity
            style={[styles.groupButton, styles.allOffButton]}
            onPress={() => handleAllLampsToggle(false)}
            disabled={!isUIEnabled(isConnected)}
          >
            <Text style={styles.groupButtonText}>All OFF</Text>
          </TouchableOpacity>
        </View>

        {/* Individual Lamp Controls in Semicircle Layout */}
        <View style={styles.lampsContainer}>
          <View style={styles.topRow}>
            <LampButton
              id={1}
              isOn={lamps[0].isOn}
              onToggle={() => handleLampToggle(1)}
              isPending={lamps[0].isPending}
              size={90}
              style={styles.lampPosition}
            />
            <LampButton
              id={2}
              isOn={lamps[1].isOn}
              onToggle={() => handleLampToggle(2)}
              isPending={lamps[1].isPending}
              size={90}
              style={styles.lampPosition}
            />
          </View>
          
          <View style={styles.middleRow}>
            <LampButton
              id={3}
              isOn={lamps[2].isOn}
              onToggle={() => handleLampToggle(3)}
              isPending={lamps[2].isPending}
              size={90}
              style={styles.lampPosition}
            />
            <LampButton
              id={5}
              isOn={lamps[4].isOn}
              onToggle={() => handleLampToggle(5)}
              isPending={lamps[4].isPending}
              size={90}
              style={styles.lampPosition}
            />
          </View>
          
          <View style={styles.bottomRow}>
            <LampButton
              id={4}
              isOn={lamps[3].isOn}
              onToggle={() => handleLampToggle(4)}
              isPending={lamps[3].isPending}
              size={90}
              style={styles.lampPosition}
            />
          </View>
        </View>

        {/* Status Display */}
        <View style={styles.statusCard}>
          <Text style={styles.statusTitle}>Lamp Status</Text>
          <Text style={styles.statusText}>
            Active: {lamps.filter(lamp => lamp.isOn).length} of 5 lamps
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
    marginBottom: Theme.spacing.xl,
  },
  title: {
    fontSize: Theme.fonts.size['3xl'],
    fontWeight: Theme.fonts.weight.bold,
    fontFamily: Theme.fonts.family.bold,
    color: Theme.colors.primary,
    textAlign: 'center',
    marginBottom: Theme.spacing.xs,
  },
  subtitle: {
    fontSize: Theme.fonts.size.lg,
    fontFamily: Theme.fonts.family.medium,
    color: Theme.colors.textSecondary,
    textAlign: 'center',
  },
  groupControls: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: Theme.spacing.xl,
    gap: Theme.spacing.md,
  },
  groupButton: {
    flex: 1,
    padding: Theme.spacing.md,
    borderRadius: Theme.borderRadius.lg,
    alignItems: 'center',
    shadowColor: Theme.colors.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  allOnButton: {
    backgroundColor: Theme.colors.deviceOn,
  },
  allOffButton: {
    backgroundColor: Theme.colors.deviceOff,
  },
  groupButtonText: {
    fontSize: Theme.fonts.size.md,
    fontWeight: Theme.fonts.weight.bold,
    fontFamily: Theme.fonts.family.bold,
    color: Theme.colors.textInverse,
  },
  lampsContainer: {
    alignItems: 'center',
    marginBottom: Theme.spacing.xl,
    paddingVertical: Theme.spacing.lg,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: 200,
    marginBottom: Theme.spacing.lg,
  },
  middleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: 240,
    marginBottom: Theme.spacing.lg,
  },
  bottomRow: {
    alignItems: 'center',
  },
  lampPosition: {
    margin: Theme.spacing.sm,
  },
  statusCard: {
    backgroundColor: Theme.colors.surface,
    padding: Theme.spacing.md,
    borderRadius: Theme.borderRadius.lg,
    shadowColor: Theme.colors.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  statusTitle: {
    fontSize: Theme.fonts.size.lg,
    fontWeight: Theme.fonts.weight.semibold,
    fontFamily: Theme.fonts.family.semibold,
    color: Theme.colors.text,
    marginBottom: Theme.spacing.xs,
  },
  statusText: {
    fontSize: Theme.fonts.size.md,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.textSecondary,
    marginBottom: Theme.spacing.xs,
  },
});