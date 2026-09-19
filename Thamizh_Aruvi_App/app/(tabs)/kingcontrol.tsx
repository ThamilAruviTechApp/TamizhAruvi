import { Pattern, PatternPicker } from '@/src/components/PatternPicker';
import { useConnection } from '@/src/context/ConnectionContext';
import { publish } from '@/src/services/api';
import { FirebaseService } from '@/src/services/firebase';
import { isUIEnabled } from '@/src/utils/devConfig';
import { Theme } from '@/src/utils/theme';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

const TOTAL_LIGHTS = 6;
const GOLD = '#d97706';
const GOLD_LIGHT = '#f59e0b';
const GOLD_BG = '#fffbeb';
const GOLD_BORDER = '#fde68a';

export const KING_PATTERNS: Pattern[] = [
  { id: '0', name: 'Solid', description: 'Solid brightness', icon: '💡' },
  { id: '1', name: 'Breathing', description: 'Sine wave fade in/out', icon: '🌊' },
  { id: '2', name: 'Wave', description: 'Chase effect across regions', icon: '➰' },
  { id: '3', name: 'Pulse', description: 'Quick on/off pulses', icon: '⚡' },
  { id: '4', name: 'Fade In', description: 'Gradual fade in', icon: '🌅' },
  { id: '5', name: 'Fade Out', description: 'Gradual fade out', icon: '🌇' },
];

interface KingControlState {
  lights: boolean[]; // index 0 = light 1, index 5 = light 6
}

export default function KingControlScreen() {
  const { isConnected } = useConnection();
  const [state, setState] = useState<KingControlState>({
    lights: Array(TOTAL_LIGHTS).fill(false),
  });
  const [pattern, setPattern] = useState<string>('0');
  const [loading, setLoading] = useState(false);

  // Subscribe to real-time Firebase updates for each light & pattern
  useEffect(() => {
    const unsubscribers = Array.from({ length: TOTAL_LIGHTS }, (_, i) =>
      FirebaseService.kingcontrol.subscribeLightState(i + 1, (value) => {
        if (value !== null) {
          setState((prev) => {
            const lights = [...prev.lights];
            lights[i] = value === 'ON';
            return { ...prev, lights };
          });
        }
      }),
    );

    const unsubscribePattern = FirebaseService.kingcontrol.subscribePattern(
      (value) => {
        if (value !== null) {
          setPattern(value);
        }
      },
    );
    unsubscribers.push(unsubscribePattern);

    // Load initial state from Firebase
    const loadInitialState = async () => {
      try {
        const [values, savedPattern] = await Promise.all([
          Promise.all(
            Array.from({ length: TOTAL_LIGHTS }, (_, i) =>
              FirebaseService.getDeviceState(
                `tamizhAruvi/kingcontrol/light${i + 1}/power`,
              ),
            ),
          ),
          FirebaseService.getDeviceState('tamizhAruvi/kingcontrol/pattern'),
        ]);

        setState({
          lights: values.map((v) => v === 'ON'),
        });

        if (savedPattern) {
          setPattern(savedPattern);
        }
      } catch (error) {
        console.error('Failed to load initial king control state:', error);
      }
    };

    loadInitialState();

    return () => {
      unsubscribers.forEach((unsub) => unsub());
    };
  }, []);

  const handleAllOn = async () => {
    if (!isUIEnabled(isConnected)) return;
    setLoading(true);
    try {
      await FirebaseService.kingcontrol.setAllLightsState('ON');
      // Publish master ALL ON and individual light topics
      await Promise.all([
        publish('tamizhAruvi/kingcontrol/all', 'ON'),
        ...Array.from({ length: TOTAL_LIGHTS }, (_, i) =>
          publish(`tamizhAruvi/kingcontrol/light${i + 1}/power`, 'ON'),
        ),
      ]);
      setState({ lights: Array(TOTAL_LIGHTS).fill(true) });
    } catch (error) {
      console.error('Failed to trigger All ON for King Control:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleAllOff = async () => {
    if (!isUIEnabled(isConnected)) return;
    setLoading(true);
    try {
      await FirebaseService.kingcontrol.setAllLightsState('OFF');
      // Publish master ALL OFF and individual light topics
      await Promise.all([
        publish('tamizhAruvi/kingcontrol/all', 'OFF'),
        ...Array.from({ length: TOTAL_LIGHTS }, (_, i) =>
          publish(`tamizhAruvi/kingcontrol/light${i + 1}/power`, 'OFF'),
        ),
      ]);
      setState({ lights: Array(TOTAL_LIGHTS).fill(false) });
    } catch (error) {
      console.error('Failed to trigger All OFF for King Control:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleLight = async (index: number) => {
    if (!isUIEnabled(isConnected)) return;
    const newValue = !state.lights[index];
    const statusText = newValue ? 'ON' : 'OFF';
    // Optimistic update
    setState((prev) => {
      const lights = [...prev.lights];
      lights[index] = newValue;
      return { ...prev, lights };
    });
    try {
      await Promise.all([
        FirebaseService.kingcontrol.setLightState(index + 1, statusText),
        publish(`tamizhAruvi/kingcontrol/light${index + 1}/power`, statusText),
      ]);
    } catch (error) {
      console.error(`Failed to toggle King Control Light ${index + 1}:`, error);
    }
  };

  const handlePatternChange = async (newPattern: string) => {
    if (!isUIEnabled(isConnected)) return;
    setPattern(newPattern);
    try {
      await Promise.all([
        FirebaseService.kingcontrol.setPattern(newPattern),
        publish('tamizhAruvi/kingcontrol/pattern', newPattern),
      ]);
    } catch (error) {
      console.error('Failed to update King Control pattern:', error);
    }
  };

  const allOn = state.lights.every(Boolean);
  const allOff = state.lights.every((l) => !l);
  const activeCount = state.lights.filter(Boolean).length;
  const uiEnabled = isUIEnabled(isConnected);

  return (
    <SafeAreaView style={styles.container} edges={[]}>
      <StatusBar style="dark" />
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Cultural Royal Banner */}
        <View style={styles.royalHeaderCard}>
          <View style={styles.royalIconBox}>
            <Text style={styles.royalCrownEmoji}>👑</Text>
          </View>
          <View style={styles.headerTextGroup}>
            <View style={styles.royalTagRow}>
              <Text style={styles.royalTag}>மன்னர் காட்சி</Text>
              <View style={styles.goldPill}>
                <Text style={styles.goldPillText}>ROYAL ENTRY CUE</Text>
              </View>
            </View>
            <Text style={styles.title}>King Control</Text>
            <Text style={styles.subtitle}>
              Synchronized 6-Panel Stage Lighting Mesh
            </Text>
          </View>
        </View>

        {/* Live Status Pill Strip */}
        <View style={styles.statusStrip}>
          <View
            style={[
              styles.statusDot,
              { backgroundColor: activeCount > 0 ? '#059669' : '#94a3b8' },
            ]}
          />
          <Text style={styles.statusStripText}>
            {activeCount === 0
              ? 'Standby • All 6 Panels Inactive'
              : activeCount === TOTAL_LIGHTS
              ? 'Grand Cue Live • All 6 Panels Fired'
              : `${activeCount} of ${TOTAL_LIGHTS} Panels Illuminated`}
          </Text>
          {loading && (
            <ActivityIndicator
              size="small"
              color="#d97706"
              style={{ marginLeft: 8 }}
            />
          )}
        </View>

        {/* Master Triggers Card */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Text style={styles.cardTitle}>Master Broadcast Triggers</Text>
            <Text style={styles.cardHeaderBadge}>ALL CHANNELS</Text>
          </View>
          <Text style={styles.cardSubtitle}>
            Simultaneous command distribution to all ESP32 panel nodes
          </Text>

          <View style={styles.masterRow}>
            {/* All ON */}
            <TouchableOpacity
              style={[
                styles.masterButton,
                styles.allOnButton,
                allOn && styles.masterButtonActiveOn,
                !uiEnabled && styles.buttonDisabled,
              ]}
              onPress={handleAllOn}
              disabled={!uiEnabled || loading}
              activeOpacity={0.85}
            >
              <View style={styles.masterBtnIconWrap}>
                <FontAwesome name="sun-o" size={20} color="#ffffff" />
              </View>
              <Text style={styles.masterButtonText}>All ON</Text>
              <Text style={styles.masterButtonSub}>Enable all 6 panels</Text>
            </TouchableOpacity>

            {/* All OFF */}
            <TouchableOpacity
              style={[
                styles.masterButton,
                styles.allOffButton,
                allOff && styles.masterButtonActiveOff,
                !uiEnabled && styles.buttonDisabled,
              ]}
              onPress={handleAllOff}
              disabled={!uiEnabled || loading}
              activeOpacity={0.85}
            >
              <View style={[styles.masterBtnIconWrap, { backgroundColor: '#e2e8f0' }]}>
                <FontAwesome name="power-off" size={18} color="#475569" />
              </View>
              <Text style={[styles.masterButtonText, styles.allOffText]}>
                All OFF
              </Text>
              <Text style={[styles.masterButtonSub, styles.allOffSubText]}>
                Blackout 6 panels
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Individual Panel Controls */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Text style={styles.cardTitle}>Individual Stage Panels</Text>
            <Text style={styles.cardHeaderBadge}>CH 01 – 06</Text>
          </View>
          <Text style={styles.cardSubtitle}>
            Tap any panel to trigger its dedicated ESP32 relay
          </Text>

          <View style={styles.lightsGrid}>
            {Array.from({ length: TOTAL_LIGHTS }, (_, i) => {
              const isActive = state.lights[i];
              return (
                <TouchableOpacity
                  key={i}
                  style={[
                    styles.lightButton,
                    isActive ? styles.lightButtonOn : styles.lightButtonOff,
                    !uiEnabled && styles.buttonDisabled,
                  ]}
                  onPress={() => handleToggleLight(i)}
                  disabled={!uiEnabled}
                  activeOpacity={0.8}
                >
                  <View style={styles.lightButtonTop}>
                    <View
                      style={[
                        styles.lightIndicator,
                        isActive
                          ? styles.lightIndicatorOn
                          : styles.lightIndicatorOff,
                      ]}
                    />
                    <Text
                      style={[
                        styles.lightStatusBadge,
                        isActive
                          ? styles.lightStatusBadgeOn
                          : styles.lightStatusBadgeOff,
                      ]}
                    >
                      {isActive ? 'ON' : 'OFF'}
                    </Text>
                  </View>

                  <Text
                    style={[
                      styles.lightNumber,
                      isActive ? styles.lightNumberOn : styles.lightNumberOff,
                    ]}
                  >
                    {i + 1}
                  </Text>

                  <Text
                    style={[
                      styles.lightLabel,
                      isActive ? styles.lightLabelOn : styles.lightLabelOff,
                    ]}
                  >
                    Panel {i + 1}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Flash Pattern Mode Card */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Text style={styles.cardTitle}>Flash Pattern Mode</Text>
            <Text style={styles.cardHeaderBadge}>FX ENGINE</Text>
          </View>
          <PatternPicker
            patterns={KING_PATTERNS}
            selectedPattern={pattern}
            onSelectPattern={handlePatternChange}
            disabled={!uiEnabled}
          />
        </View>

        {/* Hardware & Telemetry Card */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Node Telemetry & Network</Text>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Mesh Link Status</Text>
            <View style={styles.linkStatusBadge}>
              <View
                style={[
                  styles.dotSmall,
                  { backgroundColor: isConnected ? '#059669' : '#e11d48' },
                ]}
              />
              <Text
                style={[
                  styles.infoValue,
                  { color: isConnected ? '#047857' : '#be123c' },
                ]}
              >
                {isConnected ? 'ONLINE (Synced)' : 'DISCONNECTED'}
              </Text>
            </View>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Active Modules</Text>
            <Text style={styles.infoValueBold}>
              {activeCount} / {TOTAL_LIGHTS} Panels
            </Text>
          </View>
          <View style={[styles.infoRow, { borderBottomWidth: 0 }]}>
            <Text style={styles.infoLabel}>MQTT Channel</Text>
            <Text style={styles.infoValueMono}>tamizhAruvi/kingcontrol/</Text>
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

  // Royal Header Card
  royalHeaderCard: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: GOLD_BORDER,
    marginBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 3,
  },
  royalIconBox: {
    width: 54,
    height: 54,
    borderRadius: 16,
    backgroundColor: GOLD_BG,
    borderWidth: 1.5,
    borderColor: GOLD_BORDER,
    alignItems: 'center',
    justifyContent: 'center',
  },
  royalCrownEmoji: {
    fontSize: 28,
  },
  headerTextGroup: {
    flex: 1,
  },
  royalTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 2,
  },
  royalTag: {
    fontSize: 11,
    fontWeight: '800',
    color: GOLD,
  },
  goldPill: {
    backgroundColor: GOLD_BG,
    borderWidth: 1,
    borderColor: GOLD_BORDER,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
  },
  goldPillText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#92400e',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0f172a',
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 11,
    color: '#64748b',
    fontWeight: '500',
    marginTop: 1,
  },

  // Status Strip
  statusStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 999,
    paddingVertical: 7,
    paddingHorizontal: 14,
    marginBottom: 14,
    alignSelf: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 8,
  },
  statusStripText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#334155',
  },

  // Card Structure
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
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 2,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
    letterSpacing: -0.2,
  },
  cardHeaderBadge: {
    fontSize: 10,
    fontWeight: '800',
    color: '#64748b',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  cardSubtitle: {
    fontSize: 11,
    color: '#64748b',
    fontWeight: '500',
    marginBottom: 14,
  },

  // Master Controls
  masterRow: {
    flexDirection: 'row',
    gap: 12,
  },
  masterButton: {
    flex: 1,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 5,
    elevation: 2,
  },
  allOnButton: {
    backgroundColor: '#d97706',
    borderWidth: 1,
    borderColor: '#b45309',
  },
  allOffButton: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  masterButtonActiveOn: {
    backgroundColor: '#b45309',
  },
  masterButtonActiveOff: {
    backgroundColor: '#f1f5f9',
    borderColor: '#94a3b8',
  },
  masterBtnIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  masterButtonText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#ffffff',
    marginBottom: 2,
  },
  allOffText: {
    color: '#1e293b',
  },
  masterButtonSub: {
    fontSize: 10,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.85)',
    textAlign: 'center',
  },
  allOffSubText: {
    color: '#64748b',
  },

  // 3-Column Grid for Panels
  lightsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
  },
  lightButton: {
    width: '31%',
    aspectRatio: 0.92,
    borderRadius: 14,
    padding: 10,
    justifyContent: 'space-between',
    borderWidth: 1.5,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  lightButtonOn: {
    backgroundColor: GOLD_BG,
    borderColor: GOLD_LIGHT,
    shadowColor: GOLD_LIGHT,
    shadowOpacity: 0.18,
  },
  lightButtonOff: {
    backgroundColor: '#ffffff',
    borderColor: '#e2e8f0',
  },
  lightButtonTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  lightIndicator: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  lightIndicatorOn: {
    backgroundColor: '#f59e0b',
  },
  lightIndicatorOff: {
    backgroundColor: '#cbd5e1',
  },
  lightStatusBadge: {
    fontSize: 9,
    fontWeight: '800',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  lightStatusBadgeOn: {
    backgroundColor: '#fef3c7',
    color: '#92400e',
  },
  lightStatusBadgeOff: {
    backgroundColor: '#f1f5f9',
    color: '#64748b',
  },
  lightNumber: {
    fontSize: 24,
    fontWeight: '800',
    textAlign: 'center',
    marginVertical: 2,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  lightNumberOn: {
    color: '#b45309',
  },
  lightNumberOff: {
    color: '#334155',
  },
  lightLabel: {
    fontSize: 10,
    fontWeight: '700',
    textAlign: 'center',
  },
  lightLabelOn: {
    color: '#92400e',
  },
  lightLabelOff: {
    color: '#64748b',
  },

  // Info Rows
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  infoLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748b',
  },
  linkStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dotSmall: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  infoValue: {
    fontSize: 12,
    fontWeight: '700',
  },
  infoValueBold: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0f172a',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  infoValueMono: {
    fontSize: 11,
    color: '#4f46e5',
    backgroundColor: '#eef2ff',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    fontWeight: '700',
  },

  buttonDisabled: {
    opacity: 0.5,
  },
});
