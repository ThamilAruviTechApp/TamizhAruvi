import { BrightnessSlider } from '@/src/components/BrightnessSlider';
import { PatternPicker } from '@/src/components/PatternPicker';
import { SequenceButtons } from '@/src/components/SequenceButtons';
import { useConnection } from '@/src/context/ConnectionContext';
import { useDebounce } from '@/src/hooks/useDebounce';
import { FirebaseService } from '@/src/services/firebase';
import { isUIEnabled } from '@/src/utils/devConfig';
import { Theme } from '@/src/utils/theme';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

interface Pattern {
  id: string;
  name: string;
  description: string;
  icon: string;
}

interface BackstageLEDState {
  isOn: boolean;
  brightness: number;
  pattern: string;
  speed: number;
  sequence: number;
  effect: number;
}

const LED_PATTERNS: Pattern[] = [
  { id: '0', name: 'Solid', description: 'Solid brightness', icon: '💡' },
  { id: '1', name: 'Breathing', description: 'Sine wave fade in/out', icon: '�' },
  { id: '2', name: 'Wave', description: 'Chase effect across regions', icon: '➰' },
  { id: '3', name: 'Pulse', description: 'Quick on/off pulses', icon: '⚡' },
  { id: '4', name: 'Fade In', description: 'Gradual fade in', icon: '�' },
  { id: '5', name: 'Fade Out', description: 'Gradual fade out', icon: '�' },
];

export default function BackstageScreen() {
  const { isConnected } = useConnection();
  
  const [ledState, setLedState] = useState<BackstageLEDState>({
    isOn: false,
    brightness: 50,
    pattern: 'solid',
    speed: 50,
    sequence: 0,
    effect: 0,
  });

  const debouncedState = useDebounce(ledState, 250);

  // Send command to backstage LED when state changes
  useEffect(() => {
    if (!isUIEnabled(isConnected) || !debouncedState.isOn) return;

    FirebaseService.backstage.setStage(
      debouncedState.sequence,
      debouncedState.effect,
      debouncedState.brightness,
      debouncedState.speed
    );
  }, [debouncedState, isConnected]);

  // Subscribe to state updates
  useEffect(() => {
    const unsubscribePower = FirebaseService.backstage.subscribePower((value) => {
      if (value !== null) {
        setLedState(prev => ({ ...prev, isOn: value === 'ON' }));
      }
    });

    const unsubscribeBrightness = FirebaseService.backstage.subscribeBrightness((value) => {
      if (value !== null) {
        const parsedValue = parseInt(value);
        if (!isNaN(parsedValue)) {
          const boundedValue = Math.max(0, Math.min(100, parsedValue));
          setLedState(prev => ({ ...prev, brightness: boundedValue }));
        }
      }
    });

    // Cleanup
    return () => {
      unsubscribePower();
      unsubscribeBrightness();
    };
  }, []);

  // Load initial state
  useEffect(() => {
    // Subscribe to unified stage state
    const unsubscribeStage = FirebaseService.backstage.subscribeStage((state) => {
      if (state !== null) {
        setLedState(prev => ({
          ...prev,
          sequence: state.sequence,
          effect: state.effect,
          brightness: state.brightness,
          speed: state.speed,
        }));
      }
    });

    // Subscribe to power state
    const unsubscribePower = FirebaseService.backstage.subscribePower((value) => {
      if (value !== null) {
        setLedState(prev => ({ ...prev, isOn: value === 'ON' }));
      }
    });

    // Load initial state
    const loadInitialState = async () => {
      try {
        const power = await FirebaseService.getDeviceState('kirus-108light/strip1');
        setLedState(prev => ({
          ...prev,
          isOn: power === 'ON',
        }));
      } catch (error) {
        console.error('Failed to load initial backstage state:', error);
      }
    };
    
    loadInitialState();

    return () => {
      unsubscribeStage();
      unsubscribePower();
    };
  }, []);

  // Event handlers for UI interactions
  const handlePowerToggle = (value: boolean) => {
    if (!isUIEnabled(isConnected)) return;
    setLedState(prev => ({ ...prev, isOn: value }));
    
    // Update legacy power state
    FirebaseService.backstage.setPower(value ? 'ON' : 'OFF');
  };

  const handleBrightnessChange = (brightness: number) => {
    if (!isUIEnabled(isConnected)) return;
    setLedState(prev => ({ ...prev, brightness }));
    if (ledState.isOn) {
      FirebaseService.backstage.setStage(
        ledState.sequence,
        ledState.effect,
        brightness,
        ledState.speed
      );
    }
  };

  const handleEffectChange = (pattern: string) => {
    if (!isUIEnabled(isConnected)) return;
    const effect = parseInt(pattern) || 0;
    setLedState(prev => ({ ...prev, effect }));
    if (ledState.isOn) {
      FirebaseService.backstage.setStage(
        ledState.sequence,
        effect,
        ledState.brightness,
        ledState.speed
      );
    }
  };

  const handleSpeedChange = (speed: number) => {
    if (!isUIEnabled(isConnected)) return;
    setLedState(prev => ({ ...prev, speed }));
    if (ledState.isOn) {
      FirebaseService.backstage.setStage(
        ledState.sequence,
        ledState.effect,
        ledState.brightness,
        speed
      );
    }
  };

  const handleSequenceSelect = (sequence: number) => {
    if (!isUIEnabled(isConnected)) return;
    setLedState(prev => ({ ...prev, sequence }));
    if (ledState.isOn) {
      FirebaseService.backstage.setStage(
        sequence,
        ledState.effect,
        ledState.brightness,
        ledState.speed
      );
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
            <Text style={styles.controlLabel}>Brightness</Text>
            <BrightnessSlider
              brightness={ledState.brightness}
              onBrightnessChange={handleBrightnessChange}
              disabled={!isUIEnabled(isConnected) || !ledState.isOn}
            />
          </View>
          <View style={styles.sliderControlRow}>
            <Text style={styles.controlLabel}>Speed</Text>
            <BrightnessSlider
              brightness={ledState.speed}
              onBrightnessChange={handleSpeedChange}
              disabled={!isUIEnabled(isConnected) || !ledState.isOn}
            />
          </View>
        </View>

        {/* Pattern Selector */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>LED Pattern</Text>
          <PatternPicker
            patterns={LED_PATTERNS}
            selectedPattern={ledState.effect.toString()}
            onSelectPattern={handleEffectChange}
            disabled={!isUIEnabled(isConnected) || !ledState.isOn}
          />
        </View>

        {/* Sequence Selector */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Sequences</Text>
          <SequenceButtons
            activeSequence={ledState.sequence}
            onSelectSequence={handleSequenceSelect}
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
            Speed: {ledState.speed}%
          </Text>
          <Text style={styles.statusText}>
            Sequence: {ledState.sequence}
          </Text>
          <Text style={styles.statusText}>
            Effect: {ledState.effect}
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