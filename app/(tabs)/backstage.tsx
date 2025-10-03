import { BrightnessSlider } from '@/src/components/BrightnessSlider';
import { Pattern, PatternPicker } from '@/src/components/PatternPicker';
import { useConnection } from '@/src/context/ConnectionContext';
import { useDebounce } from '@/src/hooks/useDebounce';
import { FirebaseService } from '@/src/services/firebase';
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

  // Subscribe to Firebase real-time updates for multi-user sync
  useEffect(() => {
    const unsubscribePower = FirebaseService.backstage.subscribePower((value) => {
      if (value !== null) {
        setLedState(prev => ({ ...prev, isOn: value === 'ON' }));
      }
    });

    const unsubscribeBrightness = FirebaseService.backstage.subscribeBrightness((value) => {
      if (value !== null) {
        const parsedValue = parseInt(value);
        // Update if we have any valid brightness value
        if (!isNaN(parsedValue)) {
          const boundedValue = Math.max(0, Math.min(100, parsedValue));
          setLedState(prev => ({ ...prev, brightness: boundedValue }));
        }
      }
    });

    const unsubscribePattern = FirebaseService.subscribeToDeviceState('tamizhAruvi/backstage/pattern', (value) => {
      if (value !== null) {
        setLedState(prev => ({ ...prev, pattern: value }));
      }
    });

    // Load initial state
    const loadInitialState = async () => {
      try {
        const power = await FirebaseService.getDeviceState('kirus-108light/strip1');
        const brightness = await FirebaseService.getDeviceState('kirus-108light/brightness1');
        const pattern = await FirebaseService.getDeviceState('tamizhAruvi/backstage/pattern');
        
        setLedState({
          isOn: power === 'ON',
          brightness: brightness ? parseInt(brightness) : 50,
          pattern: pattern || 'solid',
        });
      } catch (error) {
        console.error('Failed to load initial backstage state:', error);
      }
    };
    
    loadInitialState();

    return () => {
      unsubscribePower();
      unsubscribeBrightness();
      unsubscribePattern();
    };
  }, []);

  // Send brightness updates when debounced value changes
  useEffect(() => {
    if (!isUIEnabled(isConnected) || !ledState.isOn) return;
    FirebaseService.backstage.setBrightness(debouncedBrightness);
  }, [debouncedBrightness, ledState.isOn, isConnected]);

  const handlePowerToggle = (value: boolean) => {
    if (!isUIEnabled(isConnected)) return;
    FirebaseService.backstage.setPower(value ? 'ON' : 'OFF');
  };

  const handleBrightnessChange = (brightness: number) => {
    if (!isUIEnabled(isConnected)) return;
    setLedState(prev => ({ ...prev, brightness }));
  };

  const handlePatternChange = (pattern: string) => {
    if (!isUIEnabled(isConnected)) return;
    FirebaseService.backstage.setPattern(pattern);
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