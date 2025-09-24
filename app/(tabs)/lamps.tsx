import { LampButton } from '@/src/components/LampButton';
import { useDebouncedPublish } from '@/src/hooks/useDebouncedPublish';
import { useMqtt } from '@/src/hooks/useMqtt';
import { isUIEnabled, shouldUseMqtt } from '@/src/utils/devConfig';
import { Theme } from '@/src/utils/theme';
import { MqttTopics } from '@/src/utils/topics';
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
  const { isConnected, lastMessage } = useMqtt();
  const { debouncedPublish } = useDebouncedPublish({ delay: 200 });
  
  const [lamps, setLamps] = useState<LampState[]>([
    { id: 1, isOn: false, isPending: false },
    { id: 2, isOn: false, isPending: false },
    { id: 3, isOn: false, isPending: false },
    { id: 4, isOn: false, isPending: false },
    { id: 5, isOn: false, isPending: false },
  ]);

  // Listen for lamp state updates
  useEffect(() => {
    if (lastMessage) {
      try {
        const data = JSON.parse(lastMessage.payload);
        
        // Handle individual lamp updates
        if (lastMessage.topic.includes('/lamps/') && data.id) {
          const lampId = parseInt(data.id);
          setLamps(prev => prev.map(lamp => 
            lamp.id === lampId 
              ? { ...lamp, isOn: data.state === 'on', isPending: false }
              : lamp
          ));
        }
        
        // Handle all lamps update
        if (lastMessage.topic.includes('/lamps/all')) {
          const newState = data.state === 'on';
          setLamps(prev => prev.map(lamp => ({ ...lamp, isOn: newState, isPending: false })));
        }
      } catch (error) {
        console.error('Error parsing lamp message:', error);
      }
    }
  }, [lastMessage]);

  const handleLampToggle = async (id: number) => {
    if (!isUIEnabled(isConnected)) return;

    // Set pending state
    setLamps(prev => prev.map(lamp => 
      lamp.id === id ? { ...lamp, isPending: true } : lamp
    ));

    const currentLamp = lamps.find(lamp => lamp.id === id);
    const newState = !currentLamp?.isOn;

    if (shouldUseMqtt(isConnected)) {
      try {
        await debouncedPublish(
          MqttTopics.LAMPS.SET(id),
          JSON.stringify({
            id: id,
            state: newState ? 'on' : 'off',
            timestamp: Date.now()
          })
        );
      } catch (error) {
        console.error(`Failed to toggle lamp ${id}:`, error);
        // Revert pending state on error
        setLamps(prev => prev.map(lamp => 
          lamp.id === id ? { ...lamp, isPending: false } : lamp
        ));
      }
    } else {
      // Immediate update for development
      setLamps(prev => prev.map(lamp => 
        lamp.id === id ? { ...lamp, isOn: newState, isPending: false } : lamp
      ));
    }
  };

  const handleAllLampsToggle = async (turnOn: boolean) => {
    if (!isUIEnabled(isConnected)) return;

    // Set all lamps to pending
    setLamps(prev => prev.map(lamp => ({ ...lamp, isPending: true })));

    if (shouldUseMqtt(isConnected)) {
      try {
        await debouncedPublish(
          MqttTopics.LAMPS.ALL_SET,
          JSON.stringify({
            state: turnOn ? 'on' : 'off',
            timestamp: Date.now()
          })
        );
      } catch (error) {
        console.error('Failed to toggle all lamps:', error);
        // Revert pending state on error
        setLamps(prev => prev.map(lamp => ({ ...lamp, isPending: false })));
      }
    } else {
      // Immediate update for development
      setLamps(prev => prev.map(lamp => ({ ...lamp, isOn: turnOn, isPending: false })));
    }

    // Clear pending state after a delay
    setTimeout(() => {
      setLamps(prev => prev.map(lamp => ({ ...lamp, isPending: false })));
    }, 1000);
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
              onToggle={handleLampToggle}
              isPending={lamps[0].isPending}
              size={90}
              style={styles.lampPosition}
            />
            <LampButton
              id={2}
              isOn={lamps[1].isOn}
              onToggle={handleLampToggle}
              isPending={lamps[1].isPending}
              size={90}
              style={styles.lampPosition}
            />
          </View>
          
          <View style={styles.middleRow}>
            <LampButton
              id={3}
              isOn={lamps[2].isOn}
              onToggle={handleLampToggle}
              isPending={lamps[2].isPending}
              size={90}
              style={styles.lampPosition}
            />
            <LampButton
              id={5}
              isOn={lamps[4].isOn}
              onToggle={handleLampToggle}
              isPending={lamps[4].isPending}
              size={90}
              style={styles.lampPosition}
            />
          </View>
          
          <View style={styles.bottomRow}>
            <LampButton
              id={4}
              isOn={lamps[3].isOn}
              onToggle={handleLampToggle}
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