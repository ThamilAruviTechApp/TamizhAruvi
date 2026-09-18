import blccWs, { BlccWsStatus } from '@/src/services/blccWebSocket';
import { Theme } from '@/src/utils/theme';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

// ---- Config Data ----
export const PORTION_TYPES = [
  { id: 'MELODY', label: 'Melody / Vocal', desc: 'Smooth envelope-follow on vocal/mid band', color: '#10B981' },
  { id: 'BEAT', label: 'Beat Position', desc: 'Flashes on detected transients/onsets', color: '#F97316' },
  { id: 'FAST_BEAT', label: 'Fast Beat', desc: 'Tempo-locked rhythmic flashing for dense sections', color: '#EF4444' },
  { id: 'COMBINED', label: 'Combined', desc: 'Freq -> panel/color, amplitude -> brightness', color: '#8B5CF6' },
  { id: 'STATIC', label: 'Static / Manual', desc: 'Fixed look, no audio reactivity', color: '#6B7280' },
];

export const SEQUENCES = [
  { id: 'MULTIBAND', label: 'Multiband Pairs (Low/Mid/High)' },
  { id: 'VOCAL', label: 'Vocal Spotlight (Center glow)' },
  { id: 'VOCAL_CENTROID', label: 'Vocal Spotlight + Centroid' },
  { id: 'CENTROID', label: 'Spectral Centroid Sweep (Bass <-> Treble)' },
  { id: 'DYNAMICS', label: 'Dynamics (Build & Drop Waves)' },
  { id: 'ALL_PULSE', label: 'All-Together Pulse' },
  { id: 'DEPTH_SWEEP', label: 'Depth-Pair Sweep (Front/Mid/Back)' },
  { id: 'LR_ALTERNATE', label: 'Left <-> Right Alternate' },
  { id: 'CHASE', label: 'Chase (Perimeter)' },
  { id: 'BUILDING_PAIRS', label: 'Building Pairs (2 -> 4 -> 6)' },
  { id: 'LR_FILL', label: 'Left-to-Right Fill' },
  { id: 'EMBER', label: 'Ember (Breathing Wave)' },
  { id: 'BASELINE', label: 'Baseline / Idle' },
  { id: 'BLACKOUT', label: 'Blackout' },
];

export const DEFAULT_SEQUENCE: Record<string, string> = {
  MELODY: 'VOCAL',
  BEAT: 'ALL_PULSE',
  FAST_BEAT: 'DYNAMICS',
  COMBINED: 'MULTIBAND',
  STATIC: 'EMBER',
};

const STORAGE_KEY = '@backdrop_cue_events_v1';

const uid = () => Math.random().toString(36).slice(2, 10);

const mmss = (totalSeconds: number) => {
  const s = Math.max(0, Math.round(totalSeconds || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
};

/**
 * Validates and parses time inputs like "01:30" or "90"
 */
export const parseAndValidateTime = (
  text: string,
): { valid: boolean; seconds: number; error?: string } => {
  const clean = text.trim();
  if (!clean) {
    return { valid: false, seconds: 0, error: 'Start time cannot be empty.' };
  }

  if (clean.includes(':')) {
    const parts = clean.split(':');
    if (parts.length !== 2) {
      return { valid: false, seconds: 0, error: 'Format must be MM:SS (e.g. 1:30).' };
    }
    const min = parseInt(parts[0], 10);
    const sec = parseInt(parts[1], 10);

    if (isNaN(min) || isNaN(sec)) {
      return { valid: false, seconds: 0, error: 'Minutes and seconds must be valid numbers.' };
    }
    if (min < 0) {
      return { valid: false, seconds: 0, error: 'Minutes cannot be negative.' };
    }
    if (sec < 0 || sec > 59) {
      return { valid: false, seconds: 0, error: 'Seconds must be between 00 and 59.' };
    }
    return { valid: true, seconds: min * 60 + sec };
  }

  // Pure seconds entered
  const totalSec = parseInt(clean, 10);
  if (isNaN(totalSec) || totalSec < 0) {
    return { valid: false, seconds: 0, error: 'Please enter a valid non-negative time (e.g. 1:30 or 90).' };
  }
  return { valid: true, seconds: totalSec };
};

/**
 * Validates cue duration
 */
export const validateDuration = (
  val: string | number,
): { valid: boolean; duration: number; error?: string } => {
  const d = typeof val === 'number' ? val : parseInt(val.toString().trim(), 10);
  if (isNaN(d) || d <= 0) {
    return { valid: false, duration: 1, error: 'Duration must be at least 1 second.' };
  }
  if (d > 7200) {
    return { valid: false, duration: 7200, error: 'Duration cannot exceed 2 hours (7200s).' };
  }
  return { valid: true, duration: d };
};

interface Portion {
  id: string;
  label: string;
  startTime: number;
  duration: number;
  type: string;
  sequence: string;
}

interface CueEvent {
  id: string;
  name: string;
  portions: Portion[];
}

const newPortion = (startTime = 0): Portion => ({
  id: uid(),
  label: 'New portion',
  startTime,
  duration: 30,
  type: 'MELODY',
  sequence: DEFAULT_SEQUENCE['MELODY'],
});

const newEvent = (name: string): CueEvent => ({
  id: uid(),
  name,
  portions: [newPortion(0)],
});

const defaultEvents = (): CueEvent[] => [newEvent('Untitled Event')];

export default function BlccScreen() {
  const router = useRouter();
  const [events, setEvents] = useState<CueEvent[]>(defaultEvents());
  const [activeEventId, setActiveEventId] = useState<string>(events[0]?.id);
  const [activePortionId, setActivePortionId] = useState<string | null>(null);
  const [view, setView] = useState<'live' | 'author'>('live');
  const [wsStatus, setWsStatus] = useState<BlccWsStatus>(blccWs.getStatus());
  const [isPaused, setIsPaused] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);

  // Picker modals state
  const [pickerModal, setPickerModal] = useState<{
    visible: boolean;
    portionId: string;
    kind: 'type' | 'sequence';
  }>({ visible: false, portionId: '', kind: 'type' });

  // Subscribe to WebSocket status
  useEffect(() => {
    const unsub = blccWs.addStatusListener(setWsStatus);
    return () => unsub();
  }, []);

  // Load events from AsyncStorage
  useEffect(() => {
    async function loadEvents() {
      try {
        const saved = await AsyncStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setEvents(parsed);
            setActiveEventId(parsed[0].id);
          }
        }
      } catch (e) {
        console.warn('Failed to load BLCC events:', e);
      }
    }
    loadEvents();
  }, []);

  // Save events to AsyncStorage
  const saveEvents = async (newEvs: CueEvent[]) => {
    setEvents(newEvs);
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(newEvs));
    } catch (e) {
      console.warn('Failed to save BLCC events:', e);
    }
  };

  const activeEvent = events.find((e) => e.id === activeEventId) || events[0];

  // ---- WebSocket Actions ----
  const handleConnectWS = async () => {
    setIsConnecting(true);
    try {
      await blccWs.connect();
    } finally {
      setIsConnecting(false);
    }
  };

  const sendCommand = (payload: any) => {
    const sent = blccWs.send(payload);
    if (!sent) {
      Alert.alert(
        'Python Server Not Connected',
        `Could not reach Python server (${blccWs.getUrl()}). Please configure and connect in Settings.`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Settings', onPress: () => router.push('/settings' as any) },
        ],
      );
    }
  };

  // ---- Event Management ----
  const addEvent = () => {
    const ev = newEvent(`Event ${events.length + 1}`);
    const updated = [...events, ev];
    saveEvents(updated);
    setActiveEventId(ev.id);
  };

  const renameEvent = (id: string, name: string) => {
    const updated = events.map((e) => (e.id === id ? { ...e, name } : e));
    saveEvents(updated);
  };

  const deleteEvent = (id: string) => {
    Alert.alert('Delete Event', 'Delete this event and all its portions?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          const remaining = events.filter((e) => e.id !== id);
          const next = remaining.length ? remaining : defaultEvents();
          saveEvents(next);
          if (activeEventId === id) {
            setActiveEventId(next[0].id);
          }
        },
      },
    ]);
  };

  // ---- Portion Management ----
  const updatePortions = (portions: Portion[]) => {
    const updated = events.map((e) =>
      e.id === activeEvent.id ? { ...e, portions } : e,
    );
    saveEvents(updated);
  };

  const addPortion = () => {
    const last = activeEvent.portions[activeEvent.portions.length - 1];
    const start = last ? last.startTime + last.duration : 0;
    updatePortions([...activeEvent.portions, newPortion(start)]);
  };

  const updatePortion = (id: string, field: keyof Portion, value: any) => {
    updatePortions(
      activeEvent.portions.map((p) => {
        if (p.id !== id) return p;
        const next = { ...p, [field]: value };
        if (field === 'type') next.sequence = DEFAULT_SEQUENCE[value] || 'VOCAL';
        return next;
      }),
    );
  };

  const handleStartTimeBlur = (id: string, currentStartTime: number, text: string) => {
    const res = parseAndValidateTime(text);
    if (!res.valid) {
      Alert.alert('Invalid Start Time', res.error || 'Please enter time in MM:SS format (e.g. 01:30).');
      // Re-trigger update to reset display to valid time
      updatePortion(id, 'startTime', currentStartTime);
      return;
    }
    updatePortion(id, 'startTime', res.seconds);
  };

  const handleDurationBlur = (id: string, currentDuration: number, text: string) => {
    const res = validateDuration(text);
    if (!res.valid) {
      Alert.alert('Invalid Duration', res.error || 'Duration must be at least 1 second.');
      // Re-trigger update to reset display to valid duration
      updatePortion(id, 'duration', currentDuration);
      return;
    }
    updatePortion(id, 'duration', res.duration);
  };

  const deletePortion = (id: string) => {
    updatePortions(activeEvent.portions.filter((p) => p.id !== id));
  };

  const movePortion = (id: string, dir: number) => {
    const idx = activeEvent.portions.findIndex((p) => p.id === id);
    const swapWith = idx + dir;
    if (swapWith < 0 || swapWith >= activeEvent.portions.length) return;
    const arr = [...activeEvent.portions];
    [arr[idx], arr[swapWith]] = [arr[swapWith], arr[idx]];
    updatePortions(arr);
  };

  // ---- Showtime Live Triggers ----
  const startShow = () => {
    sendCommand({
      cmd: 'start_event',
      event: activeEvent.name,
    });
    setIsPaused(false);
  };

  const togglePause = () => {
    if (isPaused) {
      sendCommand({ cmd: 'resume_event' });
      setIsPaused(false);
    } else {
      sendCommand({ cmd: 'pause_event' });
      setIsPaused(true);
    }
  };

  const previewPortion = (portion: Portion) => {
    setActivePortionId(portion.id);
    sendCommand({
      cmd: 'preview_portion',
      event: activeEvent.name,
      sequence: portion.sequence,
      label: portion.label,
      start: portion.startTime,
    });
    setIsPaused(false);
  };

  const triggerPortion = (portion: Portion) => {
    setActivePortionId(portion.id);
    sendCommand({
      cmd: 'trigger_portion',
      event: activeEvent.name,
      portionId: portion.id,
      label: portion.label,
      type: portion.type,
      sequence: portion.sequence,
      duration: portion.duration,
    });
  };

  const triggerLiveFallback = () => {
    setActivePortionId('LIVE');
    sendCommand({ cmd: 'force_live_reactive' });
  };

  const blackout = () => {
    setActivePortionId(null);
    sendCommand({ cmd: 'blackout' });
  };

  const totalDuration = activeEvent.portions.reduce(
    (sum, p) => sum + p.duration,
    0,
  );

  const getTypeColor = (typeId: string) => {
    return PORTION_TYPES.find((t) => t.id === typeId)?.color || Theme.colors.gray;
  };

  const getStatusColor = () => {
    switch (wsStatus) {
      case 'connected':
        return Theme.colors.success;
      case 'connecting':
        return Theme.colors.warning;
      case 'error':
        return Theme.colors.error;
      default:
        return Theme.colors.textSecondary;
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={[]}>
      <StatusBar style="dark" />
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {/* Header Section */}
        <View style={styles.header}>
          <Text style={styles.title}>BLCC Controller</Text>
          <Text style={styles.subtitle}>
            Backdrop Lighting Cue & Song-Based Reactivity
          </Text>
        </View>

        {/* Python Server Status Card */}
        <View style={styles.card}>
          <View style={styles.statusRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View
                style={[
                  styles.statusIndicator,
                  { backgroundColor: getStatusColor() },
                ]}
              />
              <View>
                <Text style={styles.cardTitle}>Python Server</Text>
                <Text style={[styles.statusText, { color: getStatusColor() }]}>
                  {wsStatus.toUpperCase()}
                </Text>
              </View>
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              {wsStatus !== 'connected' && (
                <TouchableOpacity
                  style={styles.connectButton}
                  onPress={handleConnectWS}
                  disabled={isConnecting}
                >
                  {isConnecting ? (
                    <ActivityIndicator size="small" color={Theme.colors.white} />
                  ) : (
                    <Text style={styles.connectButtonText}>Connect</Text>
                  )}
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={styles.settingsButton}
                onPress={() => router.push('/settings' as any)}
                accessibilityLabel="Server Settings"
              >
                <FontAwesome name="cog" size={18} color={Theme.colors.textSecondary} />
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* View Mode Toggle (Authoring vs Live) */}
        <View style={styles.tabToggleContainer}>
          <TouchableOpacity
            style={[
              styles.tabToggleButton,
              view === 'live' && styles.tabToggleButtonActive,
            ]}
            onPress={() => setView('live')}
          >
            <Text
              style={[
                styles.tabToggleText,
                view === 'live' && styles.tabToggleTextActive,
              ]}
            >
              Live Showtime
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.tabToggleButton,
              view === 'author' && styles.tabToggleButtonActive,
            ]}
            onPress={() => setView('author')}
          >
            <Text
              style={[
                styles.tabToggleText,
                view === 'author' && styles.tabToggleTextActive,
              ]}
            >
              Authoring Cues
            </Text>
          </TouchableOpacity>
        </View>

        {/* Event Tabs Card */}
        <View style={styles.eventTabsContainer}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.eventTabsScroll}
          >
            {events.map((ev) => {
              const isSelected = ev.id === activeEventId;
              return (
                <TouchableOpacity
                  key={ev.id}
                  style={[
                    styles.eventPill,
                    isSelected && styles.eventPillActive,
                  ]}
                  onPress={() => {
                    setActiveEventId(ev.id);
                    setActivePortionId(null);
                  }}
                >
                  <Text
                    style={[
                      styles.eventPillText,
                      isSelected && styles.eventPillTextActive,
                    ]}
                  >
                    {ev.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
            <TouchableOpacity style={styles.addEventPill} onPress={addEvent}>
              <FontAwesome name="plus" size={12} color={Theme.colors.primary} />
              <Text style={styles.addEventText}>New Event</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>

        {/* ======================= LIVE SHOWTIME VIEW ======================= */}
        {view === 'live' && (
          <View style={styles.sectionContainer}>
            {/* Action Bar Card */}
            <View style={styles.card}>
              <View style={styles.cardHeaderRow}>
                <View>
                  <Text style={styles.cardSectionTitle}>{activeEvent.name}</Text>
                  <Text style={styles.cardSubtitle}>
                    Total Show Duration: {mmss(totalDuration)}
                  </Text>
                </View>
              </View>

              <View style={styles.actionsGrid}>
                {/* Start Show */}
                <TouchableOpacity
                  style={[styles.actionBtn, { backgroundColor: Theme.colors.success }]}
                  onPress={startShow}
                  activeOpacity={0.8}
                >
                  <FontAwesome name="play" size={14} color="#fff" />
                  <Text style={styles.actionBtnText}>Start Show</Text>
                </TouchableOpacity>

                {/* Pause / Resume */}
                <TouchableOpacity
                  style={[styles.actionBtn, { backgroundColor: Theme.colors.warning }]}
                  onPress={togglePause}
                  activeOpacity={0.8}
                >
                  <FontAwesome
                    name={isPaused ? 'play' : 'pause'}
                    size={14}
                    color="#fff"
                  />
                  <Text style={styles.actionBtnText}>
                    {isPaused ? 'Resume' : 'Pause'}
                  </Text>
                </TouchableOpacity>

                {/* Force Live-Reactive */}
                <TouchableOpacity
                  style={[
                    styles.actionBtn,
                    {
                      backgroundColor:
                        activePortionId === 'LIVE'
                          ? Theme.colors.primaryDark
                          : Theme.colors.primary,
                    },
                  ]}
                  onPress={triggerLiveFallback}
                  activeOpacity={0.8}
                >
                  <FontAwesome name="bolt" size={14} color="#fff" />
                  <Text style={styles.actionBtnText}>Live Reactive</Text>
                </TouchableOpacity>

                {/* Blackout */}
                <TouchableOpacity
                  style={[styles.actionBtn, { backgroundColor: Theme.colors.danger }]}
                  onPress={blackout}
                  activeOpacity={0.8}
                >
                  <FontAwesome name="power-off" size={14} color="#fff" />
                  <Text style={styles.actionBtnText}>Blackout</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Cue Cards Section */}
            <Text style={styles.subheading}>Show Cues (Tap to Trigger)</Text>
            {activeEvent.portions.map((p) => {
              const isActive = activePortionId === p.id;
              const typeColor = getTypeColor(p.type);
              return (
                <TouchableOpacity
                  key={p.id}
                  style={[
                    styles.cueCard,
                    { borderLeftColor: typeColor },
                    isActive && styles.cueCardActive,
                  ]}
                  onPress={() => triggerPortion(p)}
                  activeOpacity={0.7}
                >
                  <View style={styles.cueLeft}>
                    <View
                      style={[
                        styles.cueIconCircle,
                        { backgroundColor: isActive ? Theme.colors.primary : Theme.colors.surfaceSecondary },
                      ]}
                    >
                      <FontAwesome
                        name="play"
                        size={12}
                        color={isActive ? '#fff' : Theme.colors.primary}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cueTitle}>{p.label}</Text>
                      <Text style={styles.cueSubtitle}>
                        {mmss(p.startTime)} - {mmss(p.startTime + p.duration)} ({p.duration}s) â€¢{' '}
                        {PORTION_TYPES.find((t) => t.id === p.type)?.label} â€¢{' '}
                        {SEQUENCES.find((s) => s.id === p.sequence)?.label}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.cueRight}>
                    <TouchableOpacity
                      style={styles.auditionButton}
                      onPress={() => previewPortion(p)}
                    >
                      <Text style={styles.auditionButtonText}>
                        Audition @ {mmss(p.startTime)}
                      </Text>
                    </TouchableOpacity>
                    {isActive && (
                      <View style={styles.activeTag}>
                        <Text style={styles.activeTagText}>ACTIVE</Text>
                      </View>
                    )}
                  </View>
                </TouchableOpacity>
              );
            })}

            {activeEvent.portions.length === 0 && (
              <View style={styles.card}>
                <Text style={styles.emptyMessage}>
                  No cue portions yet. Switch to the Authoring tab to add cues!
                </Text>
              </View>
            )}
          </View>
        )}

        {/* ======================= AUTHORING VIEW ======================= */}
        {view === 'author' && (
          <View style={styles.sectionContainer}>
            {/* Event Header Config Card */}
            <View style={styles.card}>
              <View style={styles.eventRenameRow}>
                <View style={{ flex: 1, marginRight: 12 }}>
                  <Text style={styles.inputLabel}>Event Name</Text>
                  <TextInput
                    style={styles.eventNameInput}
                    value={activeEvent.name}
                    onChangeText={(val) => renameEvent(activeEvent.id, val)}
                    placeholder="Event Name"
                    placeholderTextColor={Theme.colors.textSecondary}
                  />
                </View>
                <View style={{ alignItems: 'flex-end', gap: 6 }}>
                  <Text style={styles.durationSummaryText}>
                    Total: {mmss(totalDuration)}
                  </Text>
                  <TouchableOpacity
                    style={styles.deleteEventButton}
                    onPress={() => deleteEvent(activeEvent.id)}
                  >
                    <Text style={styles.deleteEventButtonText}>Delete Event</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>

            {/* Portions Editor List */}
            {activeEvent.portions.map((p, idx) => {
              const typeColor = getTypeColor(p.type);
              return (
                <View
                  key={p.id}
                  style={[
                    styles.card,
                    styles.portionCard,
                    { borderLeftColor: typeColor },
                  ]}
                >
                  {/* Top Label & Actions */}
                  <View style={styles.portionHeaderRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.inputLabel}>Portion Label</Text>
                      <TextInput
                        style={styles.lightTextInput}
                        value={p.label}
                        onChangeText={(val) => updatePortion(p.id, 'label', val)}
                        placeholder="e.g. Intro / Chorus"
                        placeholderTextColor={Theme.colors.textSecondary}
                      />
                    </View>

                    {/* Move up / down & delete */}
                    <View style={styles.portionOrderActions}>
                      <TouchableOpacity
                        style={[
                          styles.orderActionButton,
                          idx === 0 && styles.buttonDisabled,
                        ]}
                        onPress={() => movePortion(p.id, -1)}
                        disabled={idx === 0}
                      >
                        <FontAwesome
                          name="arrow-up"
                          size={12}
                          color={Theme.colors.text}
                        />
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[
                          styles.orderActionButton,
                          idx === activeEvent.portions.length - 1 &&
                            styles.buttonDisabled,
                        ]}
                        onPress={() => movePortion(p.id, 1)}
                        disabled={idx === activeEvent.portions.length - 1}
                      >
                        <FontAwesome
                          name="arrow-down"
                          size={12}
                          color={Theme.colors.text}
                        />
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.deletePortionButton}
                        onPress={() => deletePortion(p.id)}
                      >
                        <FontAwesome
                          name="trash"
                          size={12}
                          color={Theme.colors.danger}
                        />
                      </TouchableOpacity>
                    </View>
                  </View>

                  {/* Timing row with validations */}
                  <View style={styles.twoColumnRow}>
                    <View style={{ flex: 1 }}>
                      <View style={styles.labelWithHint}>
                        <Text style={styles.inputLabel}>Start Time</Text>
                        <Text style={styles.hintText}>MM:SS (e.g. 01:30)</Text>
                      </View>
                      <TextInput
                        style={styles.lightTextInput}
                        defaultValue={mmss(p.startTime)}
                        onEndEditing={(e) =>
                          handleStartTimeBlur(p.id, p.startTime, e.nativeEvent.text)
                        }
                        placeholder="0:00"
                        placeholderTextColor={Theme.colors.textSecondary}
                        autoCapitalize="none"
                        autoCorrect={false}
                      />
                    </View>

                    <View style={{ flex: 1 }}>
                      <View style={styles.labelWithHint}>
                        <Text style={styles.inputLabel}>Duration</Text>
                        <Text style={styles.hintText}>Seconds (â‰¥ 1s)</Text>
                      </View>
                      <TextInput
                        style={styles.lightTextInput}
                        keyboardType="numeric"
                        defaultValue={p.duration.toString()}
                        onEndEditing={(e) =>
                          handleDurationBlur(p.id, p.duration, e.nativeEvent.text)
                        }
                        placeholder="30"
                        placeholderTextColor={Theme.colors.textSecondary}
                      />
                    </View>
                  </View>

                  {/* Dropdowns row */}
                  <View style={styles.twoColumnRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.inputLabel}>Reactivity Type</Text>
                      <TouchableOpacity
                        style={styles.dropdownSelector}
                        onPress={() =>
                          setPickerModal({
                            visible: true,
                            portionId: p.id,
                            kind: 'type',
                          })
                        }
                      >
                        <Text style={styles.dropdownSelectorText} numberOfLines={1}>
                          {PORTION_TYPES.find((t) => t.id === p.type)?.label}
                        </Text>
                        <FontAwesome
                          name="chevron-down"
                          size={12}
                          color={Theme.colors.textSecondary}
                        />
                      </TouchableOpacity>
                    </View>

                    <View style={{ flex: 1 }}>
                      <Text style={styles.inputLabel}>Sequence</Text>
                      <TouchableOpacity
                        style={styles.dropdownSelector}
                        onPress={() =>
                          setPickerModal({
                            visible: true,
                            portionId: p.id,
                            kind: 'sequence',
                          })
                        }
                      >
                        <Text style={styles.dropdownSelectorText} numberOfLines={1}>
                          {SEQUENCES.find((s) => s.id === p.sequence)?.label}
                        </Text>
                        <FontAwesome
                          name="chevron-down"
                          size={12}
                          color={Theme.colors.textSecondary}
                        />
                      </TouchableOpacity>
                    </View>
                  </View>

                  {/* Type description helper text */}
                  <Text style={styles.typeDescriptionText}>
                    ðŸ’¡ {PORTION_TYPES.find((t) => t.id === p.type)?.desc}
                  </Text>
                </View>
              );
            })}

            {/* Add Portion Button */}
            <TouchableOpacity style={styles.addPortionBtn} onPress={addPortion}>
              <FontAwesome name="plus" size={14} color={Theme.colors.white} />
              <Text style={styles.addPortionBtnText}>Add Cue Portion</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Footer info */}
        <View style={styles.footerContainer}>
          <Text style={styles.footerText}>
            Server Target: {blccWs.getUrl()}
          </Text>
          <Text style={styles.footerSubText}>
            Commands: trigger_portion, start_event, force_live_reactive, blackout
          </Text>
        </View>
      </ScrollView>

      {/* Light Picker Modal */}
      <Modal
        visible={pickerModal.visible}
        transparent
        animationType="fade"
        onRequestClose={() =>
          setPickerModal({ visible: false, portionId: '', kind: 'type' })
        }
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalTitle}>
                {pickerModal.kind === 'type'
                  ? 'Select Reactivity Type'
                  : 'Select Lighting Sequence'}
              </Text>
              <TouchableOpacity
                onPress={() =>
                  setPickerModal({ visible: false, portionId: '', kind: 'type' })
                }
              >
                <FontAwesome name="times" size={18} color={Theme.colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 360 }}>
              {pickerModal.kind === 'type'
                ? PORTION_TYPES.map((t) => (
                    <TouchableOpacity
                      key={t.id}
                      style={styles.modalOptionRow}
                      onPress={() => {
                        updatePortion(pickerModal.portionId, 'type', t.id);
                        setPickerModal({
                          visible: false,
                          portionId: '',
                          kind: 'type',
                        });
                      }}
                    >
                      <View
                        style={[
                          styles.modalTypeIndicator,
                          { backgroundColor: t.color },
                        ]}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.modalOptionTitle}>{t.label}</Text>
                        <Text style={styles.modalOptionDesc}>{t.desc}</Text>
                      </View>
                    </TouchableOpacity>
                  ))
                : SEQUENCES.map((s) => (
                    <TouchableOpacity
                      key={s.id}
                      style={styles.modalOptionRow}
                      onPress={() => {
                        updatePortion(pickerModal.portionId, 'sequence', s.id);
                        setPickerModal({
                          visible: false,
                          portionId: '',
                          kind: 'sequence',
                        });
                      }}
                    >
                      <Text style={styles.modalOptionTitle}>{s.label}</Text>
                    </TouchableOpacity>
                  ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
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
    paddingBottom:
      Platform.OS === 'android' ? Theme.spacing['4xl'] : Theme.spacing['2xl'],
  },

  // Header
  header: {
    alignItems: 'center',
    marginBottom: Theme.spacing.md,
  },
  title: {
    fontSize: Theme.fonts.size.title,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.primary,
    textAlign: 'center',
    marginBottom: Theme.spacing.xs,
  },
  subtitle: {
    fontSize: Theme.fonts.size.sm,
    color: Theme.colors.textSecondary,
    textAlign: 'center',
    marginBottom: Theme.spacing.sm,
  },

  // Standard Card Style (Consistent with App)
  card: {
    backgroundColor: Theme.colors.white,
    borderRadius: Theme.borderRadius.lg,
    padding: Theme.spacing.md,
    marginBottom: Theme.spacing.md,
    ...Theme.shadows.md,
  },
  cardTitle: {
    fontSize: Theme.fonts.size.md,
    fontWeight: Theme.fonts.weight.semibold,
    color: Theme.colors.text,
  },
  cardSectionTitle: {
    fontSize: Theme.fonts.size.lg,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.text,
    marginBottom: 2,
  },
  cardSubtitle: {
    fontSize: Theme.fonts.size.xs,
    color: Theme.colors.textSecondary,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Theme.spacing.md,
  },

  // Status Row in Card
  statusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  statusIndicator: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  statusText: {
    fontSize: Theme.fonts.size.xs,
    fontWeight: Theme.fonts.weight.bold,
    marginTop: 2,
  },
  connectButton: {
    backgroundColor: Theme.colors.success,
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: Theme.borderRadius.full,
  },
  connectButtonText: {
    color: Theme.colors.white,
    fontSize: Theme.fonts.size.xs,
    fontWeight: Theme.fonts.weight.bold,
  },
  settingsButton: {
    padding: 8,
    borderRadius: Theme.borderRadius.md,
    backgroundColor: Theme.colors.surfaceSecondary,
  },

  // View Mode Segmented Control (Light UI)
  tabToggleContainer: {
    flexDirection: 'row',
    backgroundColor: Theme.colors.surfaceSecondary,
    borderRadius: Theme.borderRadius.lg,
    padding: 4,
    marginBottom: Theme.spacing.md,
    gap: 4,
  },
  tabToggleButton: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: Theme.borderRadius.md,
  },
  tabToggleButtonActive: {
    backgroundColor: Theme.colors.white,
    ...Theme.shadows.sm,
  },
  tabToggleText: {
    color: Theme.colors.textSecondary,
    fontSize: Theme.fonts.size.sm,
    fontWeight: Theme.fonts.weight.semibold,
  },
  tabToggleTextActive: {
    color: Theme.colors.primary,
  },

  // Event Pills Navigation
  eventTabsContainer: {
    marginBottom: Theme.spacing.md,
  },
  eventTabsScroll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  eventPill: {
    backgroundColor: Theme.colors.white,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Theme.borderRadius.full,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    ...Theme.shadows.sm,
  },
  eventPillActive: {
    backgroundColor: Theme.colors.primary,
    borderColor: Theme.colors.primary,
  },
  eventPillText: {
    color: Theme.colors.text,
    fontSize: Theme.fonts.size.xs,
    fontWeight: Theme.fonts.weight.medium,
  },
  eventPillTextActive: {
    color: Theme.colors.white,
    fontWeight: Theme.fonts.weight.bold,
  },
  addEventPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Theme.colors.surfaceSecondary,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Theme.borderRadius.full,
    borderWidth: 1,
    borderColor: Theme.colors.border,
  },
  addEventText: {
    color: Theme.colors.primary,
    fontSize: Theme.fonts.size.xs,
    fontWeight: Theme.fonts.weight.semibold,
  },

  // Section
  sectionContainer: {
    gap: Theme.spacing.sm,
  },
  subheading: {
    fontSize: Theme.fonts.size.md,
    fontWeight: Theme.fonts.weight.semibold,
    color: Theme.colors.text,
    marginTop: Theme.spacing.xs,
    marginBottom: Theme.spacing.xs,
  },

  // Showtime Live Actions Grid
  actionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  actionBtn: {
    flex: 1,
    minWidth: '46%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: Theme.borderRadius.md,
    ...Theme.shadows.sm,
  },
  actionBtnText: {
    color: Theme.colors.white,
    fontSize: Theme.fonts.size.sm,
    fontWeight: Theme.fonts.weight.bold,
  },

  // Cue Cards (Light Theme)
  cueCard: {
    backgroundColor: Theme.colors.white,
    borderRadius: Theme.borderRadius.md,
    padding: Theme.spacing.md,
    borderLeftWidth: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: Theme.spacing.sm,
    ...Theme.shadows.sm,
  },
  cueCardActive: {
    backgroundColor: '#EEF2FF', // Soft indigo highlight
    borderWidth: 1,
    borderColor: Theme.colors.primary,
  },
  cueLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  cueIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cueTitle: {
    fontSize: Theme.fonts.size.md,
    fontWeight: Theme.fonts.weight.semibold,
    color: Theme.colors.text,
  },
  cueSubtitle: {
    fontSize: Theme.fonts.size.xs,
    color: Theme.colors.textSecondary,
    marginTop: 2,
  },
  cueRight: {
    alignItems: 'flex-end',
    gap: 6,
  },
  auditionButton: {
    backgroundColor: Theme.colors.surfaceSecondary,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: Theme.borderRadius.sm,
    borderWidth: 1,
    borderColor: Theme.colors.border,
  },
  auditionButtonText: {
    color: Theme.colors.primary,
    fontSize: 10,
    fontWeight: Theme.fonts.weight.bold,
  },
  activeTag: {
    backgroundColor: Theme.colors.primary,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  activeTagText: {
    color: Theme.colors.white,
    fontSize: 9,
    fontWeight: Theme.fonts.weight.bold,
    letterSpacing: 0.5,
  },

  // Authoring View Inputs
  eventRenameRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  eventNameInput: {
    fontSize: Theme.fonts.size.lg,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.text,
    borderBottomWidth: 1,
    borderBottomColor: Theme.colors.border,
    paddingVertical: 4,
  },
  durationSummaryText: {
    fontSize: Theme.fonts.size.xs,
    color: Theme.colors.textSecondary,
    fontWeight: Theme.fonts.weight.medium,
  },
  deleteEventButton: {
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Theme.borderRadius.sm,
  },
  deleteEventButtonText: {
    color: Theme.colors.danger,
    fontSize: 10,
    fontWeight: Theme.fonts.weight.bold,
  },

  // Portion Cards (Authoring)
  portionCard: {
    borderLeftWidth: 4,
    gap: 10,
  },
  portionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  portionOrderActions: {
    flexDirection: 'row',
    gap: 4,
  },
  orderActionButton: {
    backgroundColor: Theme.colors.surfaceSecondary,
    width: 30,
    height: 30,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Theme.colors.border,
  },
  deletePortionButton: {
    backgroundColor: '#FEE2E2',
    width: 30,
    height: 30,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonDisabled: {
    opacity: 0.35,
  },
  twoColumnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  labelWithHint: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  inputLabel: {
    fontSize: 11,
    fontWeight: Theme.fonts.weight.semibold,
    color: Theme.colors.textSecondary,
    marginBottom: 4,
  },
  hintText: {
    fontSize: 10,
    color: Theme.colors.textSecondary,
  },
  lightTextInput: {
    backgroundColor: Theme.colors.surfaceSecondary,
    borderRadius: Theme.borderRadius.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
    color: Theme.colors.text,
    fontSize: Theme.fonts.size.sm,
    borderWidth: 1,
    borderColor: Theme.colors.border,
  },
  dropdownSelector: {
    backgroundColor: Theme.colors.surfaceSecondary,
    borderRadius: Theme.borderRadius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  dropdownSelectorText: {
    color: Theme.colors.text,
    fontSize: Theme.fonts.size.xs,
    fontWeight: Theme.fonts.weight.medium,
    flex: 1,
  },
  typeDescriptionText: {
    fontSize: 11,
    color: Theme.colors.textSecondary,
    marginTop: 2,
  },
  addPortionBtn: {
    backgroundColor: Theme.colors.primary,
    borderRadius: Theme.borderRadius.md,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    ...Theme.shadows.sm,
  },
  addPortionBtnText: {
    color: Theme.colors.white,
    fontSize: Theme.fonts.size.sm,
    fontWeight: Theme.fonts.weight.bold,
  },

  // Empty state
  emptyMessage: {
    color: Theme.colors.textSecondary,
    fontSize: Theme.fonts.size.sm,
    textAlign: 'center',
    paddingVertical: Theme.spacing.md,
  },

  // Footer
  footerContainer: {
    marginTop: Theme.spacing.lg,
    alignItems: 'center',
    gap: 4,
  },
  footerText: {
    fontSize: 11,
    color: Theme.colors.textSecondary,
  },
  footerSubText: {
    fontSize: 10,
    color: Theme.colors.textSecondary,
    textAlign: 'center',
  },

  // Modal (Light UI)
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: Theme.spacing.lg,
  },
  modalCard: {
    backgroundColor: Theme.colors.white,
    borderRadius: Theme.borderRadius.lg,
    padding: Theme.spacing.lg,
    ...Theme.shadows.lg,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Theme.spacing.md,
  },
  modalTitle: {
    fontSize: Theme.fonts.size.md,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.text,
  },
  modalOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Theme.colors.border,
    gap: 12,
  },
  modalTypeIndicator: {
    width: 6,
    height: 32,
    borderRadius: 3,
  },
  modalOptionTitle: {
    fontSize: Theme.fonts.size.sm,
    fontWeight: Theme.fonts.weight.semibold,
    color: Theme.colors.text,
  },
  modalOptionDesc: {
    fontSize: 11,
    color: Theme.colors.textSecondary,
    marginTop: 2,
  },
});
