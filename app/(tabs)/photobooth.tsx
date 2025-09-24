import { BrightnessSlider } from '@/src/components/BrightnessSlider';
import { Pattern, PatternPicker } from '@/src/components/PatternPicker';
import { useDebouncedPublish } from '@/src/hooks/useDebouncedPublish';
import { useMqtt } from '@/src/hooks/useMqtt';
import { isUIEnabled, shouldUseMqtt } from '@/src/utils/devConfig';
import { Theme } from '@/src/utils/theme';
import { MqttTopics } from '@/src/utils/topics';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

interface PhotoBoothState {
  isOn: boolean;
  brightness: number;
  pattern: string;
  syncWithBackstage: boolean;
}

const PHOTO_PATTERNS: Pattern[] = [
  { id: 'photo_solid', name: 'Solid', description: 'Solid backlight', icon: '💡' },
  { id: 'photo_warm', name: 'Warm', description: 'Warm white light', icon: '🔥' },
  { id: 'photo_cool', name: 'Cool', description: 'Cool white light', icon: '❄️' },
  { id: 'photo_soft', name: 'Soft', description: 'Soft diffused light', icon: '☁️' },
  { id: 'photo_gradient', name: 'Gradient', description: 'Color gradient', icon: '🌅' },
  { id: 'photo_party', name: 'Party', description: 'Party mode colors', icon: '🎉' },
];

export default function PhotoBoothScreen() {
  const { isConnected, lastMessage } = useMqtt();
  const { debouncedPublish } = useDebouncedPublish({ delay: 300 });
  
  const [photoBoothState, setPhotoBoothState] = useState<PhotoBoothState>({
    isOn: false,
    brightness: 75,
    pattern: 'photo_solid',
    syncWithBackstage: false,
  });

  // Listen for photo booth state updates
  useEffect(() => {
    if (lastMessage) {
      try {
        if (lastMessage.topic === MqttTopics.PHOTO_BOOTH.POWER_STATE) {
          const state = JSON.parse(lastMessage.payload);
          setPhotoBoothState(prev => ({ ...prev, isOn: state.isOn }));
        } else if (lastMessage.topic === MqttTopics.PHOTO_BOOTH.BRIGHTNESS_STATE) {
          const state = JSON.parse(lastMessage.payload);
          setPhotoBoothState(prev => ({ ...prev, brightness: state.brightness }));
        } else if (lastMessage.topic === MqttTopics.PHOTO_BOOTH.PATTERN_STATE) {
          const state = JSON.parse(lastMessage.payload);
          setPhotoBoothState(prev => ({ ...prev, pattern: state.pattern }));
        }
      } catch (error) {
        console.error('Failed to parse photo booth state:', error);
      }
    }
  }, [lastMessage]);

  const handlePowerToggle = async (value: boolean) => {
    // Always allow UI updates for immediate feedback
    setPhotoBoothState(prev => ({ ...prev, isOn: value }));

    // Only send MQTT commands if we should use MQTT
    if (shouldUseMqtt(isConnected)) {
      try {
        await debouncedPublish(
          MqttTopics.PHOTO_BOOTH.POWER_SET,
          { isOn: value, timestamp: new Date().toISOString() }
        );
      } catch (error) {
        console.error('Failed to toggle photo booth power:', error);
      }
    }
  };

  const handleBrightnessChange = async (brightness: number) => {
    // Always allow UI updates for immediate feedback
    setPhotoBoothState(prev => ({ ...prev, brightness }));

    // Only send MQTT commands if we should use MQTT
    if (shouldUseMqtt(isConnected)) {
      try {
        await debouncedPublish(
          MqttTopics.PHOTO_BOOTH.BRIGHTNESS_SET,
          { brightness, timestamp: new Date().toISOString() }
        );
      } catch (error) {
        console.error('Failed to change brightness:', error);
      }
    }
  };

  const handlePatternChange = async (pattern: string) => {
    // Always allow UI updates for immediate feedback
    setPhotoBoothState(prev => ({ ...prev, pattern }));

    // Only send MQTT commands if we should use MQTT
    if (shouldUseMqtt(isConnected)) {
      try {
        await debouncedPublish(
          MqttTopics.PHOTO_BOOTH.PATTERN_SET,
          { pattern, timestamp: new Date().toISOString() }
        );
      } catch (error) {
        console.error('Failed to change pattern:', error);
      }
    }
  };

  const handleQuickPreset = async (preset: 'portrait' | 'group' | 'party' | 'night') => {
    let settings = { brightness: 75, pattern: 'photo_solid' };
    
    switch (preset) {
      case 'portrait':
        settings = { brightness: 85, pattern: 'photo_warm' };
        break;
      case 'group':
        settings = { brightness: 95, pattern: 'photo_cool' };
        break;
      case 'party':
        settings = { brightness: 100, pattern: 'photo_party' };
        break;
      case 'night':
        settings = { brightness: 60, pattern: 'photo_soft' };
        break;
    }

    // Always allow UI updates for immediate feedback
    setPhotoBoothState(prev => ({ 
      ...prev, 
      isOn: true,
      brightness: settings.brightness, 
      pattern: settings.pattern 
    }));

    // Only send MQTT commands if we should use MQTT
    if (shouldUseMqtt(isConnected)) {
      try {
        await debouncedPublish(
          MqttTopics.PHOTO_BOOTH.POWER_SET,
          { isOn: true, timestamp: new Date().toISOString() }
        );
        await debouncedPublish(
          MqttTopics.PHOTO_BOOTH.BRIGHTNESS_SET,
          { brightness: settings.brightness, timestamp: new Date().toISOString() }
        );
        await debouncedPublish(
          MqttTopics.PHOTO_BOOTH.PATTERN_SET,
          { pattern: settings.pattern, timestamp: new Date().toISOString() }
        );
      } catch (error) {
        console.error('Failed to apply preset:', error);
      }
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={[]}>
      <StatusBar style="auto" />
      <ScrollView style={styles.scrollView} contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.title}>Photo Booth</Text>
          <Text style={styles.subtitle}>Perfect lighting for every shot</Text>
        </View>

      {/* Power Control */}
      <View style={styles.powerSection}>
        <View style={styles.powerHeader}>
          <Text style={styles.sectionTitle}>Backlight Control</Text>
          <Switch
            value={photoBoothState.isOn}
            onValueChange={handlePowerToggle}
            trackColor={{
              false: Theme.colors.borderSecondary,
              true: Theme.colors.deviceOn,
            }}
            thumbColor={photoBoothState.isOn ? Theme.colors.accent : Theme.colors.white}
            disabled={!isUIEnabled(isConnected)}
          />
        </View>
        <Text style={styles.powerStatus}>
          Status: {photoBoothState.isOn ? 'ON' : 'OFF'}
        </Text>
      </View>

      {/* Quick Presets */}
      <View style={styles.presetsSection}>
        <Text style={styles.sectionTitle}>Quick Presets</Text>
        <View style={styles.presetButtons}>
          <TouchableOpacity
            style={styles.presetButton}
            onPress={() => handleQuickPreset('portrait')}
            disabled={!isUIEnabled(isConnected)}
          >
            <Text style={styles.presetIcon}>👤</Text>
            <Text style={styles.presetText}>Portrait</Text>
          </TouchableOpacity>
          
          <TouchableOpacity
            style={styles.presetButton}
            onPress={() => handleQuickPreset('group')}
            disabled={!isUIEnabled(isConnected)}
          >
            <Text style={styles.presetIcon}>👥</Text>
            <Text style={styles.presetText}>Group</Text>
          </TouchableOpacity>
          
          <TouchableOpacity
            style={styles.presetButton}
            onPress={() => handleQuickPreset('party')}
            disabled={!isUIEnabled(isConnected)}
          >
            <Text style={styles.presetIcon}>🎉</Text>
            <Text style={styles.presetText}>Party</Text>
          </TouchableOpacity>
          
          <TouchableOpacity
            style={styles.presetButton}
            onPress={() => handleQuickPreset('night')}
            disabled={!isUIEnabled(isConnected)}
          >
            <Text style={styles.presetIcon}>🌙</Text>
            <Text style={styles.presetText}>Night</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Manual Controls */}
      <View style={styles.controlSection}>
        <BrightnessSlider
          value={photoBoothState.brightness}
          onValueChange={handleBrightnessChange}
          label="Brightness"
          disabled={!isUIEnabled(isConnected) || !photoBoothState.isOn}
        />
      </View>

      <View style={styles.controlSection}>
        <PatternPicker
          patterns={PHOTO_PATTERNS}
          selectedPattern={photoBoothState.pattern}
          onPatternSelect={handlePatternChange}
          label="Lighting Pattern"
          disabled={!isUIEnabled(isConnected) || !photoBoothState.isOn}
        />
      </View>
      {/* Current Settings */}
      <View style={styles.statusCard}>
        <Text style={styles.statusTitle}>Current Settings</Text>
        <View style={styles.statusRow}>
          <Text style={styles.statusLabel}>Power:</Text>
          <Text style={[styles.statusValue, { 
            color: photoBoothState.isOn ? Theme.colors.deviceOn : Theme.colors.deviceOff 
          }]}>
            {photoBoothState.isOn ? 'ON' : 'OFF'}
          </Text>
        </View>
        <View style={styles.statusRow}>
          <Text style={styles.statusLabel}>Brightness:</Text>
          <Text style={styles.statusValue}>{photoBoothState.brightness}%</Text>
        </View>
        <View style={styles.statusRow}>
          <Text style={styles.statusLabel}>Pattern:</Text>
          <Text style={styles.statusValue}>
            {PHOTO_PATTERNS.find(p => p.id === photoBoothState.pattern)?.name || 'Unknown'}
          </Text>
        </View>
        <View style={styles.statusRow}>
          <Text style={styles.statusLabel}>Sync:</Text>
          <Text style={styles.statusValue}>
            {photoBoothState.syncWithBackstage ? 'Enabled' : 'Disabled'}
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
  presetsSection: {
    backgroundColor: Theme.colors.white,
    padding: Theme.spacing.md,
    borderRadius: Theme.borderRadius.lg,
    marginBottom: Theme.spacing.lg,
    ...Theme.shadows.md,
  },
  presetButtons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginTop: Theme.spacing.sm,
  },
  presetButton: {
    width: '48%',
    alignItems: 'center',
    backgroundColor: Theme.colors.surfaceSecondary,
    padding: Theme.spacing.md,
    borderRadius: Theme.borderRadius.md,
    marginBottom: Theme.spacing.sm,
    ...Theme.shadows.sm,
  },
  presetIcon: {
    fontSize: 24,
    marginBottom: Theme.spacing.xs,
  },
  presetText: {
    fontSize: Theme.fonts.size.sm,
    fontWeight: Theme.fonts.weight.medium,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.black,
  },
  controlSection: {
    backgroundColor: Theme.colors.white,
    borderRadius: Theme.borderRadius.lg,
    marginBottom: Theme.spacing.lg,
    ...Theme.shadows.md,
  },
  syncSection: {
    backgroundColor: Theme.colors.white,
    padding: Theme.spacing.md,
    borderRadius: Theme.borderRadius.lg,
    marginBottom: Theme.spacing.lg,
    ...Theme.shadows.md,
  },
  syncHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Theme.spacing.sm,
  },
  syncDescription: {
    fontSize: Theme.fonts.size.sm,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.textSecondary,
    lineHeight: Theme.fonts.lineHeight.relaxed * Theme.fonts.size.sm,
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