import { MultiNodeTelemetryCard } from '@/src/components/NodeTelemetryCard';
import { Pattern, PatternPicker } from '@/src/components/PatternPicker';
import { useConnection } from '@/src/context/ConnectionContext';
import { useKingPanelsPresence } from '@/src/hooks/useDevicePresence';
import { publish } from '@/src/services/api';
import { FirebaseService } from '@/src/services/firebase';
import { isUIEnabled } from '@/src/utils/devConfig';
import { Theme } from '@/src/utils/theme';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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

export interface KingSequence {
  id: string; // '1', '2', '3', '4'
  name: string;
  orderDescription: string;
  icon: string;
  badge: string;
}

export const KING_SEQUENCES: KingSequence[] = [
  {
    id: '1',
    name: 'Royal Entry',
    orderDescription: 'Static → Fade In → Wave → Breath',
    icon: '👑',
    badge: 'SEQ 1',
  },
  {
    id: '2',
    name: 'Dramatic Build',
    orderDescription: 'Breath → Fade In → Wave → Pulse',
    icon: '🔥',
    badge: 'SEQ 2',
  },
  {
    id: '3',
    name: 'Wave & Pulse',
    orderDescription: 'Wave → Pulse → Fade Out → Solid',
    icon: '⚡',
    badge: 'SEQ 3',
  },
  {
    id: '4',
    name: 'Ceremonial Glow',
    orderDescription: 'Fade In → Solid → Breath → Fade Out',
    icon: '✨',
    badge: 'SEQ 4',
  },
];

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
  const kingPresence = useKingPanelsPresence();
  const [state, setState] = useState<KingControlState>({
    lights: Array(TOTAL_LIGHTS).fill(false),
  });
  const [pattern, setPattern] = useState<string | null>('0');
  const [activeSequence, setActiveSequence] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Subscribe to real-time Firebase updates for each light, pattern & sequence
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
        if (value !== null && value !== 'NONE') {
          setPattern(value);
          // When a manual pattern is selected on another device, sequence is unselected
          setActiveSequence(null);
        }
      },
    );
    unsubscribers.push(unsubscribePattern);

    const unsubscribeSequence = FirebaseService.kingcontrol.subscribeSequence(
      (value) => {
        if (value && value !== '0' && value !== 'NONE' && value !== 'OFF') {
          setActiveSequence(value);
          // Sequence active -> single pattern becomes unselected
          setPattern(null);
        } else {
          setActiveSequence(null);
        }
      },
    );
    unsubscribers.push(unsubscribeSequence);

    // Load initial state from Firebase
    const loadInitialState = async () => {
      try {
        const [values, savedPattern, savedSequence] = await Promise.all([
          Promise.all(
            Array.from({ length: TOTAL_LIGHTS }, (_, i) =>
              FirebaseService.getDeviceState(
                `tamizhAruvi/kingcontrol/light${i + 1}/power`,
              ),
            ),
          ),
          FirebaseService.getDeviceState('tamizhAruvi/kingcontrol/pattern'),
          FirebaseService.getDeviceState('tamizhAruvi/kingcontrol/sequence'),
        ]);

        setState({
          lights: values.map((v) => v === 'ON'),
        });

        if (savedSequence && savedSequence !== '0' && savedSequence !== 'NONE') {
          setActiveSequence(savedSequence);
          setPattern(null);
        } else if (savedPattern) {
          setPattern(savedPattern);
          setActiveSequence(null);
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

  const allOn = state.lights.every(Boolean);
  const allOff = state.lights.every((l) => !l);
  const activeCount = state.lights.filter(Boolean).length;
  const uiEnabled = isUIEnabled(isConnected);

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
    setActiveSequence(null);
    try {
      await Promise.all([
        FirebaseService.kingcontrol.setAllLightsState('OFF'),
        FirebaseService.kingcontrol.setSequence('0'),
        publish('tamizhAruvi/kingcontrol/all', 'OFF'),
        publish('tamizhAruvi/kingcontrol/sequence', '0'),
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

    // If turning OFF any light while sequence is running, cancel sequence
    if (!newValue && activeSequence) {
      setActiveSequence(null);
      FirebaseService.kingcontrol.setSequence('0');
      publish('tamizhAruvi/kingcontrol/sequence', '0');
    }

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

  const handleSequenceSelect = async (seqId: string) => {
    if (!isUIEnabled(isConnected)) return;

    // Strict validation: Must have all 6 lights ON to activate sequence
    if (!allOn) {
      Alert.alert(
        'All 6 Panels Required',
        `Automated sequences require all 6 character panels to be illuminated (${activeCount} of 6 currently active).\n\nPlease turn ON all 6 panels first.`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Turn All 6 ON', onPress: handleAllOn },
        ]
      );
      return;
    }

    // If already active, toggle off to standby
    if (activeSequence === seqId) {
      setActiveSequence(null);
      setPattern('0');
      try {
        await Promise.all([
          FirebaseService.kingcontrol.setSequence('0'),
          FirebaseService.kingcontrol.setPattern('0'),
          publish('tamizhAruvi/kingcontrol/sequence', '0'),
          publish('tamizhAruvi/kingcontrol/pattern', '0'),
        ]);
      } catch (e) {
        console.error('Failed to cancel sequence:', e);
      }
      return;
    }

    // Activating sequence:
    setActiveSequence(seqId);
    setPattern(null);

    try {
      await Promise.all([
        FirebaseService.kingcontrol.setSequence(seqId),
        FirebaseService.kingcontrol.setPattern('NONE'),
        publish('tamizhAruvi/kingcontrol/sequence', seqId),
      ]);
    } catch (error) {
      console.error('Failed to trigger sequence on King Control:', error);
    }
  };

  const handlePatternChange = async (newPattern: string) => {
    if (!isUIEnabled(isConnected)) return;

    // Strict validation: Must have all 6 lights ON to select pattern
    if (!allOn) {
      Alert.alert(
        'All 6 Panels Required',
        `Flash pattern effects require all 6 character panels to be illuminated (${activeCount} of 6 currently active).\n\nPlease turn ON all 6 panels first.`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Turn All 6 ON', onPress: handleAllOn },
        ]
      );
      return;
    }

    // Selecting a pattern unselects sequence mode
    setActiveSequence(null);
    setPattern(newPattern);

    try {
      await Promise.all([
        FirebaseService.kingcontrol.setSequence('0'),
        FirebaseService.kingcontrol.setPattern(newPattern),
        publish('tamizhAruvi/kingcontrol/sequence', '0'),
        publish('tamizhAruvi/kingcontrol/pattern', newPattern),
      ]);
    } catch (error) {
      console.error('Failed to update King Control pattern:', error);
    }
  };

  const renderSequenceCard = (seq: KingSequence) => {
    const isSelected = activeSequence === seq.id;
    const isLocked = !allOn;

    return (
      <TouchableOpacity
        key={seq.id}
        style={[
          styles.sequenceButton,
          isSelected ? styles.sequenceButtonActive : styles.sequenceButtonInactive,
          isLocked && styles.sequenceButtonLocked,
          !uiEnabled && styles.buttonDisabled,
        ]}
        onPress={() => handleSequenceSelect(seq.id)}
        disabled={!uiEnabled}
        activeOpacity={0.8}
      >
        <View style={styles.sequenceButtonHeader}>
          <Text style={styles.sequenceIcon}>{isLocked ? '🔒' : seq.icon}</Text>
          <View
            style={[
              styles.sequenceBadgePill,
              isSelected && styles.sequenceBadgePillActive,
              isLocked && styles.sequenceBadgePillLocked,
            ]}
          >
            <Text
              style={[
                styles.sequenceBadgeText,
                isSelected && styles.sequenceBadgeTextActive,
                isLocked && styles.sequenceBadgeTextLocked,
              ]}
            >
              {isLocked ? 'LOCKED' : seq.badge}
            </Text>
          </View>
        </View>

        <Text
          style={[
            styles.sequenceName,
            isSelected ? styles.sequenceNameActive : styles.sequenceNameInactive,
            isLocked && styles.sequenceNameLocked,
          ]}
          numberOfLines={1}
        >
          {seq.name}
        </Text>

        <Text
          style={[
            styles.sequenceOrder,
            isSelected ? styles.sequenceOrderActive : styles.sequenceOrderInactive,
            isLocked && styles.sequenceOrderLocked,
          ]}
          numberOfLines={2}
        >
          {seq.orderDescription}
        </Text>

        <View
          style={[
            styles.sequenceTimingBadge,
            isSelected && styles.sequenceTimingBadgeActive,
            isLocked && styles.sequenceTimingBadgeLocked,
          ]}
        >
          <Text
            style={[
              styles.sequenceTimingText,
              isSelected && styles.sequenceTimingTextActive,
              isLocked && styles.sequenceTimingTextLocked,
            ]}
          >
            10s / stage • 40s cycle
          </Text>
        </View>

        <View
          style={[
            styles.sequenceStatusTag,
            isSelected && styles.sequenceStatusTagActive,
            isLocked && styles.sequenceStatusTagLocked,
          ]}
        >
          <View
            style={[
              styles.sequenceStatusDot,
              { backgroundColor: isSelected ? '#ffffff' : isLocked ? '#cbd5e1' : '#94a3b8' },
            ]}
          />
          <Text
            style={[
              styles.sequenceStatusTagText,
              isSelected && styles.sequenceStatusTagTextActive,
              isLocked && styles.sequenceStatusTagTextLocked,
            ]}
            numberOfLines={1}
          >
            {isSelected ? 'RUNNING (LOOP)' : isLocked ? 'NEEDS ALL 6 ON' : 'TAP TO ACTIVATE'}
          </Text>
        </View>
      </TouchableOpacity>
    );
  };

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

        {/* Automated Stage Sequences Card (Guaranteed 2 Rows x 2 Columns Grid) */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <View style={styles.titleWithIcon}>
              <FontAwesome name="list-ol" size={16} color={GOLD} />
              <Text style={styles.cardTitle}>Automated Stage Sequences</Text>
            </View>
            <View
              style={[
                styles.sequenceHeaderBadge,
                activeSequence ? styles.sequenceHeaderBadgeActive : null,
                !allOn ? styles.sequenceHeaderBadgeLocked : null,
              ]}
            >
              <Text
                style={[
                  styles.sequenceHeaderBadgeText,
                  activeSequence ? styles.sequenceHeaderBadgeTextActive : null,
                  !allOn ? styles.sequenceHeaderBadgeTextLocked : null,
                ]}
              >
                {activeSequence
                  ? `ACTIVE: SEQ #${activeSequence}`
                  : !allOn
                  ? '🔒 LOCKED (REQUIRES ALL 6 ON)'
                  : '4 TIMED CUES (10s)'}
              </Text>
            </View>
          </View>
          <Text style={styles.cardSubtitle}>
            Continuous infinite looping. All 6 ESP32 boards cycle through 4 patterns (10s each, 40s cycle). All 6 panels must be ON.
          </Text>

          {/* Validation Warning & Shortcut Banner */}
          {!allOn && (
            <View style={styles.lockedWarningBox}>
              <View style={styles.lockedWarningIconWrap}>
                <FontAwesome name="lock" size={16} color="#d97706" />
              </View>
              <View style={styles.lockedWarningContent}>
                <Text style={styles.lockedWarningTitle}>Sequences Locked</Text>
                <Text style={styles.lockedWarningSub}>
                  Turn ON all 6 character panels ({activeCount}/6 lit) before activating automated sequences.
                </Text>
              </View>
              <TouchableOpacity
                style={styles.unlockQuickBtn}
                onPress={handleAllOn}
                activeOpacity={0.8}
                disabled={!uiEnabled || loading}
              >
                <Text style={styles.unlockQuickBtnText}>Turn All 6 ON</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* 2 Rows x 2 Columns Layout */}
          <View style={styles.sequenceGrid}>
            <View style={styles.sequenceRow}>
              {renderSequenceCard(KING_SEQUENCES[0])}
              {renderSequenceCard(KING_SEQUENCES[1])}
            </View>
            <View style={[styles.sequenceRow, { marginTop: 10 }]}>
              {renderSequenceCard(KING_SEQUENCES[2])}
              {renderSequenceCard(KING_SEQUENCES[3])}
            </View>
          </View>
        </View>

        {/* Flash Pattern Mode Card */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <View style={styles.titleWithIcon}>
              <FontAwesome name="magic" size={16} color={GOLD} />
              <Text style={styles.cardTitle}>Flash Pattern Mode</Text>
            </View>
            <Text
              style={[
                styles.cardHeaderBadge,
                !allOn ? styles.lockedBadgeText : null,
              ]}
            >
              {activeSequence
                ? 'UNSELECTED (SEQ RUNNING)'
                : !allOn
                ? '🔒 LOCKED'
                : 'FX ENGINE'}
            </Text>
          </View>

          {!allOn && (
            <View style={styles.lockedWarningBox}>
              <View style={styles.lockedWarningIconWrap}>
                <FontAwesome name="lock" size={16} color="#d97706" />
              </View>
              <View style={styles.lockedWarningContent}>
                <Text style={styles.lockedWarningTitle}>Patterns Locked</Text>
                <Text style={styles.lockedWarningSub}>
                  Patterns require all 6 panels to be ON ({activeCount}/6 lit).
                </Text>
              </View>
              <TouchableOpacity
                style={styles.unlockQuickBtn}
                onPress={handleAllOn}
                activeOpacity={0.8}
                disabled={!uiEnabled || loading}
              >
                <Text style={styles.unlockQuickBtnText}>Turn All 6 ON</Text>
              </TouchableOpacity>
            </View>
          )}

          {allOn && activeSequence ? (
            <View style={styles.sequenceActiveHintBox}>
              <FontAwesome name="info-circle" size={14} color="#b45309" />
              <Text style={styles.sequenceActiveHintText}>
                Sequence #{activeSequence} is currently running. Tap any pattern below to exit sequence mode and return to single pattern.
              </Text>
            </View>
          ) : null}

          <PatternPicker
            patterns={KING_PATTERNS}
            selectedPattern={pattern || ''}
            onSelectPattern={handlePatternChange}
            disabled={!uiEnabled || !allOn}
          />
        </View>

        {/* ESP32 Hardware Node Telemetry Card */}
        <MultiNodeTelemetryCard
          title="Node Telemetry & Network"
          nodes={kingPresence.nodes}
          totalNodes={TOTAL_LIGHTS}
          topicPrefix="tamizhAruvi/kingcontrol/light"
          extraRows={[
            {
              label: 'Mesh Link Status',
              value: isConnected ? 'ONLINE (Synced)' : 'DISCONNECTED',
              color: isConnected ? '#059669' : '#e11d48',
              bold: true,
            },
            {
              label: 'Active Panels (Lit)',
              value: `${activeCount} / ${TOTAL_LIGHTS} Panels`,
              bold: true,
            },
          ]}
        />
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

  // Automated Sequence Card Styles
  titleWithIcon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sequenceHeaderBadge: {
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  sequenceHeaderBadgeActive: {
    backgroundColor: '#fef3c7',
    borderColor: '#fde68a',
  },
  sequenceHeaderBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#64748b',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    letterSpacing: 0.5,
  },
  sequenceHeaderBadgeTextActive: {
    color: '#b45309',
  },
  sequenceGrid: {
    marginTop: 4,
  },
  sequenceRow: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
  },
  sequenceButton: {
    flex: 1,
    borderRadius: 14,
    padding: 11,
    borderWidth: 1.5,
    justifyContent: 'space-between',
    minHeight: 135,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  sequenceButtonActive: {
    backgroundColor: '#fffbeb',
    borderColor: '#f59e0b',
    shadowColor: '#f59e0b',
    shadowOpacity: 0.16,
    shadowRadius: 6,
    elevation: 3,
  },
  sequenceButtonInactive: {
    backgroundColor: '#ffffff',
    borderColor: '#e2e8f0',
  },
  sequenceButtonHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  sequenceIcon: {
    fontSize: 20,
  },
  sequenceBadgePill: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  sequenceBadgePillActive: {
    backgroundColor: '#fef3c7',
  },
  sequenceBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#64748b',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  sequenceBadgeTextActive: {
    color: '#b45309',
  },
  sequenceName: {
    fontSize: 13,
    fontWeight: '800',
    marginBottom: 3,
  },
  sequenceNameActive: {
    color: '#92400e',
  },
  sequenceNameInactive: {
    color: '#0f172a',
  },
  sequenceOrder: {
    fontSize: 10,
    lineHeight: 14,
    marginBottom: 6,
  },
  sequenceOrderActive: {
    color: '#b45309',
    fontWeight: '600',
  },
  sequenceOrderInactive: {
    color: '#64748b',
  },
  sequenceTimingBadge: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    alignSelf: 'flex-start',
    marginBottom: 6,
  },
  sequenceTimingBadgeActive: {
    backgroundColor: '#fef3c7',
  },
  sequenceTimingText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#64748b',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  sequenceTimingTextActive: {
    color: '#92400e',
  },
  sequenceStatusTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: '#f8fafc',
    alignSelf: 'stretch',
    justifyContent: 'center',
  },
  sequenceStatusTagActive: {
    backgroundColor: '#d97706',
  },
  sequenceStatusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  sequenceStatusTagText: {
    fontSize: 8.5,
    fontWeight: '800',
    color: '#64748b',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  sequenceStatusTagTextActive: {
    color: '#ffffff',
  },
  sequenceActiveHintBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    marginBottom: 6,
  },
  sequenceActiveHintText: {
    fontSize: 11,
    color: '#92400e',
    fontWeight: '600',
    flex: 1,
  },

  // Locked States & Warning Banners
  sequenceButtonLocked: {
    opacity: 0.7,
    backgroundColor: '#f8fafc',
    borderColor: '#e2e8f0',
  },
  sequenceBadgePillLocked: {
    backgroundColor: '#f1f5f9',
  },
  sequenceBadgeTextLocked: {
    color: '#94a3b8',
  },
  sequenceNameLocked: {
    color: '#64748b',
  },
  sequenceOrderLocked: {
    color: '#94a3b8',
  },
  sequenceTimingBadgeLocked: {
    backgroundColor: '#f1f5f9',
  },
  sequenceTimingTextLocked: {
    color: '#94a3b8',
  },
  sequenceStatusTagLocked: {
    backgroundColor: '#f1f5f9',
  },
  sequenceStatusTagTextLocked: {
    color: '#94a3b8',
  },
  sequenceHeaderBadgeLocked: {
    backgroundColor: '#fef3c7',
    borderWidth: 1,
    borderColor: '#fde68a',
  },
  sequenceHeaderBadgeTextLocked: {
    color: '#b45309',
    fontWeight: '800',
  },
  lockedBadgeText: {
    color: '#b45309',
    backgroundColor: '#fef3c7',
  },
  lockedWarningBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderRadius: 12,
    padding: 10,
    gap: 10,
    marginBottom: 12,
  },
  lockedWarningIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#fef3c7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockedWarningContent: {
    flex: 1,
  },
  lockedWarningTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#92400e',
    marginBottom: 2,
  },
  lockedWarningSub: {
    fontSize: 11,
    color: '#b45309',
    lineHeight: 15,
  },
  lockedSubText: {
    fontSize: 11,
    color: '#b45309',
    lineHeight: 15,
  },
  unlockQuickBtn: {
    backgroundColor: '#d97706',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  unlockQuickBtnText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
  },
});
