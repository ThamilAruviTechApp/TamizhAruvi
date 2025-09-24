import { BrightnessSlider } from '@/src/components/BrightnessSlider';
import { Pattern, PatternPicker } from '@/src/components/PatternPicker';
import { useDebouncedPublish } from '@/src/hooks/useDebouncedPublish';
import { useMqtt } from '@/src/hooks/useMqtt';
import { isUIEnabled, shouldUseMqtt } from '@/src/utils/devConfig';
import { Theme } from '@/src/utils/theme';
import { MqttTopics } from '@/src/utils/topics';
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
  const { isConnected, lastMessage } = useMqtt();
  const { debouncedPublish } = useDebouncedPublish({ delay: 300 });
  
  const [ledState, setLedState] = useState<BackstageLEDState>({
    isOn: false,
    brightness: 50,
    pattern: 'solid',
  });

  // Listen for LED state updates
  useEffect(() => {
    if (lastMessage) {
      try {
        if (lastMessage.topic === MqttTopics.BACKSTAGE_LEDS.POWER_STATE) {
          const state = JSON.parse(lastMessage.payload);
          setLedState(prev => ({ ...prev, isOn: state.isOn }));
        } else if (lastMessage.topic === MqttTopics.BACKSTAGE_LEDS.BRIGHTNESS_STATE) {
          const state = JSON.parse(lastMessage.payload);
          setLedState(prev => ({ ...prev, brightness: state.brightness }));
        } else if (lastMessage.topic === MqttTopics.BACKSTAGE_LEDS.PATTERN_STATE) {
          const state = JSON.parse(lastMessage.payload);
          setLedState(prev => ({ ...prev, pattern: state.pattern }));
        }
      } catch (error) {
        console.error('Failed to parse LED state:', error);
      }
    }
  }, [lastMessage]);

  const handlePowerToggle = async (value: boolean) => {
    // Always allow UI updates for immediate feedback
    setLedState(prev => ({ ...prev, isOn: value }));

    // Only send MQTT commands if we should use MQTT
    if (shouldUseMqtt(isConnected)) {
      try {
        await debouncedPublish(
          MqttTopics.BACKSTAGE_LEDS.POWER_SET,
          { isOn: value, timestamp: new Date().toISOString() }
        );
      } catch (error) {
        console.error('Failed to toggle LED power:', error);
      }
    }
  };

  const handleBrightnessChange = async (brightness: number) => {
    // Always allow UI updates for immediate feedback
    setLedState(prev => ({ ...prev, brightness }));

    // Only send MQTT commands if we should use MQTT
    if (shouldUseMqtt(isConnected)) {
      try {
        await debouncedPublish(
          MqttTopics.BACKSTAGE_LEDS.BRIGHTNESS_SET,
          { brightness, timestamp: new Date().toISOString() }
        );
      } catch (error) {
        console.error('Failed to change brightness:', error);
      }
    }
  };

  const handlePatternChange = async (pattern: string) => {
    // Always allow UI updates for immediate feedback
    setLedState(prev => ({ ...prev, pattern }));

    // Only send MQTT commands if we should use MQTT
    if (shouldUseMqtt(isConnected)) {
      try {
        await debouncedPublish(
          MqttTopics.BACKSTAGE_LEDS.PATTERN_SET,
          { pattern, timestamp: new Date().toISOString() }
        );
      } catch (error) {
        console.error('Failed to change pattern:', error);
      }
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={[]}>
      <StatusBar style="auto" />
      <ScrollView style={styles.scrollView} contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.title}>Backstage LEDs</Text>
          <Text style={styles.subtitle}>Control stage lighting effects</Text>
        </View>

      {/* Power Control */}
      <View style={styles.powerSection}>
        <View style={styles.powerHeader}>
          <Text style={styles.sectionTitle}>Power Control</Text>
          <Switch
            value={ledState.isOn}
            onValueChange={handlePowerToggle}
            trackColor={{
              false: Theme.colors.borderSecondary,
              true: Theme.colors.deviceOn,
            }}
            thumbColor={ledState.isOn ? Theme.colors.accent : Theme.colors.white}
            disabled={!isUIEnabled(isConnected)}
          />
        </View>
        <Text style={styles.powerStatus}>
          Status: {ledState.isOn ? 'ON' : 'OFF'}
        </Text>
      </View>

      {/* Brightness Control */}
      <View style={styles.controlSection}>
        <BrightnessSlider
          value={ledState.brightness}
          onValueChange={handleBrightnessChange}
          label="Brightness"
          disabled={!isUIEnabled(isConnected) || !ledState.isOn}
        />
      </View>

      {/* Pattern Selection */}
      <View style={styles.controlSection}>
        <PatternPicker
          patterns={LED_PATTERNS}
          selectedPattern={ledState.pattern}
          onPatternSelect={handlePatternChange}
          label="LED Pattern"
          disabled={!isUIEnabled(isConnected) || !ledState.isOn}
        />
      </View>

      {/* Current Settings Display */}
      <View style={styles.statusCard}>
        <Text style={styles.statusTitle}>Current Settings</Text>
        <View style={styles.statusRow}>
          <Text style={styles.statusLabel}>Power:</Text>
          <Text style={[styles.statusValue, { 
            color: ledState.isOn ? Theme.colors.deviceOn : Theme.colors.deviceOff 
          }]}>
            {ledState.isOn ? 'ON' : 'OFF'}
          </Text>
        </View>
        <View style={styles.statusRow}>
          <Text style={styles.statusLabel}>Brightness:</Text>
          <Text style={styles.statusValue}>{ledState.brightness}%</Text>
        </View>
        <View style={styles.statusRow}>
          <Text style={styles.statusLabel}>Pattern:</Text>
          <Text style={styles.statusValue}>
            {LED_PATTERNS.find(p => p.id === ledState.pattern)?.name || 'Unknown'}
          </Text>
        </View>
        <View style={styles.statusRow}>
          <Text style={styles.statusLabel}>Connection:</Text>
          <Text style={[styles.statusValue, { 
            color: isConnected ? Theme.colors.connected : Theme.colors.disconnected 
          }]}>
            {isConnected ? 'Connected' : 'Disconnected'}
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
  powerSection: {
    backgroundColor: Theme.colors.white,
    padding: Theme.spacing.md,
    borderRadius: Theme.borderRadius.lg,
    marginBottom: Theme.spacing.lg,
    ...Theme.shadows.md,
  },
  powerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Theme.spacing.sm,
  },
  sectionTitle: {
    fontSize: Theme.fonts.size.lg,
    fontWeight: Theme.fonts.weight.semibold,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.black,
  },
  powerStatus: {
    fontSize: Theme.fonts.size.md,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.textSecondary,
  },
  controlSection: {
    backgroundColor: Theme.colors.white,
    borderRadius: Theme.borderRadius.lg,
    marginBottom: Theme.spacing.lg,
    ...Theme.shadows.md,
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
  },
  statusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Theme.spacing.sm,
  },
  statusLabel: {
    fontSize: Theme.fonts.size.md,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.textSecondary,
  },
  statusValue: {
    fontSize: Theme.fonts.size.md,
    fontWeight: Theme.fonts.weight.semibold,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.black,
  },
  tipText: {
    fontSize: Theme.fonts.size.sm,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.black,
    marginBottom: Theme.spacing.xs,
  },
});