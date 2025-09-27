import { BrightnessSlider } from '@/src/components/BrightnessSlider';
import { Pattern, PatternPicker } from '@/src/components/PatternPicker';
import { useConnection } from '@/src/context/ConnectionContext';
import { useDebounce } from '@/src/hooks/useDebounce';
import { controlDevice, getDeviceState } from '@/src/services/api';
import { isUIEnabled } from '@/src/utils/devConfig';
import { Theme } from '@/src/utils/theme';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

interface BackstageLEDState {
  isOn: boolean;
  brightness: number;
  pattern: string;
}

const LED_PATTERNS: Pattern[] = [
  { id: 'solid', name: 'Pattern 1', description: 'Solid color', icon: '🌙' },
  { id: 'pulse', name: 'Pattern 2', description: 'Gentle pulsing', icon: '🌙' },
  { id: 'rainbow', name: 'Pattern 3', description: 'Color cycling', icon: '🌙' },
  { id: 'strobe', name: 'Pattern 4', description: 'Fast flashing', icon: '🌙' },
  { id: 'fade', name: 'Pattern 5', description: 'Smooth fading', icon: '🌙' },
  { id: 'chase', name: 'Pattern 6', description: 'Sequential lighting', icon: '🌙' },
];

export default function BackstageScreen() {
  const { isConnected } = useConnection();
  
  const [ledState, setLedState] = useState<BackstageLEDState>({
    isOn: false,
    brightness: 50,
    pattern: 'solid',
  });

  const debouncedBrightness = useDebounce(ledState.brightness, 250);

  // Load device state on mount and when connected
  useEffect(() => {
    const loadDeviceState = async () => {
      if (!isConnected) return;
      try {
        const state = await getDeviceState();
        if (state.backstage) {
          setLedState({
            isOn: state.backstage.power === 'ON',
            brightness: state.backstage.brightness || 50,
            pattern: state.backstage.pattern || 'solid',
          });
        }
      } catch (error) {
        console.error('Failed to load backstage state:', error);
      }
    };
    loadDeviceState();
  }, [isConnected]);

  // Send brightness updates when debounced value changes
  useEffect(() => {
    const updateBrightness = async () => {
      if (!isUIEnabled(isConnected) || !ledState.isOn) return;
      try {
        await controlDevice('backstage', 'brightness', debouncedBrightness);
      } catch (error) {
        console.error('Failed to update backstage brightness:', error);
      }
    };
    updateBrightness();
  }, [debouncedBrightness, ledState.isOn, isConnected]);

  const handlePowerToggle = async (value: boolean) => {
    if (!isUIEnabled(isConnected)) return;
    setLedState(prev => ({ ...prev, isOn: value }));
    try {
      await controlDevice('backstage', 'power', value ? 'ON' : 'OFF');
    } catch (error) {
      console.error('Failed to toggle backstage power:', error);
      // Revert on error
      setLedState(prev => ({ ...prev, isOn: !value }));
    }
  };

  const handleBrightnessChange = (brightness: number) => {
    if (!isUIEnabled(isConnected)) return;
    setLedState(prev => ({ ...prev, brightness }));
  };

  const handlePatternChange = async (pattern: string) => {
    if (!isUIEnabled(isConnected)) return;
    setLedState(prev => ({ ...prev, pattern }));
    try {
      await controlDevice('backstage', 'pattern', pattern);
    } catch (error) {
      console.error('Failed to update backstage pattern:', error);
      // Revert on error
      setLedState(prev => ({ ...prev, pattern: prev.pattern }));
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={[]}>
      <StatusBar style="auto" />
      <ScrollView style={styles.scrollView} contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.title}>Backstage LEDs</Text>
          <Text style={styles.subtitle}>Control the backstage LED strips</Text>
        </View>

        {/* Main Controls */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Main Controls</Text>
          <View style={styles.controlRow}>
            <Text style={styles.controlLabel}>Power</Text>
            <Switch
              value={ledState.isOn}
              onValueChange={handlePowerToggle}
              trackColor={{ false: Theme.colors.gray, true: Theme.colors.primary }}
              thumbColor={Theme.colors.white}
              disabled={!isUIEnabled(isConnected)}
            />
          </View>
          <View style={styles.sliderControlRow}>
            <BrightnessSlider
              brightness={ledState.brightness}
              onBrightnessChange={handleBrightnessChange}
              disabled={!isUIEnabled(isConnected) || !ledState.isOn}
            />
          </View>
        </View>

        {/* Pattern Selector */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>LED Pattern</Text>
          <PatternPicker
            patterns={LED_PATTERNS}
            selectedPattern={ledState.pattern}
            onSelectPattern={handlePatternChange}
            disabled={!isUIEnabled(isConnected) || !ledState.isOn}
          />
        </View>

        {/* Status Display */}
        <View style={styles.card}>
          <Text style={styles.statusTitle}>Backstage LED Status</Text>
          <Text style={styles.statusText}>
            Power: {ledState.isOn ? 'On' : 'Off'}
          </Text>
          <Text style={styles.statusText}>
            Brightness: {ledState.brightness}%
          </Text>
          <Text style={styles.statusText}>
            Pattern: {LED_PATTERNS.find(p => p.id === ledState.pattern)?.name || 'N/A'}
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
    marginBottom: Theme.spacing.xl,
  },
  card: {
    backgroundColor: Theme.colors.white,
    borderRadius: Theme.borderRadius.lg,
    marginBottom: Theme.spacing.lg,
    padding: Theme.spacing.md,
    ...Theme.shadows.md,
  },
  cardTitle: {
    fontSize: Theme.fonts.size.lg,
    fontWeight: Theme.fonts.weight.semibold,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.black,
    marginBottom: Theme.spacing.md,
  },
  controlRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Theme.spacing.sm,
  },
  sliderControlRow: {
    alignItems: 'stretch',
    marginBottom: Theme.spacing.sm,
  },
  controlLabel: {
    fontSize: Theme.fonts.size.md,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.textSecondary,
  },
  statusTitle: {
    fontSize: Theme.fonts.size.lg,
    fontWeight: Theme.fonts.weight.semibold,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.black,
    marginBottom: Theme.spacing.md,
  },
  statusText: {
    fontSize: Theme.fonts.size.md,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.black,
    marginBottom: Theme.spacing.xs,
  },
});