import { BrightnessSlider } from '@/src/components/BrightnessSlider';
import { Pattern, PatternPicker } from '@/src/components/PatternPicker';
import { useConnection } from '@/src/context/ConnectionContext';
import { useDebounce } from '@/src/hooks/useDebounce';
import { FirebaseService } from '@/src/services/firebase';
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
  { id: '0', name: 'Solid', description: 'Solid brightness', icon: '💡' },
  { id: '1', name: 'Breathing', description: 'Sine wave fade in/out', icon: '🌊' },
  { id: '2', name: 'Wave', description: 'Chase effect across regions', icon: '➰' },
  { id: '3', name: 'Pulse', description: 'Quick on/off pulses', icon: '⚡' },
  { id: '4', name: 'Fade In', description: 'Gradual fade in', icon: '🌅' },
  { id: '5', name: 'Fade Out', description: 'Gradual fade out', icon: '🌇' },
];

export default function PhotoBoothScreen() {
  const { isConnected } = useConnection();
  
  const [photoBoothState, setPhotoBoothState] = useState<PhotoBoothState>({
    isOn: false,
    brightness: 75,
    pattern: '0',
    syncWithBackstage: false,
  });

  const debouncedBrightness = useDebounce(photoBoothState.brightness, 250);

  // Subscribe to Firebase real-time updates for multi-user sync
  useEffect(() => {
    const unsubscribePower = FirebaseService.photobooth.subscribePower((value) => {
      if (value !== null) {
        setPhotoBoothState(prev => ({ ...prev, isOn: value === 'ON' }));
      }
    });

    const unsubscribeBrightness = FirebaseService.photobooth.subscribeBrightness((value) => {
      if (value !== null) {
        const parsedValue = parseInt(value);
        // Update if we have any valid brightness value
        if (!isNaN(parsedValue)) {
          const boundedValue = Math.max(0, Math.min(100, parsedValue));
          setPhotoBoothState(prev => ({ ...prev, brightness: boundedValue }));
        }
      }
    });

    const unsubscribePattern = FirebaseService.photobooth.subscribePattern((value) => {
      if (value !== null) {
        setPhotoBoothState(prev => ({ ...prev, pattern: value }));
      }
    });

    const unsubscribeSync = FirebaseService.subscribeToDeviceState('tamizhAruvi/photobooth/sync', (value) => {
      if (value !== null) {
        setPhotoBoothState(prev => ({ ...prev, syncWithBackstage: value === 'ON' }));
      }
    });

    // Load initial state
    const loadInitialState = async () => {
      try {
        const power = await FirebaseService.getDeviceState('tamizhAruvi/photobooth/power');
        const brightness = await FirebaseService.getDeviceState('tamizhAruvi/photobooth/brightness');
        const pattern = await FirebaseService.getDeviceState('tamizhAruvi/photobooth/pattern');
        const sync = await FirebaseService.getDeviceState('tamizhAruvi/photobooth/sync');
        
        setPhotoBoothState({
          isOn: power === 'ON',
          brightness: brightness ? parseInt(brightness) : 75,
          pattern: pattern || 'photo_solid',
          syncWithBackstage: sync === 'ON',
        });
      } catch (error) {
        console.error('Failed to load initial photobooth state:', error);
      }
    };
    
    loadInitialState();

    return () => {
      unsubscribePower();
      unsubscribeBrightness();
      unsubscribePattern();
      unsubscribeSync();
    };
  }, []);

  // Send brightness updates when debounced value changes
  useEffect(() => {
    if (!isUIEnabled(isConnected) || !photoBoothState.isOn) return;
    FirebaseService.photobooth.setBrightness(debouncedBrightness);
  }, [debouncedBrightness, photoBoothState.isOn, isConnected]);

  const handlePowerToggle = (value: boolean) => {
    if (!isUIEnabled(isConnected)) return;
    FirebaseService.photobooth.setPower(value ? 'ON' : 'OFF');
  };

  const handleBrightnessChange = (brightness: number) => {
    if (!isUIEnabled(isConnected)) return;
    setPhotoBoothState(prev => ({ ...prev, brightness }));
  };

  const handlePatternChange = (pattern: string) => {
    if (!isUIEnabled(isConnected)) return;
    FirebaseService.photobooth.setPattern(pattern);
  };

  const handleReset = () => {
    if (!isUIEnabled(isConnected)) return;
    FirebaseService.photobooth.setPower('OFF');
    FirebaseService.photobooth.setBrightness(75);
    FirebaseService.photobooth.setPattern('photo_solid');
    FirebaseService.photobooth.setSync('OFF');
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
          <Text style={styles.title}>Photo Booth Cue</Text>
          <Text style={styles.subtitle}>
            Strobe, Ambient Shutter & Stage Flash Calibration
          </Text>
        </View>

        {/* Main Controls */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Shutter & Strobe Power</Text>
          <View style={styles.controlRow}>
            <Text style={styles.controlLabel}>Trigger Flash Power</Text>
            <Switch
              value={photoBoothState.isOn}
              onValueChange={handlePowerToggle}
              trackColor={{ false: '#cbd5e1', true: '#ea580c' }}
              thumbColor={'#ffffff'}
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
          <Text style={styles.cardTitle}>Flash Pattern Mode</Text>
          <PatternPicker
            patterns={PHOTO_PATTERNS}
            selectedPattern={photoBoothState.pattern}
            onSelectPattern={handlePatternChange}
            disabled={!isUIEnabled(isConnected) || !photoBoothState.isOn}
          />
        </View>

        {/* Actions */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Calibration Actions</Text>
          <TouchableOpacity
            style={[
              styles.resetButton,
              !isUIEnabled(isConnected) && styles.buttonDisabled,
            ]}
            onPress={handleReset}
            disabled={!isUIEnabled(isConnected)}
            activeOpacity={0.85}
          >
            <Text style={styles.resetButtonText}>Reset Booth Defaults</Text>
          </TouchableOpacity>
        </View>

        {/* Status Display */}
        <View style={styles.card}>
          <Text style={styles.statusTitle}>Photobooth Telemetry</Text>
          <View style={styles.statusRow}>
            <Text style={styles.statusLabel}>Shutter State</Text>
            <Text
              style={[
                styles.statusValBold,
                { color: photoBoothState.isOn ? '#059669' : '#64748b' },
              ]}
            >
              {photoBoothState.isOn ? 'ARMED / ON' : 'STANDBY'}
            </Text>
          </View>
          <View style={styles.statusRow}>
            <Text style={styles.statusLabel}>Flash Intensity</Text>
            <Text style={styles.statusValBold}>{photoBoothState.brightness}%</Text>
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
    padding: 16,
    marginBottom: 14,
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
  resetButton: {
    backgroundColor: '#fff1f2',
    borderWidth: 1,
    borderColor: '#fecdd3',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  resetButtonText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#be123c',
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
  buttonDisabled: {
    opacity: 0.5,
  },
});