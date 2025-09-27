import { BrightnessSlider } from '@/src/components/BrightnessSlider';
import { Pattern, PatternPicker } from '@/src/components/PatternPicker';
import { useConnection } from '@/src/context/ConnectionContext';
import { useDebounce } from '@/src/hooks/useDebounce';
import { controlDevice, getDeviceState } from '@/src/services/api';
import { isUIEnabled } from '@/src/utils/devConfig';
import { Theme } from '@/src/utils/theme';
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
  const { isConnected } = useConnection();
  
  const [photoBoothState, setPhotoBoothState] = useState<PhotoBoothState>({
    isOn: false,
    brightness: 75,
    pattern: 'photo_solid',
    syncWithBackstage: false,
  });

  const debouncedBrightness = useDebounce(photoBoothState.brightness, 250);

  // Load device state on mount and when connected
  useEffect(() => {
    const loadDeviceState = async () => {
      if (!isConnected) return;
      try {
        const state = await getDeviceState();
        if (state.photobooth) {
          setPhotoBoothState({
            isOn: state.photobooth.power === 'ON',
            brightness: state.photobooth.brightness || 75,
            pattern: state.photobooth.pattern || 'photo_solid',
            syncWithBackstage: state.photobooth.sync === 'ON',
          });
        }
      } catch (error) {
        console.error('Failed to load photobooth state:', error);
      }
    };
    loadDeviceState();
  }, [isConnected]);

  // Send brightness updates when debounced value changes
  useEffect(() => {
    const updateBrightness = async () => {
      if (!isUIEnabled(isConnected) || !photoBoothState.isOn) return;
      try {
        await controlDevice('photobooth', 'brightness', debouncedBrightness);
      } catch (error) {
        console.error('Failed to update photobooth brightness:', error);
      }
    };
    updateBrightness();
  }, [debouncedBrightness, photoBoothState.isOn, isConnected]);

  const handlePowerToggle = async (value: boolean) => {
    if (!isUIEnabled(isConnected)) return;
    setPhotoBoothState(prev => ({ ...prev, isOn: value }));
    try {
      await controlDevice('photobooth', 'power', value ? 'ON' : 'OFF');
    } catch (error) {
      console.error('Failed to toggle photobooth power:', error);
      setPhotoBoothState(prev => ({ ...prev, isOn: !value }));
    }
  };

  const handleBrightnessChange = (brightness: number) => {
    if (!isUIEnabled(isConnected)) return;
    setPhotoBoothState(prev => ({ ...prev, brightness }));
  };

  const handlePatternChange = async (pattern: string) => {
    if (!isUIEnabled(isConnected)) return;
    setPhotoBoothState(prev => ({ ...prev, pattern }));
    try {
      await controlDevice('photobooth', 'pattern', pattern);
    } catch (error) {
      console.error('Failed to update photobooth pattern:', error);
      setPhotoBoothState(prev => ({ ...prev, pattern: prev.pattern }));
    }
  };

  const handleSyncToggle = async (value: boolean) => {
    if (!isUIEnabled(isConnected)) return;
    setPhotoBoothState(prev => ({ ...prev, syncWithBackstage: value }));
    try {
      await controlDevice('photobooth', 'sync', value ? 'ON' : 'OFF');
    } catch (error) {
      console.error('Failed to toggle photobooth sync:', error);
      setPhotoBoothState(prev => ({ ...prev, syncWithBackstage: !value }));
    }
  };

  const handleReset = async () => {
    if (!isUIEnabled(isConnected)) return;
    const initialState = {
      isOn: false,
      brightness: 75,
      pattern: 'photo_solid',
      syncWithBackstage: false,
    };
    setPhotoBoothState(initialState);
    
    try {
      await Promise.all([
        controlDevice('photobooth', 'power', 'OFF'),
        controlDevice('photobooth', 'brightness', initialState.brightness),
        controlDevice('photobooth', 'pattern', initialState.pattern),
        controlDevice('photobooth', 'sync', 'OFF'),
      ]);
    } catch (error) {
      console.error('Failed to reset photobooth:', error);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={[]}>
      <StatusBar style="auto" />
      <ScrollView style={styles.scrollView} contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.title}>Photo Booth</Text>
          <Text style={styles.subtitle}>Configure the photo booth lighting</Text>
        </View>

        {/* Main Controls */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Main Controls</Text>
          <View style={styles.controlRow}>
            <Text style={styles.controlLabel}>Power</Text>
            <Switch
              value={photoBoothState.isOn}
              onValueChange={handlePowerToggle}
              trackColor={{ false: Theme.colors.gray, true: Theme.colors.primary }}
              thumbColor={Theme.colors.white}
              disabled={!isUIEnabled(isConnected)}
            />
          </View>

          <View style={styles.sliderControlRow}>
            <BrightnessSlider
              brightness={photoBoothState.brightness}
              onBrightnessChange={handleBrightnessChange}
              disabled={!isUIEnabled(isConnected) || !photoBoothState.isOn}
            />
          </View>
        </View>

        {/* Pattern Selector */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Light Pattern</Text>
          <PatternPicker
            patterns={PHOTO_PATTERNS}
            selectedPattern={photoBoothState.pattern}
            onSelectPattern={handlePatternChange}
            disabled={!isUIEnabled(isConnected) || !photoBoothState.isOn}
          />
        </View>

        {/* Actions */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Actions</Text>
          <TouchableOpacity
            style={[
              styles.button,
              styles.resetButton,
              (!isUIEnabled(isConnected)) && styles.buttonDisabled,
            ]}
            onPress={handleReset}
            disabled={!isUIEnabled(isConnected)}
          >
            <Text style={styles.buttonText}>Reset Settings</Text>
          </TouchableOpacity>
        </View>

        {/* Status Display */}
        <View style={styles.card}>
          <Text style={styles.statusTitle}>Photo Booth Status</Text>
          <Text style={styles.statusText}>
            Power: {photoBoothState.isOn ? 'On' : 'Off'}
          </Text>
          <Text style={styles.statusText}>
            Brightness: {photoBoothState.brightness}%
          </Text>
          <Text style={styles.statusText}>
            Pattern: {PHOTO_PATTERNS.find(p => p.id === photoBoothState.pattern)?.name || 'N/A'}
          </Text>
          <Text style={styles.statusText}>
            Sync: {photoBoothState.syncWithBackstage ? 'Enabled' : 'Disabled'}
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
    padding: Theme.spacing.md,
    marginBottom: Theme.spacing.lg,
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
  button: {
    backgroundColor: Theme.colors.primary,
    borderRadius: Theme.borderRadius.md,
    padding: Theme.spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Theme.spacing.sm,
  },
  buttonText: {
    fontSize: Theme.fonts.size.md,
    fontWeight: Theme.fonts.weight.semibold,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.white,
  },
  resetButton: {
    backgroundColor: Theme.colors.danger,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
});