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
  { id: '1', name: 'Breathing', description: 'Sine wave fade in/out', icon: '🌊' },
  { id: '2', name: 'Wave', description: 'Chase effect across regions', icon: '➰' },
  { id: '3', name: 'Pulse', description: 'Quick on/off pulses', icon: '⚡' },
  { id: '4', name: 'Fade In', description: 'Gradual fade in', icon: '🌅' },
  { id: '5', name: 'Fade Out', description: 'Gradual fade out', icon: '🌇' },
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
        const power = await FirebaseService.getDeviceState('ta25stage/command/enable');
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
      <StatusBar style="dark" />
      <ScrollView
        showsVerticalScrollIndicator={false}
        style={styles.scrollView}
        contentContainerStyle={styles.content}
      >
        <View style={styles.header}>
          <Text style={styles.title}>Backstage LEDs</Text>
          <Text style={styles.subtitle}>RGB Wash Array & Dynamic Stage Effects</Text>
        </View>

        {/* Main Controls */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Main Power & Master Levels</Text>
          <View style={styles.controlRow}>
            <Text style={styles.controlLabel}>Power State</Text>
            <Switch
              value={ledState.isOn}
              onValueChange={handlePowerToggle}
              trackColor={{ false: '#cbd5e1', true: '#0284c7' }}
              thumbColor={'#ffffff'}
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
          <View style={styles.sliderControlRow}>
            <BrightnessSlider
              label='Speed'
              brightness={ledState.speed}
              onBrightnessChange={handleSpeedChange}
              disabled={!isUIEnabled(isConnected) || !ledState.isOn}
            />
          </View>
        </View>

        {/* Pattern Selector */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Lighting Effect Pattern</Text>
          <PatternPicker
            patterns={LED_PATTERNS}
            selectedPattern={ledState.effect.toString()}
            onSelectPattern={handleEffectChange}
            disabled={!isUIEnabled(isConnected) || !ledState.isOn}
          />
        </View>

        {/* Sequence Selector */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Preset Sequences</Text>
          <SequenceButtons
            activeSequence={ledState.sequence}
            onSelectSequence={handleSequenceSelect}
            disabled={!isUIEnabled(isConnected) || !ledState.isOn}
          />
        </View>

        {/* Status Display */}
        <View style={styles.card}>
          <Text style={styles.statusTitle}>Backstage Telemetry</Text>
          <View style={styles.statusRow}>
            <Text style={styles.statusLabel}>Brightness</Text>
            <Text style={styles.statusValBold}>{ledState.brightness}%</Text>
          </View>
          <View style={styles.statusRow}>
            <Text style={styles.statusLabel}>Effect Speed</Text>
            <Text style={styles.statusValBold}>{ledState.speed}%</Text>
          </View>
          <View style={styles.statusRow}>
            <Text style={styles.statusLabel}>Active Sequence</Text>
            <Text style={styles.statusValBold}>Seq #{ledState.sequence}</Text>
          </View>
          <View style={styles.statusRow}>
            <Text style={styles.statusLabel}>Effect Mode</Text>
            <Text style={styles.statusValBold}>Pattern #{ledState.effect}</Text>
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
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    marginBottom: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 12,
    letterSpacing: -0.2,
  },
  controlRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  sliderControlRow: {
    alignItems: 'stretch',
    marginTop: 4,
  },
  controlLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#334155',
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