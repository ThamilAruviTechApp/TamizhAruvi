import { LampButton } from '@/src/components/LampButton';
import { useConnection } from '@/src/context/ConnectionContext';
import { publish } from '@/src/services/api';
import { FirebaseService } from '@/src/services/firebase';
import { isUIEnabled } from '@/src/utils/devConfig';
import { Theme } from '@/src/utils/theme';
import { MqttTopics } from '@/src/utils/topics';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

interface LampState {
  id: number;
  isOn: boolean;
  isPending: boolean;
}

export default function OilLampsScreen() {
  const { isConnected } = useConnection();

  const [lamps, setLamps] = useState<LampState[]>(
    Array.from({ length: 9 }, (_, i) => ({
      id: i + 1,
      isOn: false,
      isPending: false,
    }))
  );

  const isFirstLoad = useRef(true);

  // Subscribe to Firebase state changes
  useEffect(() => {
    const unsubscribeFunctions: (() => void)[] = [];

    for (let i = 1; i <= 9; i++) {
      const unsubscribe = FirebaseService.subscribeToDeviceState(
        `tamizhAruvi/lamps/lamp${i}`,
        (value) => {
          if (isFirstLoad.current) return;
          const isOn = value === 'ON';
          setLamps((prev) =>
            prev.map((lamp) =>
              lamp.id === i ? { ...lamp, isOn, isPending: false } : lamp
            )
          );
        }
      );
      unsubscribeFunctions.push(unsubscribe);
    }

    isFirstLoad.current = false;

    return () => unsubscribeFunctions.forEach((unsub) => unsub());
  }, []);

  // Toggle a single lamp
  const handleLampToggle = async (id: number) => {
    if (!isUIEnabled(isConnected)) return;

    const currentLamp = lamps.find((lamp) => lamp.id === id);
    const newStatus = !currentLamp?.isOn;
    const statusText = newStatus ? 'ON' : 'OFF';

    // Optimistic UI update
    setLamps((prev) =>
      prev.map((lamp) =>
        lamp.id === id ? { ...lamp, isOn: newStatus, isPending: true } : lamp
      )
    );

    try {
      // Update Firebase
      await FirebaseService.setDeviceState(`tamizhAruvi/lamps/lamp${id}`, statusText);
      // Update MQTT
      await publish(MqttTopics.LAMPS.POWER(id), statusText);

      // Remove pending
      setLamps((prev) =>
        prev.map((lamp) =>
          lamp.id === id ? { ...lamp, isPending: false } : lamp
        )
      );
    } catch (error) {
      console.error(`Failed to toggle lamp ${id}:`, error);
      // Revert UI
      setLamps((prev) =>
        prev.map((lamp) =>
          lamp.id === id ? { ...lamp, isOn: !newStatus, isPending: false } : lamp
        )
      );
    }
  };

  // Toggle all lamps
  const handleAllLampsToggle = async (turnOn: boolean) => {
    if (!isUIEnabled(isConnected)) return;

    const statusText = turnOn ? 'ON' : 'OFF';
    setLamps((prev) => prev.map((lamp) => ({ ...lamp, isOn: turnOn, isPending: true })));

    try {
      const promises = [];
      for (let i = 1; i <= 9; i++) {
        promises.push(FirebaseService.setDeviceState(`tamizhAruvi/lamps/lamp${i}`, statusText));
        promises.push(publish(MqttTopics.LAMPS.POWER(i), statusText));
      }
      await Promise.all(promises);

      setLamps((prev) => prev.map((lamp) => ({ ...lamp, isPending: false })));
    } catch (error) {
      console.error('Failed to toggle all lamps:', error);
      setLamps((prev) => prev.map((lamp) => ({ ...lamp, isOn: !turnOn, isPending: false })));
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="auto" />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.title}>Oil Lamps</Text>
          <Text style={styles.subtitle}>Control traditional lighting</Text>
        </View>

        {/* Group Buttons */}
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

        {/* Tree Layout */}
        <View style={styles.treeContainer}>
          {/* Row 1: Single centered */}
          <View style={styles.centeredRow}>
            <LampButton
              id={lamps[0].id}
              isOn={lamps[0].isOn}
              onToggle={() => handleLampToggle(lamps[0].id)}
              isPending={lamps[0].isPending}
              size={85}
            />
          </View>
          <View style={styles.verticalBranch} />

          {/* Row 2: Horizontal pair */}
          <View style={styles.rowContainer}>
            <LampButton
              id={lamps[1].id}
              isOn={lamps[1].isOn}
              onToggle={() => handleLampToggle(lamps[1].id)}
              isPending={lamps[1].isPending}
              size={85}
            />
            <View style={styles.horizontalBranch} />
            <LampButton
              id={lamps[2].id}
              isOn={lamps[2].isOn}
              onToggle={() => handleLampToggle(lamps[2].id)}
              isPending={lamps[2].isPending}
              size={85}
            />
          </View>
          <View style={styles.verticalBranch} />

          {/* Row 3: Single centered */}
          <View style={styles.centeredRow}>
            <LampButton
              id={lamps[3].id}
              isOn={lamps[3].isOn}
              onToggle={() => handleLampToggle(lamps[3].id)}
              isPending={lamps[3].isPending}
              size={85}
            />
          </View>
          <View style={styles.verticalBranch} />

          {/* Row 4: Horizontal pair */}
          <View style={styles.rowContainer}>
            <LampButton
              id={lamps[4].id}
              isOn={lamps[4].isOn}
              onToggle={() => handleLampToggle(lamps[4].id)}
              isPending={lamps[4].isPending}
              size={85}
            />
            <View style={styles.horizontalBranch} />
            <LampButton
              id={lamps[5].id}
              isOn={lamps[5].isOn}
              onToggle={() => handleLampToggle(lamps[5].id)}
              isPending={lamps[5].isPending}
              size={85}
            />
          </View>
          <View style={styles.verticalBranch} />

          {/* Row 5: Single centered */}
          <View style={styles.centeredRow}>
            <LampButton
              id={lamps[6].id}
              isOn={lamps[6].isOn}
              onToggle={() => handleLampToggle(lamps[6].id)}
              isPending={lamps[6].isPending}
              size={85}
            />
          </View>
          <View style={styles.verticalBranch} />

          {/* Row 6: Horizontal pair */}
          <View style={styles.rowContainer}>
            <LampButton
              id={lamps[7].id}
              isOn={lamps[7].isOn}
              onToggle={() => handleLampToggle(lamps[7].id)}
              isPending={lamps[7].isPending}
              size={85}
            />
            <View style={styles.horizontalBranch} />
            <LampButton
              id={lamps[8].id}
              isOn={lamps[8].isOn}
              onToggle={() => handleLampToggle(lamps[8].id)}
              isPending={lamps[8].isPending}
              size={85}
            />
          </View>
        </View>

        {/* Status Card */}
        <View style={styles.statusCard}>
          <Text style={styles.statusTitle}>Lamp Status</Text>
          <Text style={styles.statusText}>
            Active: {lamps.filter((lamp) => lamp.isOn).length} of 9 lamps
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
  container: { flex: 1, backgroundColor: Theme.colors.background },
  content: {
    alignItems: 'center',
    padding: Theme.spacing.md,
    paddingBottom: Platform.OS === 'android' ? Theme.spacing['4xl'] : Theme.spacing['2xl'],
  },
  header: { alignItems: 'center', marginBottom: Theme.spacing.xl },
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
    width: '100%',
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
  allOnButton: { backgroundColor: Theme.colors.deviceOn },
  allOffButton: { backgroundColor: Theme.colors.deviceOff },
  groupButtonText: {
    fontSize: Theme.fonts.size.md,
    fontWeight: Theme.fonts.weight.bold,
    fontFamily: Theme.fonts.family.bold,
    color: Theme.colors.textInverse,
  },
  treeContainer: {
    width: '100%',
    alignItems: 'center',
    position: 'relative',
    marginBottom: Theme.spacing.xl,
  },
  centeredRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 5,
  },
  rowContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 5,
  },
  horizontalBranch: {
    width: 40,
    height: 4,
    backgroundColor: Theme.colors.textSecondary,
    marginHorizontal: 5,
  },
  verticalBranch: {
    width: 4,
    height: 40,
    backgroundColor: Theme.colors.textSecondary,
    marginVertical: 5,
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
    width: '100%',
    marginTop: 20,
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
