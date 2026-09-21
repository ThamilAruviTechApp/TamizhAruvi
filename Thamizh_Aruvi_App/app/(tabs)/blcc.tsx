import blccWs, { BlccWsStatus } from "@/src/services/blccWebSocket";
import {
  BLCCConfig,
  BLCCConfigStorage,
  CueEvent,
  Portion,
  Track,
  defaultEvents,
  newEvent,
  newPortion,
  sanitizeAudioPath,
  uid,
} from "@/src/services/blccConfigStorage";
import { Theme } from "@/src/utils/theme";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef, useState } from "react";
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
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

// ──────────────────────────────────────────────────────────────
// Config Data
// ──────────────────────────────────────────────────────────────

export const PORTION_TYPES = [
  {
    id: "MELODY",
    label: "Melody / Vocal",
    desc: "Smooth envelope-follow on vocal/mid band",
    color: "#10B981",
  },
  {
    id: "BEAT",
    label: "Beat Position",
    desc: "Flashes on detected transients/onsets",
    color: "#F97316",
  },
  {
    id: "FAST_BEAT",
    label: "Fast Beat",
    desc: "Tempo-locked rhythmic flashing for dense sections",
    color: "#EF4444",
  },
  {
    id: "COMBINED",
    label: "Combined",
    desc: "Freq -> panel/color, amplitude -> brightness",
    color: "#8B5CF6",
  },
  {
    id: "STATIC",
    label: "Static / Manual",
    desc: "Fixed look, no audio reactivity",
    color: "#6B7280",
  },
];

export const SEQUENCES = [
  { id: "BASELINE", label: "Baseline / Idle" },
  { id: "BLACKOUT", label: "Blackout (hard)" },
  { id: "DEPTH_SWEEP", label: "Depth-Pair Sweep" },
  { id: "LR_ALTERNATE", label: "Left <-> Right Alternate" },
  { id: "CHASE", label: "Chase" },
  { id: "ALL_PULSE", label: "All-Together Pulse" },
  { id: "MULTIBAND", label: "Multiband Pairs" },
  { id: "EMBER", label: "Ember (soft dialogue)" },
  { id: "DYNAMICS", label: "Dynamics (build/drop)" },
  { id: "CENTROID", label: "Spectral Centroid Sweep" },
  { id: "VOCAL", label: "Vocal Spotlight" },
  { id: "VOCAL_CENTROID", label: "Vocal Spotlight + Centroid" },
  { id: "BUILDING_PAIRS", label: "Building Pairs (2->4->6)" },
  { id: "LR_FILL", label: "Left-to-Right Fill" },
];

export const DEFAULT_SEQUENCE: Record<string, string> = {
  MELODY: "VOCAL",
  BEAT: "CHASE",
  FAST_BEAT: "BUILDING_PAIRS",
  COMBINED: "MULTIBAND",
  STATIC: "BASELINE",
};

// ──────────────────────────────────────────────────────────────
// Helpers
// ──────────────────────────────────────────────────────────────

const mmss = (totalSeconds: number) => {
  const s = Math.max(0, Math.round(totalSeconds || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, "0")}`;
};

/**
 * Validates and parses time inputs like "01:30" or "90"
 */
export const parseAndValidateTime = (
  text: string,
): { valid: boolean; seconds: number; error?: string } => {
  const clean = text.trim();
  if (!clean) {
    return { valid: false, seconds: 0, error: "Start time cannot be empty." };
  }

  if (clean.includes(":")) {
    const parts = clean.split(":");
    if (parts.length !== 2) {
      return {
        valid: false,
        seconds: 0,
        error: "Format must be MM:SS (e.g. 1:30).",
      };
    }
    const min = parseInt(parts[0], 10);
    const sec = parseInt(parts[1], 10);

    if (isNaN(min) || isNaN(sec)) {
      return {
        valid: false,
        seconds: 0,
        error: "Minutes and seconds must be valid numbers.",
      };
    }
    if (min < 0) {
      return { valid: false, seconds: 0, error: "Minutes cannot be negative." };
    }
    if (sec < 0 || sec > 59) {
      return {
        valid: false,
        seconds: 0,
        error: "Seconds must be between 00 and 59.",
      };
    }
    return { valid: true, seconds: min * 60 + sec };
  }

  // Pure seconds entered
  const totalSec = parseInt(clean, 10);
  if (isNaN(totalSec) || totalSec < 0) {
    return {
      valid: false,
      seconds: 0,
      error: "Please enter a valid non-negative time (e.g. 1:30 or 90).",
    };
  }
  return { valid: true, seconds: totalSec };
};

/**
 * Validates cue duration
 */
export const validateDuration = (
  val: string | number,
): { valid: boolean; duration: number; error?: string } => {
  const d = typeof val === "number" ? val : parseInt(val.toString().trim(), 10);
  if (isNaN(d) || d <= 0) {
    return {
      valid: false,
      duration: 1,
      error: "Duration must be at least 1 second.",
    };
  }
  if (d > 7200) {
    return {
      valid: false,
      duration: 7200,
      error: "Duration cannot exceed 2 hours (7200s).",
    };
  }
  return { valid: true, duration: d };
};

// ──────────────────────────────────────────────────────────────
// Component
// ──────────────────────────────────────────────────────────────

export default function BlccScreen() {
  const router = useRouter();

  // ---- Core State ----
  const [events, setEvents] = useState<CueEvent[]>(defaultEvents());
  const [activeEventId, setActiveEventId] = useState<string>(events[0]?.id);
  const [activePortionId, setActivePortionId] = useState<string | null>(null);
  const [view, setView] = useState<"live" | "author" | "patterns">("live");
  const [activeManualSequence, setActiveManualSequence] = useState<
    string | null
  >(null);

  // ---- WebSocket State ----
  const [wsStatus, setWsStatus] = useState<BlccWsStatus>(blccWs.getStatus());
  const [isConnecting, setIsConnecting] = useState(false);

  // ---- Auto-Advance / Showtime State ----
  const [autoPlay, setAutoPlay] = useState(false);
  const [showStartTime, setShowStartTime] = useState<number | null>(null);
  const [pausedElapsed, setPausedElapsed] = useState(0);
  const [elapsed, setElapsed] = useState(0);

  // ---- Track Loading State ----
  const [trackStatus, setTrackStatus] = useState<
    "none" | "loading" | "ready" | "error"
  >("none");
  const [trackInfo, setTrackInfo] = useState<any>(null);

  // ---- Picker Modal State ----
  const [pickerModal, setPickerModal] = useState<{
    visible: boolean;
    portionId: string;
    kind: "type" | "sequence";
  }>({ visible: false, portionId: "", kind: "type" });

  // ---- Add Event Modal State ----
  const [addEventModalVisible, setAddEventModalVisible] = useState(false);
  const [newEventName, setNewEventName] = useState("");
  const [newEventType, setNewEventType] = useState<"plain" | "grouped">(
    "plain",
  );
  const [newEventAudioPath, setNewEventAudioPath] = useState("");

  // ---- Add Song Modal State ----
  const [addSongModalVisible, setAddSongModalVisible] = useState(false);
  const [newSongName, setNewSongName] = useState("");
  const [newSongAudioPath, setNewSongAudioPath] = useState("");

  // ---- Active Playing Context (protects against accidental song switching during showtime) ----
  const [playingEventId, setPlayingEventId] = useState<string | null>(null);
  const [playingTrackId, setPlayingTrackId] = useState<string | null>(null);

  // ---- Server Operating Mode State (Normal vs Stream) ----
  const [serverMode, setServerMode] = useState<"normal" | "stream">("normal");
  const [modeConfirmVisible, setModeConfirmVisible] = useState(false);
  const [pendingTargetMode, setPendingTargetMode] = useState<
    "normal" | "stream"
  >("stream");

  // ---- Raw JSON Config & File Modal State ----
  const [rawJsonModalVisible, setRawJsonModalVisible] = useState(false);
  const [rawJsonText, setRawJsonText] = useState("");
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [isCopied, setIsCopied] = useState(false);

  // ---- Refs ----
  const activePortionIdRef = useRef(activePortionId);
  activePortionIdRef.current = activePortionId;
  const pendingAutoStartTrackRef = useRef<string | null>(null);

  // ──────────────────────────────────────────────────────────
  // Derived State
  // ──────────────────────────────────────────────────────────

  const activeEvent = events.find((e) => e.id === activeEventId) || events[0];

  // For grouped events, portions come from the currently-selected track;
  // for plain events, they come from the event itself.
  const activeTrack = activeEvent.tracks
    ? activeEvent.tracks.find((t) => t.id === activeEvent.activeTrackId) || null
    : null;
  const activePortions: Portion[] = activeEvent.tracks
    ? activeTrack?.portions || []
    : activeEvent.portions;

  const totalDuration = activePortions.reduce((sum, p) => sum + p.duration, 0);

  // Playing context helpers
  const isShowActive = autoPlay || pausedElapsed > 0;
  const playingEvent =
    events.find((e) => e.id === playingEventId) || activeEvent;
  const playingTrack = playingEvent.tracks
    ? playingEvent.tracks.find((t) => t.id === playingTrackId) || null
    : null;

  // Detects if user selected a different song while a song is currently running or paused
  const isAnotherTrackPlaying = Boolean(
    isShowActive &&
    playingTrackId !== null &&
    activeTrack !== null &&
    playingTrackId !== activeTrack.id,
  );

  // Running portions for audio sync: even if the user browses other tracks, the timer keeps
  // driving lighting cues for the currently playing track
  const runningPortions: Portion[] =
    isShowActive && playingTrackId && playingTrack
      ? playingTrack.portions
      : activePortions;

  // ──────────────────────────────────────────────────────────
  // Effects
  // ──────────────────────────────────────────────────────────

  // Subscribe to WebSocket status
  useEffect(() => {
    const unsub = blccWs.addStatusListener((st) => {
      setWsStatus(st);
      if (st === "connected") {
        sendCommand({ cmd: "get_mode" }, true);
        sendCommand({ cmd: "get_config" }, true);
      }
    });
    return () => unsub();
  }, []);

  // Subscribe to WebSocket messages for track loading, mode changes, and config sync
  useEffect(() => {
    const unsub = blccWs.addMessageListener((msg: any) => {
      if (msg.status === "loading") {
        setTrackStatus("loading");
      } else if (msg.status === "track_ready") {
        setTrackStatus("ready");
        setTrackInfo({ path: msg.path, duration: msg.duration });

        // If a song switch was requested, start playback now that the new audio is fully ready
        if (pendingAutoStartTrackRef.current) {
          const toStart = pendingAutoStartTrackRef.current;
          pendingAutoStartTrackRef.current = null;
          sendCommand({ cmd: "start_event", event: toStart });
          setShowStartTime(Date.now());
          setPausedElapsed(0);
          setElapsed(0);
          setAutoPlay(true);
        }
      } else if (msg.status === "load_error") {
        setTrackStatus("error");
        setTrackInfo({ error: msg.message });
        pendingAutoStartTrackRef.current = null;
      } else if (msg.status === "mode_changed" && msg.mode) {
        const nextMode = msg.mode === "stream" ? "stream" : "normal";
        setServerMode(nextMode);
      }
    });
    return () => unsub();
  }, []);

  // Load persistent JSON configuration on startup
  useEffect(() => {
    async function loadConfig() {
      try {
        const config = await BLCCConfigStorage.loadConfig();
        setEvents(config.events);
        setServerMode(config.serverMode);
        if (config.activeEventId) {
          setActiveEventId(config.activeEventId);
        } else if (config.events.length > 0) {
          setActiveEventId(config.events[0].id);
        }
      } catch (e) {
        console.warn("Failed to load BLCC config:", e);
      }
    }
    loadConfig();
  }, []);

  // Auto-advance timer
  useEffect(() => {
    if (!autoPlay || !showStartTime) return;
    const interval = setInterval(() => {
      const e = (Date.now() - showStartTime) / 1000;
      setElapsed(e);
      // Find the portion that covers the current elapsed time in the currently playing track
      const current = runningPortions.find(
        (p) => e >= p.startTime && e < p.startTime + p.duration,
      );
      if (current && current.id !== activePortionIdRef.current) {
        triggerPortion(current);
      }
    }, 250);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPlay, showStartTime, JSON.stringify(runningPortions)]);

  // ──────────────────────────────────────────────────────────
  // Save Helper (Persists locally and syncs raw JSON to server)
  // ──────────────────────────────────────────────────────────

  const saveEvents = async (newEvs: CueEvent[]) => {
    setEvents(newEvs);
    try {
      const updatedConfig: BLCCConfig = {
        schemaVersion: 1,
        appName: "ThamizhAruvi_BLCC",
        lastModified: new Date().toISOString(),
        serverMode,
        activeEventId,
        events: newEvs,
      };
      await BLCCConfigStorage.saveConfig(updatedConfig);
    } catch (e) {
      console.warn("Failed to save BLCC events:", e);
    }
  };

  // ──────────────────────────────────────────────────────────
  // Raw JSON File Operations & Recovery Handlers
  // ──────────────────────────────────────────────────────────

  const handleDownloadConfigFile = async () => {
    try {
      const currentConfig: BLCCConfig = {
        schemaVersion: 1,
        appName: "ThamizhAruvi_BLCC",
        lastModified: new Date().toISOString(),
        serverMode,
        activeEventId,
        events,
      };
      const res = await BLCCConfigStorage.downloadConfigFile(currentConfig);
      if (res.success) {
        Alert.alert("Configuration Saved", res.message);
      } else {
        Alert.alert("Save Notice", res.message);
      }
    } catch (e: any) {
      Alert.alert("Error", `Could not save configuration file: ${e?.message || e}`);
    }
  };

  const handlePickAndLoadConfigFile = async () => {
    try {
      const res = await BLCCConfigStorage.pickAndLoadConfigFile();
      if (res.valid && res.config) {
        setEvents(res.config.events);
        setServerMode(res.config.serverMode);
        if (res.config.activeEventId) {
          setActiveEventId(res.config.activeEventId);
        } else if (res.config.events.length > 0) {
          setActiveEventId(res.config.events[0].id);
        }
        await BLCCConfigStorage.saveConfig(res.config);
        Alert.alert("State Recovered", "Successfully loaded JSON file and recovered event state!");
      } else if (res.errors && res.errors.length > 0) {
        if (res.errors[0] === "No file selected.") return;
        Alert.alert("Configuration Invalid", res.errors.join("\n"));
      }
    } catch (e: any) {
      Alert.alert("Error", `Could not load JSON file: ${e?.message || e}`);
    }
  };

  const handleOpenRawJsonModal = () => {
    const currentConfig: BLCCConfig = {
      schemaVersion: 1,
      appName: "ThamizhAruvi_BLCC",
      lastModified: new Date().toISOString(),
      serverMode,
      activeEventId,
      events,
    };
    setRawJsonText(BLCCConfigStorage.exportRawJSON(currentConfig));
    setJsonError(null);
    setIsCopied(false);
    setRawJsonModalVisible(true);
  };

  const handleApplyRawJson = async () => {
    const res = BLCCConfigStorage.importFromRawJSON(rawJsonText);
    if (res.valid && res.config) {
      setEvents(res.config.events);
      setServerMode(res.config.serverMode);
      if (res.config.activeEventId) {
        setActiveEventId(res.config.activeEventId);
      } else if (res.config.events.length > 0) {
        setActiveEventId(res.config.events[0].id);
      }
      await BLCCConfigStorage.saveConfig(res.config);
      setRawJsonModalVisible(false);
      Alert.alert("State Recovered", "Applied configuration and recovered all events!");
    } else {
      setJsonError(res.errors?.join("\n") || "Invalid JSON structure.");
    }
  };

  // ──────────────────────────────────────────────────────────
  // WebSocket Actions
  // ──────────────────────────────────────────────────────────

  const handleConnectWS = async () => {
    setIsConnecting(true);
    try {
      await blccWs.connect();
    } finally {
      setIsConnecting(false);
    }
  };

  const sendCommand = (payload: any, silentFail = false) => {
    const sent = blccWs.send(payload);
    if (!sent && !silentFail) {
      Alert.alert(
        "Python Server Not Connected",
        `Could not reach Python server (${blccWs.getUrl()}). Please configure and connect in Settings.`,
        [
          { text: "Cancel", style: "cancel" },
          { text: "Settings", onPress: () => router.push("/settings" as any) },
        ],
      );
    }
    return sent;
  };

  // ---- Server Operating Mode Management (Fail-Safe) ----
  const requestModeSwitch = (target: "normal" | "stream") => {
    if (target === serverMode) return;
    setPendingTargetMode(target);
    setModeConfirmVisible(true);
  };

  const confirmModeSwitch = async () => {
    const target = pendingTargetMode;
    setModeConfirmVisible(false);
    if (target === "stream") {
      resetShow();
      sendCommand({ cmd: "stream_mode" }, true);
      setServerMode("stream");
      const updatedConfig: BLCCConfig = {
        schemaVersion: 1,
        appName: "ThamizhAruvi_BLCC",
        lastModified: new Date().toISOString(),
        serverMode: "stream",
        activeEventId,
        events,
      };
      await BLCCConfigStorage.saveConfig(updatedConfig);
    } else {
      sendCommand({ cmd: "normal_mode" }, true);
      setServerMode("normal");
      const updatedConfig: BLCCConfig = {
        schemaVersion: 1,
        appName: "ThamizhAruvi_BLCC",
        lastModified: new Date().toISOString(),
        serverMode: "normal",
        activeEventId,
        events,
      };
      await BLCCConfigStorage.saveConfig(updatedConfig);
    }
  };

  // ──────────────────────────────────────────────────────────
  // Event Management
  // ──────────────────────────────────────────────────────────

  const openAddEventModal = () => {
    setNewEventName(`Event ${events.length + 1}`);
    setNewEventType("plain");
    setNewEventAudioPath("");
    setAddEventModalVisible(true);
  };

  const handleCreateEvent = () => {
    const name = newEventName.trim() || `Event ${events.length + 1}`;
    const path = newEventAudioPath.trim();
    let ev: CueEvent;
    if (newEventType === "plain") {
      ev = {
        id: uid(),
        name,
        audioPath: path,
        portions: [newPortion(0)],
      };
    } else {
      const initialTrack: Track = {
        id: uid(),
        name: "Song 1",
        audioPath: path,
        portions: [
          {
            id: uid(),
            label: "Full song",
            startTime: 0,
            duration: 99 * 60,
            type: "MELODY",
            sequence: "VOCAL",
          },
        ],
      };
      ev = {
        id: uid(),
        name,
        tracks: [initialTrack],
        activeTrackId: initialTrack.id,
        audioPath: initialTrack.audioPath,
        portions: [],
      };
    }
    const updated = [...events, ev];
    saveEvents(updated);
    setActiveEventId(ev.id);
    setAddEventModalVisible(false);
  };

  const addEvent = () => {
    openAddEventModal();
  };

  const renameEvent = (id: string, name: string) => {
    saveEvents(events.map((e) => (e.id === id ? { ...e, name } : e)));
  };

  const updateEventAudioPath = (id: string, audioPath: string) => {
    saveEvents(events.map((e) => (e.id === id ? { ...e, audioPath } : e)));
  };

  const convertEventToGrouped = () => {
    Alert.alert(
      "Convert to Song Collection?",
      "This will allow this event to hold multiple individual songs/tracks.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Convert",
          onPress: () => {
            const initialTrack: Track = {
              id: uid(),
              name: activeEvent.name,
              audioPath: activeEvent.audioPath || "",
              portions:
                activeEvent.portions.length > 0
                  ? activeEvent.portions
                  : [
                      {
                        id: uid(),
                        label: "Full song",
                        startTime: 0,
                        duration: 99 * 60,
                        type: "MELODY",
                        sequence: "VOCAL",
                      },
                    ],
            };
            saveEvents(
              events.map((e) =>
                e.id === activeEvent.id
                  ? {
                      ...e,
                      tracks: [initialTrack],
                      activeTrackId: initialTrack.id,
                    }
                  : e,
              ),
            );
          },
        },
      ],
    );
  };

  const restoreDefaultEvents = () => {
    Alert.alert(
      "Restore Default Events?",
      "This will restore the original pre-loaded dance performances (Main & Middle) and vocal song tracks.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Restore Defaults",
          style: "destructive",
          onPress: async () => {
            const defConfig = await BLCCConfigStorage.resetToDefaultConfig();
            setEvents(defConfig.events);
            setActiveEventId(defConfig.events[0]?.id || "");
          },
        },
      ],
    );
  };

  const deleteEvent = (id: string) => {
    Alert.alert("Delete Event", "Delete this event and all its portions?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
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

  // ──────────────────────────────────────────────────────────
  // Track Management (within grouped events)
  // ──────────────────────────────────────────────────────────

  const setActiveTrackForEditing = (trackId: string) => {
    saveEvents(
      events.map((e) =>
        e.id === activeEvent.id ? { ...e, activeTrackId: trackId } : e,
      ),
    );
  };

  const openAddSongModal = () => {
    setNewSongName(`Song ${(activeEvent.tracks?.length || 0) + 1}`);
    setNewSongAudioPath("");
    setAddSongModalVisible(true);
  };

  const handleCreateSong = () => {
    const name =
      newSongName.trim() || `Song ${(activeEvent.tracks?.length || 0) + 1}`;
    const path = newSongAudioPath.trim();
    const track: Track = {
      id: uid(),
      name,
      audioPath: path,
      portions: [
        {
          id: uid(),
          label: "Full song",
          startTime: 0,
          duration: 99 * 60,
          type: "MELODY",
          sequence: "VOCAL",
        },
      ],
    };
    const tracks = [...(activeEvent.tracks || []), track];
    saveEvents(
      events.map((e) =>
        e.id === activeEvent.id
          ? { ...e, tracks, activeTrackId: e.activeTrackId || track.id }
          : e,
      ),
    );
    setAddSongModalVisible(false);
  };

  const addTrack = () => {
    openAddSongModal();
  };

  const renameTrack = (trackId: string, name: string) => {
    saveEvents(
      events.map((e) =>
        e.id === activeEvent.id
          ? {
              ...e,
              tracks: e.tracks?.map((t) =>
                t.id === trackId ? { ...t, name } : t,
              ),
            }
          : e,
      ),
    );
  };

  const updateTrackPath = (trackId: string, audioPath: string) => {
    saveEvents(
      events.map((e) =>
        e.id === activeEvent.id
          ? {
              ...e,
              tracks: e.tracks?.map((t) =>
                t.id === trackId ? { ...t, audioPath } : t,
              ),
            }
          : e,
      ),
    );
  };

  const deleteTrack = (trackId: string) => {
    saveEvents(
      events.map((e) =>
        e.id === activeEvent.id
          ? {
              ...e,
              tracks: e.tracks?.filter((t) => t.id !== trackId),
              activeTrackId:
                e.activeTrackId === trackId ? null : e.activeTrackId,
            }
          : e,
      ),
    );
  };

  const selectTrack = (track: Track) => {
    if (!track.audioPath || !track.audioPath.trim()) {
      Alert.alert(
        "No Audio Path",
        `"${track.name}" has no audio path set yet. Please specify the audio file path in the Authoring tab (e.g. Vocal audio/song.wav).`,
        [
          { text: "Cancel", style: "cancel" },
          { text: "Go to Authoring", onPress: () => setView("author") },
        ],
      );
      return;
    }

    const isRunning = autoPlay || pausedElapsed > 0;

    if (isRunning && playingTrackId !== null) {
      // A song is currently playing or paused!
      // DO NOT stop playback or reset showtime!
      // Simply select this track so operator can review its cues or choose to switch:
      saveEvents(
        events.map((e) =>
          e.id === activeEvent.id ? { ...e, activeTrackId: track.id } : e,
        ),
      );
      return;
    }

    // Idle state: safe to immediately stage and load on server
    saveEvents(
      events.map((e) =>
        e.id === activeEvent.id
          ? { ...e, activeTrackId: track.id, audioPath: track.audioPath }
          : e,
      ),
    );
    setTrackStatus("loading");
    setTrackInfo(null);
    resetShow();
    const trackIdentifier = track.name || track.audioPath;
    sendCommand({
      cmd: "load_track",
      path: track.audioPath.trim(),
      event: trackIdentifier,
    });
  };

  const stopCurrentAndStartNewTrack = (track: Track) => {
    if (!track.audioPath || !track.audioPath.trim()) {
      Alert.alert(
        "No Audio Path",
        `"${track.name}" has no audio path set yet. Please specify the audio file path in the Authoring tab (e.g. Vocal audio/song.wav).`,
        [
          { text: "Cancel", style: "cancel" },
          { text: "Go to Authoring", onPress: () => setView("author") },
        ],
      );
      return;
    }

    const trackIdentifier = track.name || track.audioPath;

    // 1. Cleanly stop current running show
    resetShow();

    // 2. Select the new track
    saveEvents(
      events.map((e) =>
        e.id === activeEvent.id
          ? { ...e, activeTrackId: track.id, audioPath: track.audioPath }
          : e,
      ),
    );

    // 3. Mark the new track as the one now playing
    setPlayingEventId(activeEvent.id);
    setPlayingTrackId(track.id);

    // 4. Set pending auto-start ref so when server finishes loading/analyzing, it starts the new track
    pendingAutoStartTrackRef.current = trackIdentifier;
    setTrackStatus("loading");
    setTrackInfo(null);

    // 5. Request track loading on server under this specific track identifier
    sendCommand({
      cmd: "load_track",
      path: track.audioPath.trim(),
      event: trackIdentifier,
    });

    // 6. If WebSocket is not connected (offline/mock mode), start playback locally immediately
    if (wsStatus !== "connected") {
      pendingAutoStartTrackRef.current = null;
      setShowStartTime(Date.now());
      setPausedElapsed(0);
      setElapsed(0);
      setAutoPlay(true);
    }
  };

  // ──────────────────────────────────────────────────────────
  // Portion Management
  // ──────────────────────────────────────────────────────────

  const updatePortions = (portions: Portion[]) => {
    if (activeEvent.tracks) {
      // Write into the specific active track's portions
      saveEvents(
        events.map((e) =>
          e.id === activeEvent.id
            ? {
                ...e,
                tracks: e.tracks?.map((t) =>
                  t.id === e.activeTrackId ? { ...t, portions } : t,
                ),
              }
            : e,
        ),
      );
    } else {
      saveEvents(
        events.map((e) => (e.id === activeEvent.id ? { ...e, portions } : e)),
      );
    }
  };

  const addPortion = () => {
    const last = activePortions[activePortions.length - 1];
    const start = last ? last.startTime + last.duration : 0;
    updatePortions([...activePortions, newPortion(start)]);
  };

  const updatePortion = (id: string, field: keyof Portion, value: any) => {
    updatePortions(
      activePortions.map((p) => {
        if (p.id !== id) return p;
        const next = { ...p, [field]: value };
        if (field === "type")
          next.sequence = DEFAULT_SEQUENCE[value] || "VOCAL";
        return next;
      }),
    );
  };

  const handleStartTimeBlur = (
    id: string,
    currentStartTime: number,
    text: string,
  ) => {
    const res = parseAndValidateTime(text);
    if (!res.valid) {
      Alert.alert(
        "Invalid Start Time",
        res.error || "Please enter time in MM:SS format (e.g. 01:30).",
      );
      updatePortion(id, "startTime", currentStartTime);
      return;
    }
    updatePortion(id, "startTime", res.seconds);
  };

  const handleDurationBlur = (
    id: string,
    currentDuration: number,
    text: string,
  ) => {
    const res = validateDuration(text);
    if (!res.valid) {
      Alert.alert(
        "Invalid Duration",
        res.error || "Duration must be at least 1 second.",
      );
      updatePortion(id, "duration", currentDuration);
      return;
    }
    updatePortion(id, "duration", res.duration);
  };

  const deletePortion = (id: string) => {
    updatePortions(activePortions.filter((p) => p.id !== id));
  };

  const movePortion = (id: string, dir: number) => {
    const idx = activePortions.findIndex((p) => p.id === id);
    const swapWith = idx + dir;
    if (swapWith < 0 || swapWith >= activePortions.length) return;
    const arr = [...activePortions];
    [arr[idx], arr[swapWith]] = [arr[swapWith], arr[idx]];
    updatePortions(arr);
  };

  // ──────────────────────────────────────────────────────────
  // Audio Loading
  // ──────────────────────────────────────────────────────────

  const loadTrack = () => {
    const targetAudioPath =
      activeEvent.tracks && activeTrack
        ? activeTrack.audioPath
        : activeEvent.audioPath;
    const targetIdentifier =
      activeEvent.tracks && activeTrack
        ? activeTrack.name || activeTrack.audioPath
        : activeEvent.name;

    if (!targetAudioPath || !targetAudioPath.trim()) {
      Alert.alert(
        "No Audio Path",
        "Enter the audio file path for this event first.",
      );
      return;
    }
    setTrackStatus("loading");
    setTrackInfo(null);
    resetShow();
    sendCommand({
      cmd: "load_track",
      path: targetAudioPath.trim(),
      event: targetIdentifier,
    });
  };

  // ──────────────────────────────────────────────────────────
  // Showtime — Auto-Advance & Live Triggers
  // ──────────────────────────────────────────────────────────

  /**
   * Stops the browser-side auto-advance without touching the backend's audio.
   * Called before any manual override so the schedule doesn't fight the operator.
   */
  const pauseAutoAdvanceOnly = () => {
    setPausedElapsed(elapsed);
    setAutoPlay(false);
  };

  const startShow = () => {
    const targetIdentifier =
      activeEvent.tracks && activeTrack
        ? activeTrack.name || activeTrack.audioPath
        : activeEvent.name;

    if (pausedElapsed === 0) {
      // If the track is currently loading on the server, queue auto-start when ready
      if (trackStatus === "loading") {
        pendingAutoStartTrackRef.current = targetIdentifier;
        setPlayingEventId(activeEvent.id);
        if (activeEvent.tracks) {
          setPlayingTrackId(
            activeEvent.activeTrackId || activeEvent.tracks[0]?.id || null,
          );
        } else {
          setPlayingTrackId(null);
        }
        return;
      }
      // Fresh start — tell the backend to load and play from 0
      sendCommand({ cmd: "start_event", event: targetIdentifier });
    } else {
      // Resuming from a pause — tell the backend to un-mute and continue
      sendCommand({ cmd: "resume_event" });
    }
    setShowStartTime(Date.now() - pausedElapsed * 1000);
    setAutoPlay(true);
    setPlayingEventId(activeEvent.id);
    if (activeEvent.tracks) {
      setPlayingTrackId(
        activeEvent.activeTrackId || activeEvent.tracks[0]?.id || null,
      );
    } else {
      setPlayingTrackId(null);
    }
  };

  /**
   * Full pause: stops auto-advance AND tells the backend to pause audio.
   */
  const pauseShow = () => {
    pauseAutoAdvanceOnly();
    sendCommand({ cmd: "pause_event" });
  };

  const resetShow = () => {
    pendingAutoStartTrackRef.current = null;
    setAutoPlay(false);
    setPausedElapsed(0);
    setElapsed(0);
    setShowStartTime(null);
    setActivePortionId(null);
    setPlayingEventId(null);
    setPlayingTrackId(null);
    sendCommand({ cmd: "reset_event" });
  };

  // ---- Preview ----
  const previewPortion = (portion: Portion) => {
    const targetIdentifier =
      activeEvent.tracks && activeTrack
        ? activeTrack.name || activeTrack.audioPath
        : activeEvent.name;
    sendCommand({
      cmd: "preview_portion",
      event: targetIdentifier,
      label: portion.label,
      sequence: portion.sequence,
      start: portion.startTime,
    });
  };

  // ---- Live Triggers ----
  const triggerPortion = (portion: Portion) => {
    setActivePortionId(portion.id);
    const targetEventName =
      (playingTrack && (playingTrack.name || playingTrack.audioPath)) ||
      (playingEventId && events.find((e) => e.id === playingEventId)?.name) ||
      (activeEvent.tracks && activeTrack
        ? activeTrack.name || activeTrack.audioPath
        : activeEvent.name);
    sendCommand({
      cmd: "trigger_portion",
      event: targetEventName,
      portionId: portion.id,
      label: portion.label,
      type: portion.type,
      sequence: portion.sequence,
      duration: portion.duration,
    });
  };

  const triggerLiveFallback = () => {
    setActivePortionId("LIVE");
    sendCommand({ cmd: "force_live_reactive" });
  };

  const blackout = () => {
    setActivePortionId(null);
    sendCommand({ cmd: "blackout" });
  };

  // ---- Manual Overrides (pause auto-advance, then trigger) ----
  const manualTrigger = (portion: Portion) => {
    pauseAutoAdvanceOnly();
    setActiveManualSequence(null);
    triggerPortion(portion);
  };

  const manualLiveFallback = () => {
    pauseAutoAdvanceOnly();
    setActiveManualSequence(null);
    triggerLiveFallback();
  };

  const manualBlackout = () => {
    pauseAutoAdvanceOnly();
    setActiveManualSequence(null);
    blackout();
  };

  /**
   * Forces a specific sequence pattern onto the panels, independent of
   * whichever event/song is loaded or playing.
   */
  const triggerPattern = (seq: { id: string; label: string }) => {
    pauseAutoAdvanceOnly();
    setActivePortionId(null);
    setActiveManualSequence(seq.id);
    sendCommand({
      cmd: "trigger_portion",
      event: activeEvent.name,
      label: seq.label,
      type: "STATIC",
      sequence: seq.id,
      duration: 0,
    });
  };

  // ──────────────────────────────────────────────────────────
  // Helpers for UI
  // ──────────────────────────────────────────────────────────

  const getTypeColor = (typeId: string) =>
    PORTION_TYPES.find((t) => t.id === typeId)?.color || Theme.colors.gray;

  const getStatusColor = () => {
    switch (wsStatus) {
      case "connected":
        return Theme.colors.success;
      case "connecting":
        return Theme.colors.warning;
      case "error":
        return Theme.colors.error;
      default:
        return Theme.colors.textSecondary;
    }
  };

  // ──────────────────────────────────────────────────────────
  // RENDER
  // ──────────────────────────────────────────────────────────

  return (
    <SafeAreaView style={styles.container} edges={[]}>
      <StatusBar style="dark" />
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.content,
          view === "live" &&
            (autoPlay || pausedElapsed > 0) && { paddingBottom: 100 },
        ]}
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
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 10 }}
            >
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
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 10 }}
            >
              {wsStatus !== "connected" && (
                <TouchableOpacity
                  style={styles.connectButton}
                  onPress={handleConnectWS}
                  disabled={isConnecting}
                >
                  {isConnecting ? (
                    <ActivityIndicator
                      size="small"
                      color={Theme.colors.white}
                    />
                  ) : (
                    <Text style={styles.connectButtonText}>Connect</Text>
                  )}
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={styles.settingsButton}
                onPress={() => router.push("/settings" as any)}
                accessibilityLabel="Server Settings"
              >
                <FontAwesome
                  name="cog"
                  size={18}
                  color={Theme.colors.textSecondary}
                />
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* Operating Mode Switch: Normal Mode vs Stream Mode */}
        <View style={styles.modeSwitchCard}>
          <View style={styles.modeSwitchHeader}>
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
            >
              <FontAwesome
                name={serverMode === "stream" ? "podcast" : "sliders"}
                size={14}
                color={
                  serverMode === "stream"
                    ? Theme.colors.error
                    : Theme.colors.primary
                }
              />
              <Text style={styles.modeSwitchTitle}>OPERATING MODE</Text>
            </View>
            <View
              style={[
                styles.modeStatusBadge,
                serverMode === "stream"
                  ? styles.modeStatusBadgeStream
                  : styles.modeStatusBadgeNormal,
              ]}
            >
              <View
                style={[
                  styles.modeStatusDot,
                  serverMode === "stream"
                    ? styles.modeStatusDotStream
                    : styles.modeStatusDotNormal,
                ]}
              />
              <Text
                style={[
                  styles.modeStatusBadgeText,
                  serverMode === "stream"
                    ? styles.modeStatusBadgeTextStream
                    : styles.modeStatusBadgeTextNormal,
                ]}
              >
                {serverMode === "stream"
                  ? "STREAM MODE ACTIVE"
                  : "NORMAL CUE MODE"}
              </Text>
            </View>
          </View>

          <View style={styles.modeToggleGroup}>
            <TouchableOpacity
              style={[
                styles.modeToggleButton,
                serverMode === "normal" && styles.modeToggleButtonActiveNormal,
              ]}
              onPress={() => requestModeSwitch("normal")}
              activeOpacity={0.7}
            >
              <FontAwesome
                name="music"
                size={13}
                color={
                  serverMode === "normal"
                    ? Theme.colors.white
                    : Theme.colors.textSecondary
                }
              />
              <Text
                style={[
                  styles.modeToggleText,
                  serverMode === "normal" && styles.modeToggleTextActive,
                ]}
              >
                Normal Mode
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.modeToggleButton,
                serverMode === "stream" && styles.modeToggleButtonActiveStream,
              ]}
              onPress={() => requestModeSwitch("stream")}
              activeOpacity={0.7}
            >
              <FontAwesome
                name="microphone"
                size={13}
                color={
                  serverMode === "stream"
                    ? Theme.colors.white
                    : Theme.colors.textSecondary
                }
              />
              <Text
                style={[
                  styles.modeToggleText,
                  serverMode === "stream" && styles.modeToggleTextActive,
                ]}
              >
                Stream Mode
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Mutually Exclusive Mode Views */}
        {serverMode === "stream" ? (
          /* ======================= STREAM MODE DEDICATED VIEW ======================= */
          <View style={styles.sectionContainer}>
            <View style={styles.streamModeCard}>
              <View style={styles.streamLiveBadgeRow}>
                <View style={styles.streamPulseOuter}>
                  <View style={styles.streamPulseInner} />
                </View>
                <Text style={styles.streamLiveText}>LIVE STREAM ACTIVE</Text>
              </View>

              <View style={styles.streamMessageHighlight}>
                <FontAwesome
                  name="feed"
                  size={26}
                  color="#DC2626"
                  style={{ marginBottom: 12 }}
                />
                <Text style={styles.streamPrimaryMessage}>
                  streaming for instrument team only amplitude is calculated
                </Text>
                <Text style={styles.streamSubMessage}>
                  Live Line-In audio is streaming directly to the speakers, and real-time RMS amplitude is driving the backdrop panels via UDP. Track playback and song cue timelines are suspended.
                </Text>
              </View>

              <View style={styles.streamPipelineContainer}>
                <View style={styles.streamPipelineItem}>
                  <View style={styles.streamPipelineIcon}>
                    <FontAwesome
                      name="microphone"
                      size={15}
                      color={Theme.colors.primary}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.streamPipelineLabel}>AUDIO SOURCE</Text>
                    <Text style={styles.streamPipelineValue}>
                      Live Mixer / Line-In Mic
                    </Text>
                  </View>
                </View>

                <View style={styles.streamPipelineItem}>
                  <View style={styles.streamPipelineIcon}>
                    <FontAwesome name="bolt" size={15} color="#D97706" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.streamPipelineLabel}>PROCESSING</Text>
                    <Text style={styles.streamPipelineValue}>
                      Real-Time RMS Amplitude Only
                    </Text>
                  </View>
                </View>

                <View style={styles.streamPipelineItem}>
                  <View style={styles.streamPipelineIcon}>
                    <FontAwesome name="bullhorn" size={15} color="#059669" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.streamPipelineLabel}>ROUTING</Text>
                    <Text style={styles.streamPipelineValue}>
                      Speaker Pass-Through & UDP Lighting
                    </Text>
                  </View>
                </View>
              </View>

              <View style={styles.streamActionSection}>
                <Text style={styles.streamActionTitle}>
                  EMERGENCY LIGHTING OVERRIDES
                </Text>
                <View style={styles.streamActionRow}>
                  <TouchableOpacity
                    style={[
                      styles.streamActionButton,
                      { backgroundColor: "#4F46E5" },
                    ]}
                    onPress={triggerLiveFallback}
                    activeOpacity={0.8}
                  >
                    <FontAwesome name="flash" size={14} color="#fff" />
                    <Text style={styles.streamActionButtonText}>
                      Live Multiband
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.streamActionButton,
                      { backgroundColor: "#1F2937" },
                    ]}
                    onPress={blackout}
                    activeOpacity={0.8}
                  >
                    <FontAwesome name="moon-o" size={14} color="#fff" />
                    <Text style={styles.streamActionButtonText}>Blackout</Text>
                  </TouchableOpacity>
                </View>
              </View>

              <TouchableOpacity
                style={styles.streamReturnButton}
                onPress={() => requestModeSwitch("normal")}
                activeOpacity={0.8}
              >
                <FontAwesome
                  name="undo"
                  size={14}
                  color={Theme.colors.primary}
                />
                <Text style={styles.streamReturnButtonText}>
                  Return to Normal Mode (Track & Cues)
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          /* ======================= NORMAL MODE (EXISTING CUE VIEWS) ======================= */
          <>
            {/* View Mode Toggle (3 tabs: Live / Authoring / Patterns) */}
            <View style={styles.tabToggleContainer}>
          {(["live", "author", "patterns"] as const).map((v) => (
            <TouchableOpacity
              key={v}
              style={[
                styles.tabToggleButton,
                view === v && styles.tabToggleButtonActive,
              ]}
              onPress={() => setView(v)}
            >
              <Text
                style={[
                  styles.tabToggleText,
                  view === v && styles.tabToggleTextActive,
                ]}
              >
                {v === "author"
                  ? "Authoring"
                  : v === "live"
                    ? "Live Showtime"
                    : "Pattern Library"}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Event Tabs */}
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
                    numberOfLines={1}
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
            <TouchableOpacity
              style={[
                styles.addEventPill,
                {
                  borderColor: Theme.colors.border,
                  backgroundColor: "rgba(255,255,255,0.05)",
                  paddingHorizontal: 12,
                },
              ]}
              onPress={handleOpenRawJsonModal}
            >
              <FontAwesome
                name="file-code-o"
                size={12}
                color={Theme.colors.textSecondary}
              />
              <Text
                style={[
                  styles.addEventText,
                  { color: Theme.colors.textSecondary, marginLeft: 6 },
                ]}
              >
                JSON File
              </Text>
            </TouchableOpacity>
          </ScrollView>
        </View>

        {/* ======================= LIVE SHOWTIME VIEW ======================= */}
        {view === "live" && (
          <View style={styles.sectionContainer}>
            {/* Track Loading Status */}
            <View style={styles.card}>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                  marginBottom: 8,
                }}
              >
                <Text style={styles.inputLabel}>
                  {activeEvent.tracks
                    ? "SONGS IN THIS EVENT — TAP ONE TO PLAY"
                    : "AUDIO FILE FOR THIS EVENT"}
                </Text>
                {trackStatus === "ready" && (
                  <Text
                    style={{
                      fontSize: 11,
                      color: Theme.colors.success,
                      fontWeight: "600" as any,
                    }}
                  >
                    Loaded: {mmss(trackInfo?.duration || 0)}
                  </Text>
                )}
                {trackStatus === "loading" && (
                  <Text
                    style={{
                      fontSize: 11,
                      color: Theme.colors.warning,
                      fontWeight: "600" as any,
                    }}
                  >
                    Analyzing... (~15-30s)
                  </Text>
                )}
                {trackStatus === "error" && (
                  <View style={{ flex: 1, marginTop: 2 }}>
                    <Text
                      style={{
                        fontSize: 11,
                        color: Theme.colors.error,
                        fontWeight: "600" as any,
                      }}
                      numberOfLines={3}
                    >
                      {trackInfo?.error || "Failed to load track on server."}
                    </Text>
                  </View>
                )}
              </View>

              {activeEvent.tracks ? (
                // Grouped event — show song buttons
                <View style={{ gap: 6 }}>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 8 }}
                  >
                    {activeEvent.tracks.map((t) => {
                      const isSelected = t.id === activeEvent.activeTrackId;
                      const isPlayingThis =
                        isShowActive && playingTrackId === t.id;
                      const isStaged =
                        isSelected && !isPlayingThis && isShowActive;

                      return (
                        <TouchableOpacity
                          key={t.id}
                          onPress={() => selectTrack(t)}
                          disabled={trackStatus === "loading"}
                          style={[
                            styles.trackButton,
                            isSelected && styles.trackButtonActive,
                            isPlayingThis && styles.trackButtonPlaying,
                            isStaged && styles.trackButtonStaged,
                            trackStatus === "loading" && { opacity: 0.5 },
                          ]}
                        >
                          <View
                            style={{
                              flexDirection: "row",
                              alignItems: "center",
                              gap: 6,
                            }}
                          >
                            {isPlayingThis && (
                              <FontAwesome
                                name={autoPlay ? "play" : "pause"}
                                size={10}
                                color={
                                  autoPlay
                                    ? Theme.colors.success
                                    : Theme.colors.warning
                                }
                              />
                            )}
                            <Text
                              style={[
                                styles.trackButtonText,
                                isSelected && styles.trackButtonTextActive,
                                isPlayingThis &&
                                  !isSelected &&
                                  styles.trackButtonTextPlaying,
                              ]}
                              numberOfLines={1}
                            >
                              {t.name}
                            </Text>
                            {isPlayingThis && (
                              <View
                                style={[
                                  styles.playingPillBadge,
                                  {
                                    backgroundColor: autoPlay
                                      ? "#86EFAC" // High contrast light green
                                      : "#FDE047", // High contrast light yellow
                                  },
                                ]}
                              >
                                <Text style={styles.playingPillBadgeText}>
                                  {autoPlay ? "PLAYING" : "PAUSED"}
                                </Text>
                              </View>
                            )}
                            {isStaged && (
                              <View style={styles.stagedPillBadge}>
                                <Text style={styles.stagedPillBadgeText}>
                                  STAGED
                                </Text>
                              </View>
                            )}
                          </View>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                  {activeEvent.tracks.length === 0 && (
                    <Text style={styles.emptyMessage}>
                      No songs added yet — add some in the Authoring tab.
                    </Text>
                  )}
                </View>
              ) : (
                // Plain event — show audio path input + load button
                <View
                  style={{ flexDirection: "row", gap: 8, alignItems: "center" }}
                >
                  <TextInput
                    style={[styles.lightTextInput, { flex: 1, fontSize: 11 }]}
                    value={activeEvent.audioPath || ""}
                    onChangeText={(val) =>
                      updateEventAudioPath(activeEvent.id, val)
                    }
                    placeholder="e.g. Dance audio/track.wav or song.wav"
                    placeholderTextColor={Theme.colors.textSecondary}
                  />
                  <TouchableOpacity
                    style={[
                      styles.loadTrackButton,
                      trackStatus === "loading" && { opacity: 0.5 },
                    ]}
                    onPress={loadTrack}
                    disabled={trackStatus === "loading"}
                  >
                    <Text style={styles.loadTrackButtonText}>
                      {trackStatus === "loading" ? "Loading..." : "Load"}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>

            {/* Showtime Header + Controls */}
            <View style={styles.card}>
              <View style={styles.showtimeHeaderRow}>
                <View style={styles.showtimeTitleContainer}>
                  <Text style={styles.cardSectionTitle} numberOfLines={2}>
                    {activeEvent.name}
                    {activeTrack ? ` — ${activeTrack.name}` : ""}
                  </Text>
                  <Text style={styles.cardSubtitle}>
                    {isAnotherTrackPlaying
                      ? `Viewing: ${activeTrack?.name || "Track"} (Staged) • Duration: ${mmss(totalDuration)}`
                      : `Total Duration: ${mmss(totalDuration)}`}
                  </Text>
                </View>
                <View style={styles.elapsedBadge}>
                  <Text style={styles.elapsedLabel}>
                    {isAnotherTrackPlaying ? "PLAYING" : "ELAPSED"}
                  </Text>
                  <Text style={styles.elapsedClock}>{mmss(elapsed)}</Text>
                </View>
              </View>

              {/* Banner when viewing a staged track while another is running */}
              {isAnotherTrackPlaying && (
                <View style={styles.interruptedTrackBanner}>
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 8,
                    }}
                  >
                    <View
                      style={[
                        styles.pulseDot,
                        autoPlay
                          ? styles.pulseDotActive
                          : styles.pulseDotPaused,
                      ]}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.interruptedTrackTitle}>
                        Currently {autoPlay ? "Playing" : "Paused"}:{" "}
                        <Text style={{ fontWeight: "700" }}>
                          {playingTrack?.name || "Previous Track"}
                        </Text>
                      </Text>
                      <Text style={styles.interruptedTrackSubtitle}>
                        "{activeTrack?.name}" is selected. Current audio & cues
                        continue running safely.
                      </Text>
                    </View>
                  </View>
                </View>
              )}

              {/* If another track is selected while a track is currently running */}
              {isAnotherTrackPlaying && (
                <View style={styles.stagedSwitchContainer}>
                  {/* Large Prominent Stop Current & Start Button */}
                  <TouchableOpacity
                    style={styles.stopAndStartLargeBtn}
                    onPress={() =>
                      activeTrack && stopCurrentAndStartNewTrack(activeTrack)
                    }
                    activeOpacity={0.8}
                  >
                    <FontAwesome name="forward" size={16} color="#fff" />
                    <Text
                      style={styles.stopAndStartLargeBtnText}
                      numberOfLines={1}
                    >
                      Stop Current & Start {activeTrack?.name || "Song"}
                    </Text>
                  </TouchableOpacity>

                  {/* Large Return to Playing Button */}
                  <TouchableOpacity
                    style={styles.returnToPlayingBtn}
                    onPress={() => {
                      if (playingTrackId) {
                        saveEvents(
                          events.map((e) =>
                            e.id === activeEvent.id
                              ? { ...e, activeTrackId: playingTrackId }
                              : e,
                          ),
                        );
                      }
                    }}
                    activeOpacity={0.8}
                  >
                    <FontAwesome
                      name="undo"
                      size={14}
                      color={Theme.colors.text}
                    />
                    <Text
                      style={styles.returnToPlayingBtnText}
                      numberOfLines={1}
                    >
                      Back to Playing: {playingTrack?.name || "Current Song"}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}

              <View style={styles.actionsGrid}>
                {!isAnotherTrackPlaying && (
                  <>
                    {/* Start / Resume Show */}
                    {!autoPlay ? (
                      <TouchableOpacity
                        style={[
                          styles.actionBtn,
                          { backgroundColor: Theme.colors.success },
                        ]}
                        onPress={startShow}
                        activeOpacity={0.8}
                      >
                        <FontAwesome name="play" size={14} color="#fff" />
                        <Text style={styles.actionBtnText}>
                          {pausedElapsed > 0 ? "Resume Show" : "Start Show"}
                        </Text>
                      </TouchableOpacity>
                    ) : (
                      <TouchableOpacity
                        style={[
                          styles.actionBtn,
                          { backgroundColor: Theme.colors.warning },
                        ]}
                        onPress={pauseShow}
                        activeOpacity={0.8}
                      >
                        <FontAwesome name="pause" size={14} color="#fff" />
                        <Text style={styles.actionBtnText}>Pause Show</Text>
                      </TouchableOpacity>
                    )}

                    {/* Reset */}
                    <TouchableOpacity
                      style={[
                        styles.actionBtn,
                        { backgroundColor: Theme.colors.gray },
                      ]}
                      onPress={resetShow}
                      activeOpacity={0.8}
                    >
                      <FontAwesome name="refresh" size={14} color="#fff" />
                      <Text style={styles.actionBtnText}>Reset</Text>
                    </TouchableOpacity>
                  </>
                )}

                {/* Force Live-Reactive */}
                <TouchableOpacity
                  style={[
                    styles.actionBtn,
                    {
                      backgroundColor:
                        activePortionId === "LIVE"
                          ? Theme.colors.primaryDark
                          : Theme.colors.primary,
                    },
                  ]}
                  onPress={manualLiveFallback}
                  activeOpacity={0.8}
                >
                  <FontAwesome name="bolt" size={14} color="#fff" />
                  <Text style={styles.actionBtnText}>Live Reactive</Text>
                </TouchableOpacity>

                {/* Blackout */}
                <TouchableOpacity
                  style={[
                    styles.actionBtn,
                    { backgroundColor: Theme.colors.danger },
                  ]}
                  onPress={manualBlackout}
                  activeOpacity={0.8}
                >
                  <FontAwesome name="power-off" size={14} color="#fff" />
                  <Text style={styles.actionBtnText}>Blackout</Text>
                </TouchableOpacity>
              </View>

              {/* Auto-advance status hint */}
              <Text style={styles.autoAdvanceHint}>
                {autoPlay
                  ? "Auto-advancing on schedule — tapping any control below pauses it."
                  : "Auto-advance paused — tap a portion manually, or Start/Resume Show to follow the schedule."}
              </Text>
            </View>

            {/* Cue Cards Section */}
            <Text style={styles.subheading}>Show Cues (Tap to Trigger)</Text>
            {activePortions.map((p) => {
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
                  onPress={() => manualTrigger(p)}
                  activeOpacity={0.7}
                >
                  <View style={styles.cueLeft}>
                    <View
                      style={[
                        styles.cueIconCircle,
                        {
                          backgroundColor: isActive
                            ? Theme.colors.primary
                            : Theme.colors.surfaceSecondary,
                        },
                      ]}
                    >
                      <FontAwesome
                        name="play"
                        size={12}
                        color={isActive ? "#fff" : Theme.colors.primary}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cueTitle}>{p.label}</Text>
                      <Text style={styles.cueSubtitle}>
                        {mmss(p.startTime)} - {mmss(p.startTime + p.duration)} (
                        {p.duration}s) •{" "}
                        {PORTION_TYPES.find((t) => t.id === p.type)?.label} •{" "}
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

            {activePortions.length === 0 && (
              <View style={styles.card}>
                <Text style={styles.emptyMessage}>
                  No cue portions yet. Switch to the Authoring tab to add cues!
                </Text>
              </View>
            )}
          </View>
        )}

        {/* ======================= AUTHORING VIEW ======================= */}
        {view === "author" && (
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
                <View style={{ alignItems: "flex-end", gap: 6 }}>
                  <Text style={styles.durationSummaryText}>
                    Total: {mmss(totalDuration)}
                  </Text>
                  <TouchableOpacity
                    style={styles.deleteEventButton}
                    onPress={() => deleteEvent(activeEvent.id)}
                  >
                    <Text style={styles.deleteEventButtonText}>
                      Delete Event
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Audio File Path for Plain (Single Performance) Event */}
              {!activeEvent.tracks ? (
                <View
                  style={{
                    marginTop: 12,
                    borderTopWidth: 1,
                    borderTopColor: Theme.colors.border,
                    paddingTop: 10,
                  }}
                >
                  <View
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: 4,
                    }}
                  >
                    <Text style={styles.inputLabel}>AUDIO FILE PATH</Text>
                    {activeEvent.audioPath ? (
                      <Text
                        style={{
                          fontSize: 10,
                          color: Theme.colors.success,
                          fontWeight: "600" as any,
                        }}
                      >
                        ✓ Path configured
                      </Text>
                    ) : (
                      <Text
                        style={{
                          fontSize: 10,
                          color: Theme.colors.warning,
                          fontWeight: "600" as any,
                        }}
                      >
                        No path set
                      </Text>
                    )}
                  </View>
                  <TextInput
                    style={[styles.lightTextInput, { fontSize: 12 }]}
                    value={activeEvent.audioPath || ""}
                    onChangeText={(val) =>
                      updateEventAudioPath(activeEvent.id, val)
                    }
                    placeholder="e.g. Dance audio/track.wav or song.wav"
                    placeholderTextColor={Theme.colors.textSecondary}
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                  <View
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginTop: 6,
                    }}
                  >
                    <Text
                      style={[
                        styles.autoAdvanceHint,
                        { flex: 1, marginRight: 8, marginTop: 0 },
                      ]}
                    >
                      Folder & filename (e.g. Vocal audio/song.wav) or bare
                      filename. Stored locally.
                    </Text>
                    <TouchableOpacity
                      style={styles.convertEventBtn}
                      onPress={convertEventToGrouped}
                    >
                      <FontAwesome
                        name="list"
                        size={10}
                        color={Theme.colors.primary}
                      />
                      <Text style={styles.convertEventBtnText}>
                        Convert to Songs Collection
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ) : null}
            </View>

            {/* Songs-in-Event section (for grouped events) */}
            {activeEvent.tracks && (
              <View style={styles.card}>
                <View style={styles.cardHeaderRow}>
                  <Text style={styles.cardTitle}>Songs in this event</Text>
                  <TouchableOpacity
                    style={styles.addTrackButton}
                    onPress={openAddSongModal}
                  >
                    <FontAwesome
                      name="plus"
                      size={12}
                      color={Theme.colors.white}
                    />
                    <Text style={styles.addTrackButtonText}>Add song</Text>
                  </TouchableOpacity>
                </View>

                {activeEvent.tracks.map((t) => {
                  const isEditing = t.id === activeEvent.activeTrackId;
                  return (
                    <View
                      key={t.id}
                      style={[
                        styles.trackRow,
                        {
                          borderLeftColor: isEditing
                            ? Theme.colors.neonRose
                            : Theme.colors.border,
                        },
                      ]}
                    >
                      <View style={{ flex: 1, gap: 4 }}>
                        <Text
                          style={[
                            styles.inputLabel,
                            { fontSize: 9, marginBottom: 0 },
                          ]}
                        >
                          SONG NAME
                        </Text>
                        <TextInput
                          style={[
                            styles.lightTextInput,
                            { fontSize: 13, fontWeight: "600" as any },
                          ]}
                          value={t.name}
                          onChangeText={(val) => renameTrack(t.id, val)}
                          placeholder="Song name"
                          placeholderTextColor={Theme.colors.textSecondary}
                        />
                        <View style={{ marginTop: 2 }}>
                          <Text
                            style={[
                              styles.inputLabel,
                              { fontSize: 9, marginBottom: 2 },
                            ]}
                          >
                            AUDIO FILE PATH
                          </Text>
                          <TextInput
                            style={[styles.lightTextInput, { fontSize: 11 }]}
                            value={t.audioPath}
                            onChangeText={(val) => updateTrackPath(t.id, val)}
                            placeholder="e.g. Vocal audio/song.wav or song.wav"
                            placeholderTextColor={Theme.colors.textSecondary}
                            autoCapitalize="none"
                            autoCorrect={false}
                          />
                        </View>
                      </View>
                      <View style={{ gap: 4, alignItems: "flex-end" }}>
                        <TouchableOpacity
                          style={[
                            styles.editSeqButton,
                            isEditing && styles.editSeqButtonActive,
                          ]}
                          onPress={() => setActiveTrackForEditing(t.id)}
                        >
                          <Text
                            style={[
                              styles.editSeqButtonText,
                              isEditing && styles.editSeqButtonTextActive,
                            ]}
                          >
                            {isEditing ? "Editing ✓" : "Edit sequence"}
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.deletePortionButton}
                          onPress={() => deleteTrack(t.id)}
                        >
                          <FontAwesome
                            name="trash"
                            size={12}
                            color={Theme.colors.danger}
                          />
                        </TouchableOpacity>
                      </View>
                    </View>
                  );
                })}

                {activeEvent.tracks.length === 0 && (
                  <Text style={[styles.emptyMessage, { paddingVertical: 8 }]}>
                    No songs yet — click "Add song" to specify a song and audio
                    path.
                  </Text>
                )}
                <Text style={[styles.autoAdvanceHint, { marginTop: 8 }]}>
                  Click "Edit sequence" on a song to author its timeline below —
                  each song's timeline is independent. To load & play a song for
                  real, use the Live / Showtime tab.
                </Text>
              </View>
            )}

            {/* Portions Editor List */}
            {activePortions.map((p, idx) => {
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
                        onChangeText={(val) =>
                          updatePortion(p.id, "label", val)
                        }
                        placeholder="e.g. Intro / Chorus"
                        placeholderTextColor={Theme.colors.textSecondary}
                      />
                    </View>

                    {/* Move up/down, preview, pause, resume & delete */}
                    <View style={styles.portionOrderActions}>
                      <TouchableOpacity
                        style={[
                          styles.previewActionButton,
                          { backgroundColor: "#065F46" },
                        ]}
                        onPress={() => previewPortion(p)}
                      >
                        <FontAwesome name="play" size={10} color="#fff" />
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[
                          styles.previewActionButton,
                          { backgroundColor: "#92400E" },
                        ]}
                        onPress={() => sendCommand({ cmd: "pause_event" })}
                      >
                        <FontAwesome name="pause" size={10} color="#fff" />
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[
                          styles.previewActionButton,
                          { backgroundColor: "#1E40AF" },
                        ]}
                        onPress={() => sendCommand({ cmd: "resume_event" })}
                      >
                        <FontAwesome
                          name="step-forward"
                          size={10}
                          color="#fff"
                        />
                      </TouchableOpacity>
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
                          idx === activePortions.length - 1 &&
                            styles.buttonDisabled,
                        ]}
                        onPress={() => movePortion(p.id, 1)}
                        disabled={idx === activePortions.length - 1}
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

                  {/* Timing row */}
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
                          handleStartTimeBlur(
                            p.id,
                            p.startTime,
                            e.nativeEvent.text,
                          )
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
                        <Text style={styles.hintText}>Seconds (≥ 1s)</Text>
                      </View>
                      <TextInput
                        style={styles.lightTextInput}
                        keyboardType="numeric"
                        defaultValue={p.duration.toString()}
                        onEndEditing={(e) =>
                          handleDurationBlur(
                            p.id,
                            p.duration,
                            e.nativeEvent.text,
                          )
                        }
                        placeholder="30"
                        placeholderTextColor={Theme.colors.textSecondary}
                      />
                    </View>
                  </View>

                  {/* Type & Sequence dropdowns */}
                  <View style={styles.twoColumnRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.inputLabel}>Reactivity Type</Text>
                      <TouchableOpacity
                        style={styles.dropdownSelector}
                        onPress={() =>
                          setPickerModal({
                            visible: true,
                            portionId: p.id,
                            kind: "type",
                          })
                        }
                      >
                        <Text
                          style={styles.dropdownSelectorText}
                          numberOfLines={1}
                        >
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
                            kind: "sequence",
                          })
                        }
                      >
                        <Text
                          style={styles.dropdownSelectorText}
                          numberOfLines={1}
                        >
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

                  {/* Type description */}
                  <Text style={styles.typeDescriptionText}>
                    💡 {PORTION_TYPES.find((t) => t.id === p.type)?.desc}
                  </Text>
                </View>
              );
            })}

            {/* Add Portion Button */}
            <TouchableOpacity style={styles.addPortionBtn} onPress={addPortion}>
              <FontAwesome name="plus" size={14} color={Theme.colors.white} />
              <Text style={styles.addPortionBtnText}>Add Cue Portion</Text>
            </TouchableOpacity>

            {/* Raw JSON File & State Recovery Management Card */}
            <View
              style={[
                styles.card,
                {
                  marginTop: 24,
                  backgroundColor: Theme.colors.white,
                  borderColor: Theme.colors.border,
                  borderWidth: 1,
                },
              ]}
            >
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                  marginBottom: 6,
                }}
              >
                <FontAwesome
                  name="database"
                  size={14}
                  color={Theme.colors.primary}
                />
                <Text style={styles.cardSectionTitle}>
                  State Recovery & JSON File Management
                </Text>
              </View>
              <Text
                style={[
                  styles.autoAdvanceHint,
                  { marginBottom: 14, lineHeight: 18 },
                ]}
              >
                All events, songs, portion timings, and sequences are saved locally
                and survive browser or app restarts. You can also save or load raw
                JSON files to export, restore, or backup state across devices.
              </Text>

              {/* Action Buttons Row */}
              <View
                style={{
                  flexDirection: "row",
                  flexWrap: "wrap",
                  gap: 8,
                  marginBottom: 12,
                }}
              >
                <TouchableOpacity
                  style={[
                    styles.actionBtn,
                    {
                      flex: 1,
                      minWidth: 140,
                      backgroundColor: Theme.colors.surfaceSecondary,
                      borderColor: Theme.colors.border,
                      borderWidth: 1,
                      paddingVertical: 10,
                    },
                  ]}
                  onPress={handleDownloadConfigFile}
                >
                  <FontAwesome
                    name="download"
                    size={13}
                    color={Theme.colors.text}
                  />
                  <Text
                    style={[
                      styles.actionBtnText,
                      { color: Theme.colors.text, fontSize: 12 },
                    ]}
                  >
                    Save JSON File
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.actionBtn,
                    {
                      flex: 1,
                      minWidth: 140,
                      backgroundColor: Theme.colors.surfaceSecondary,
                      borderColor: Theme.colors.border,
                      borderWidth: 1,
                      paddingVertical: 10,
                    },
                  ]}
                  onPress={handlePickAndLoadConfigFile}
                >
                  <FontAwesome
                    name="folder-open"
                    size={13}
                    color={Theme.colors.text}
                  />
                  <Text
                    style={[
                      styles.actionBtnText,
                      { color: Theme.colors.text, fontSize: 12 },
                    ]}
                  >
                    Load JSON File
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.actionBtn,
                    {
                      flex: 1,
                      minWidth: 140,
                      backgroundColor: Theme.colors.surfaceSecondary,
                      borderColor: Theme.colors.border,
                      borderWidth: 1,
                      paddingVertical: 10,
                    },
                  ]}
                  onPress={handleOpenRawJsonModal}
                >
                  <FontAwesome
                    name="code"
                    size={13}
                    color={Theme.colors.primary}
                  />
                  <Text
                    style={[
                      styles.actionBtnText,
                      { color: Theme.colors.primary, fontSize: 12 },
                    ]}
                  >
                    View / Edit JSON
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Restore Defaults Button */}
              <TouchableOpacity
                style={[styles.restoreDefaultsBtn, { alignSelf: "center", marginTop: 4 }]}
                onPress={restoreDefaultEvents}
              >
                <FontAwesome
                  name="refresh"
                  size={12}
                  color={Theme.colors.textSecondary}
                />
                <Text style={styles.restoreDefaultsBtnText}>
                  Restore Pre-Loaded Production Defaults
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* ======================= PATTERN LIBRARY VIEW ======================= */}
        {view === "patterns" && (
          <View style={styles.sectionContainer}>
            <View style={styles.card}>
              <Text style={styles.cardSectionTitle}>Pattern Library</Text>
              <Text style={styles.autoAdvanceHint}>
                Tap any pattern to force it onto the real panels right now,
                regardless of which event/song is loaded or what the Live
                schedule is doing. Tapping here pauses auto-advance, same as any
                other manual override.
              </Text>
            </View>

            <View style={styles.patternsGrid}>
              {SEQUENCES.map((s) => {
                const isActive = activeManualSequence === s.id;
                return (
                  <TouchableOpacity
                    key={s.id}
                    style={[
                      styles.patternCard,
                      isActive && styles.patternCardActive,
                    ]}
                    onPress={() => triggerPattern(s)}
                    activeOpacity={0.7}
                  >
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 10,
                      }}
                    >
                      <View
                        style={[
                          styles.cueIconCircle,
                          {
                            backgroundColor: isActive
                              ? Theme.colors.primary
                              : Theme.colors.surfaceSecondary,
                            width: 28,
                            height: 28,
                            borderRadius: 14,
                          },
                        ]}
                      >
                        <FontAwesome
                          name="play"
                          size={10}
                          color={isActive ? "#fff" : Theme.colors.primary}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.patternLabel}>{s.label}</Text>
                        {isActive && (
                          <Text style={styles.patternActiveText}>ACTIVE</Text>
                        )}
                      </View>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}
          </>
        )}

        {/* Footer */}
        <View style={styles.footerContainer}>
          <Text style={styles.footerText}>
            Server Target: {blccWs.getUrl()}
          </Text>
          <Text style={styles.footerSubText}>
            Commands: normal_mode, stream_mode, trigger_portion, start_event,
            force_live_reactive, blackout, load_track
          </Text>
          <Text style={styles.footerSubText}>
            Event/portion data is saved locally on this device.
          </Text>
        </View>
      </ScrollView>

      {/* Add Event Modal */}
      <Modal
        visible={addEventModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setAddEventModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalTitle}>Add New Event</Text>
              <TouchableOpacity onPress={() => setAddEventModalVisible(false)}>
                <FontAwesome
                  name="times"
                  size={18}
                  color={Theme.colors.textSecondary}
                />
              </TouchableOpacity>
            </View>

            <Text style={styles.inputLabel}>EVENT NAME</Text>
            <TextInput
              style={styles.modalInput}
              value={newEventName}
              onChangeText={setNewEventName}
              placeholder="e.g. Dance - Finale or Drama"
              placeholderTextColor={Theme.colors.textSecondary}
            />

            <Text style={styles.inputLabel}>EVENT TYPE</Text>
            <View style={styles.modalButtonGroup}>
              <TouchableOpacity
                style={[
                  styles.modalTypeBtn,
                  newEventType === "plain" && styles.modalTypeBtnActive,
                ]}
                onPress={() => setNewEventType("plain")}
              >
                <FontAwesome
                  name="music"
                  size={14}
                  color={
                    newEventType === "plain"
                      ? Theme.colors.primary
                      : Theme.colors.textSecondary
                  }
                  style={{ marginBottom: 4 }}
                />
                <Text
                  style={[
                    styles.modalTypeBtnText,
                    newEventType === "plain" && styles.modalTypeBtnTextActive,
                  ]}
                >
                  Single Performance
                </Text>
                <Text
                  style={{
                    fontSize: 9,
                    color: Theme.colors.textSecondary,
                    textAlign: "center",
                    marginTop: 2,
                  }}
                >
                  One audio file with multi-cue timeline
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.modalTypeBtn,
                  newEventType === "grouped" && styles.modalTypeBtnActive,
                ]}
                onPress={() => setNewEventType("grouped")}
              >
                <FontAwesome
                  name="list"
                  size={14}
                  color={
                    newEventType === "grouped"
                      ? Theme.colors.primary
                      : Theme.colors.textSecondary
                  }
                  style={{ marginBottom: 4 }}
                />
                <Text
                  style={[
                    styles.modalTypeBtnText,
                    newEventType === "grouped" && styles.modalTypeBtnTextActive,
                  ]}
                >
                  Song Collection
                </Text>
                <Text
                  style={{
                    fontSize: 9,
                    color: Theme.colors.textSecondary,
                    textAlign: "center",
                    marginTop: 2,
                  }}
                >
                  Multiple songs / tracks in one tab
                </Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.inputLabel}>
              {newEventType === "plain"
                ? "AUDIO FILE PATH"
                : "FIRST SONG AUDIO FILE PATH (OPTIONAL)"}
            </Text>
            <TextInput
              style={styles.modalInput}
              value={newEventAudioPath}
              onChangeText={setNewEventAudioPath}
              placeholder="e.g. Vocal audio/song.wav or song.wav"
              placeholderTextColor={Theme.colors.textSecondary}
              autoCapitalize="none"
              autoCorrect={false}
            />
            <Text style={[styles.autoAdvanceHint, { marginBottom: 16 }]}>
              💡 Subfolder & filename (e.g. Vocal audio/song.wav) or bare
              filename. All saved to local storage.
            </Text>

            <View style={styles.modalActionsRow}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setAddEventModalVisible(false)}
              >
                <Text style={styles.modalCancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalConfirmBtn}
                onPress={handleCreateEvent}
              >
                <Text style={styles.modalConfirmBtnText}>Create Event</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Add Song Modal */}
      <Modal
        visible={addSongModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setAddSongModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalTitle}>
                Add Song to {activeEvent?.name || "Event"}
              </Text>
              <TouchableOpacity onPress={() => setAddSongModalVisible(false)}>
                <FontAwesome
                  name="times"
                  size={18}
                  color={Theme.colors.textSecondary}
                />
              </TouchableOpacity>
            </View>

            <Text style={styles.inputLabel}>SONG / TRACK NAME</Text>
            <TextInput
              style={styles.modalInput}
              value={newSongName}
              onChangeText={setNewSongName}
              placeholder="e.g. Song Title or Vocal 14"
              placeholderTextColor={Theme.colors.textSecondary}
            />

            <Text style={styles.inputLabel}>AUDIO FILE PATH</Text>
            <TextInput
              style={styles.modalInput}
              value={newSongAudioPath}
              onChangeText={setNewSongAudioPath}
              placeholder="e.g. Vocal audio/song.wav or song.wav"
              placeholderTextColor={Theme.colors.textSecondary}
              autoCapitalize="none"
              autoCorrect={false}
            />
            <Text style={[styles.autoAdvanceHint, { marginBottom: 16 }]}>
              💡 Subfolder & filename (e.g. Vocal audio/song.wav) or bare
              filename on the host server PC.
            </Text>

            <View style={styles.modalActionsRow}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setAddSongModalVisible(false)}
              >
                <Text style={styles.modalCancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalConfirmBtn}
                onPress={handleCreateSong}
              >
                <Text style={styles.modalConfirmBtnText}>Add Song</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Picker Modal */}
      <Modal
        visible={pickerModal.visible}
        transparent
        animationType="fade"
        onRequestClose={() =>
          setPickerModal({ visible: false, portionId: "", kind: "type" })
        }
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalTitle}>
                {pickerModal.kind === "type"
                  ? "Select Reactivity Type"
                  : "Select Lighting Sequence"}
              </Text>
              <TouchableOpacity
                onPress={() =>
                  setPickerModal({
                    visible: false,
                    portionId: "",
                    kind: "type",
                  })
                }
              >
                <FontAwesome
                  name="times"
                  size={18}
                  color={Theme.colors.textSecondary}
                />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 360 }}>
              {pickerModal.kind === "type"
                ? PORTION_TYPES.map((t) => (
                    <TouchableOpacity
                      key={t.id}
                      style={styles.modalOptionRow}
                      onPress={() => {
                        updatePortion(pickerModal.portionId, "type", t.id);
                        setPickerModal({
                          visible: false,
                          portionId: "",
                          kind: "type",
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
                        updatePortion(pickerModal.portionId, "sequence", s.id);
                        setPickerModal({
                          visible: false,
                          portionId: "",
                          kind: "sequence",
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

      {/* Mode Switch Fail-Safe Confirmation Modal */}
      <Modal
        visible={modeConfirmVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setModeConfirmVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeaderRow}>
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
              >
                <FontAwesome
                  name="exclamation-triangle"
                  size={18}
                  color={
                    pendingTargetMode === "stream"
                      ? Theme.colors.error
                      : "#F59E0B"
                  }
                />
                <Text style={styles.modalTitle}>
                  {pendingTargetMode === "stream"
                    ? "Switch to Stream Mode?"
                    : "Switch to Normal Mode?"}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setModeConfirmVisible(false)}>
                <FontAwesome
                  name="times"
                  size={18}
                  color={Theme.colors.textSecondary}
                />
              </TouchableOpacity>
            </View>

            <View style={styles.confirmWarningBox}>
              <Text style={styles.confirmWarningBadge}>
                {pendingTargetMode === "stream"
                  ? "DANGEROUS ACTION — LIVE SHOW"
                  : "MODE CHANGE"}
              </Text>
              <Text style={styles.confirmWarningText}>
                {pendingTargetMode === "stream"
                  ? "Switching to Stream Mode will immediately stop track playback and switch lighting control to live instrument audio streaming. Only amplitude will be calculated for the instrument team.\n\nAre you sure you want to proceed?"
                  : "Switching to Normal Mode will stop live instrument stream capture and restore full track-based cue showtime playback.\n\nAre you sure you want to proceed?"}
              </Text>
            </View>

            <View style={styles.modalActionsRow}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setModeConfirmVisible(false)}
              >
                <Text style={styles.modalCancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.modalConfirmBtn,
                  pendingTargetMode === "stream"
                    ? { backgroundColor: Theme.colors.error }
                    : { backgroundColor: Theme.colors.primary },
                ]}
                onPress={confirmModeSwitch}
              >
                <Text style={styles.modalConfirmBtnText}>
                  {pendingTargetMode === "stream"
                    ? "Yes, Switch to Stream"
                    : "Yes, Switch to Normal"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Raw JSON Configuration & State Recovery Modal */}
      <Modal
        visible={rawJsonModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setRawJsonModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: "#161b22",
                borderColor: Theme.colors.border,
                borderWidth: 1,
                maxHeight: "85%",
                maxWidth: 680,
                width: "95%",
                alignSelf: "center",
              },
            ]}
          >
            {/* Header */}
            <View style={styles.modalHeaderRow}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <FontAwesome name="file-code-o" size={16} color={Theme.colors.primary} />
                <Text style={[styles.modalTitle, { color: "#fff" }]}>
                  Raw JSON Configuration & Recovery
                </Text>
              </View>
              <TouchableOpacity onPress={() => setRawJsonModalVisible(false)}>
                <FontAwesome name="times" size={18} color={Theme.colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <Text
              style={{
                fontSize: 12,
                color: Theme.colors.textSecondary,
                marginBottom: 10,
                lineHeight: 16,
              }}
            >
              Export or import the full stateful configuration (events, tracks, portion timings,
              and sequences). State is saved locally and survives restarts.
            </Text>

            {/* Quick Actions Row */}
            <View
              style={{
                flexDirection: "row",
                gap: 8,
                marginBottom: 10,
              }}
            >
              <TouchableOpacity
                style={[
                  styles.actionBtn,
                  {
                    flex: 1,
                    backgroundColor: Theme.colors.surfaceSecondary,
                    borderColor: Theme.colors.border,
                    borderWidth: 1,
                    paddingVertical: 8,
                  },
                ]}
                onPress={handleDownloadConfigFile}
              >
                <FontAwesome name="download" size={12} color={Theme.colors.text} />
                <Text style={[styles.actionBtnText, { color: Theme.colors.text, fontSize: 11 }]}>
                  Download .json
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.actionBtn,
                  {
                    flex: 1,
                    backgroundColor: Theme.colors.surfaceSecondary,
                    borderColor: Theme.colors.border,
                    borderWidth: 1,
                    paddingVertical: 8,
                  },
                ]}
                onPress={handlePickAndLoadConfigFile}
              >
                <FontAwesome name="folder-open" size={12} color={Theme.colors.text} />
                <Text style={[styles.actionBtnText, { color: Theme.colors.text, fontSize: 11 }]}>
                  Open File
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.actionBtn,
                  {
                    flex: 1,
                    backgroundColor: Theme.colors.surfaceSecondary,
                    borderColor: Theme.colors.border,
                    borderWidth: 1,
                    paddingVertical: 8,
                  },
                ]}
                onPress={() => {
                  try {
                    if (typeof navigator !== "undefined" && navigator.clipboard) {
                      navigator.clipboard.writeText(rawJsonText);
                      setIsCopied(true);
                      setTimeout(() => setIsCopied(false), 2000);
                    } else {
                      Alert.alert("Notice", "Select and copy the JSON text below.");
                    }
                  } catch {
                    Alert.alert("Notice", "Select and copy the JSON text below.");
                  }
                }}
              >
                <FontAwesome
                  name={isCopied ? "check" : "copy"}
                  size={12}
                  color={isCopied ? Theme.colors.success : Theme.colors.text}
                />
                <Text
                  style={[
                    styles.actionBtnText,
                    {
                      color: isCopied ? Theme.colors.success : Theme.colors.text,
                      fontSize: 11,
                    },
                  ]}
                >
                  {isCopied ? "Copied!" : "Copy"}
                </Text>
              </TouchableOpacity>
            </View>

            {/* Error banner if validation failed */}
            {jsonError && (
              <View
                style={{
                  backgroundColor: "rgba(248,81,73,0.15)",
                  borderColor: Theme.colors.error,
                  borderWidth: 1,
                  borderRadius: 6,
                  padding: 8,
                  marginBottom: 10,
                }}
              >
                <Text style={{ color: Theme.colors.error, fontSize: 11 }}>
                  ⚠️ {jsonError}
                </Text>
              </View>
            )}

            {/* JSON Code Editor / Viewer */}
            <TextInput
              style={{
                flex: 1,
                minHeight: 220,
                maxHeight: 360,
                backgroundColor: "#0d1117",
                borderColor: Theme.colors.border,
                borderWidth: 1,
                borderRadius: 8,
                padding: 12,
                color: "#58a6ff",
                fontFamily: "monospace",
                fontSize: 11,
                textAlignVertical: "top",
              }}
              multiline
              autoCapitalize="none"
              autoCorrect={false}
              value={rawJsonText}
              onChangeText={(text) => {
                setRawJsonText(text);
                setJsonError(null);
              }}
              placeholder="Paste raw JSON here..."
              placeholderTextColor={Theme.colors.textSecondary}
            />

            {/* Modal Actions */}
            <View
              style={{
                flexDirection: "row",
                justifyContent: "flex-end",
                gap: 10,
                marginTop: 14,
              }}
            >
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setRawJsonModalVisible(false)}
              >
                <Text style={styles.modalCancelBtnText}>Close</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modalConfirmBtn, { backgroundColor: Theme.colors.primary }]}
                onPress={handleApplyRawJson}
              >
                <FontAwesome name="check" size={13} color="#fff" />
                <Text style={[styles.modalConfirmBtnText, { marginLeft: 6 }]}>
                  Apply & Recover State
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Floating Live Showtime HUD when running / paused */}
      {serverMode === "normal" &&
        view === "live" &&
        (autoPlay || pausedElapsed > 0) && (
        <View style={styles.floatingHUD}>
          <View style={styles.floatingHUDContent}>
            <View style={{ flex: 1, marginRight: 10 }}>
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
              >
                <View
                  style={[
                    styles.pulseDot,
                    autoPlay ? styles.pulseDotActive : styles.pulseDotPaused,
                  ]}
                />
                <Text style={styles.floatingHUDTitle} numberOfLines={1}>
                  {activePortions.find((p) => p.id === activePortionId)
                    ?.label || activeEvent.name}
                </Text>
              </View>
              <Text style={styles.floatingHUDSubtitle}>
                {autoPlay ? "Live Show Running" : "Live Show Paused"}
              </Text>
            </View>
            <View style={styles.floatingHUDTimerBadge}>
              <Text style={styles.floatingHUDTimerText}>{mmss(elapsed)}</Text>
            </View>
            <TouchableOpacity
              style={[
                styles.floatingHUDBtn,
                {
                  backgroundColor: autoPlay
                    ? Theme.colors.warning
                    : Theme.colors.success,
                },
              ]}
              onPress={autoPlay ? pauseShow : startShow}
              activeOpacity={0.8}
            >
              <FontAwesome
                name={autoPlay ? "pause" : "play"}
                size={14}
                color="#fff"
              />
            </TouchableOpacity>
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

// ──────────────────────────────────────────────────────────────
// Styles
// ──────────────────────────────────────────────────────────────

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
      Platform.OS === "android" ? Theme.spacing["4xl"] : Theme.spacing["2xl"],
  },

  // Header
  header: {
    alignItems: "center",
    marginBottom: Theme.spacing.md,
  },
  title: {
    fontSize: Theme.fonts.size.title,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.primary,
    textAlign: "center",
    marginBottom: Theme.spacing.xs,
  },
  subtitle: {
    fontSize: Theme.fonts.size.sm,
    color: Theme.colors.textSecondary,
    textAlign: "center",
    marginBottom: Theme.spacing.sm,
  },

  // Standard Card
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
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Theme.spacing.md,
    gap: Theme.spacing.sm,
  },
  showtimeHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Theme.spacing.md,
    gap: 12,
  },
  showtimeTitleContainer: {
    flex: 1,
    minWidth: 0,
    marginRight: 8,
  },

  // Status Row
  statusRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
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

  // View Mode 3-Way Toggle
  tabToggleContainer: {
    flexDirection: "row",
    backgroundColor: Theme.colors.surfaceSecondary,
    borderRadius: Theme.borderRadius.lg,
    padding: 4,
    marginBottom: Theme.spacing.md,
    gap: 4,
  },
  tabToggleButton: {
    flex: 1,
    paddingVertical: 10,
    alignItems: "center",
    borderRadius: Theme.borderRadius.md,
  },
  tabToggleButtonActive: {
    backgroundColor: Theme.colors.white,
    ...Theme.shadows.sm,
  },
  tabToggleText: {
    color: Theme.colors.textSecondary,
    fontSize: Theme.fonts.size.xs,
    fontWeight: Theme.fonts.weight.semibold,
  },
  tabToggleTextActive: {
    color: Theme.colors.primary,
  },

  // Event Pills
  eventTabsContainer: {
    marginBottom: Theme.spacing.md,
  },
  eventTabsScroll: {
    flexDirection: "row",
    alignItems: "center",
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
    flexDirection: "row",
    alignItems: "center",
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

  // Elapsed Clock
  elapsedBadge: {
    backgroundColor: "#fff1f2",
    borderRadius: Theme.borderRadius.md,
    paddingVertical: 6,
    paddingHorizontal: 12,
    alignItems: "flex-end",
    borderWidth: 1,
    borderColor: Theme.colors.neonRose + "40",
    flexShrink: 0,
  },
  elapsedLabel: {
    fontSize: 9,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.neonRose,
    letterSpacing: 0.5,
    marginBottom: 1,
  },
  elapsedClock: {
    fontSize: 22,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.neonRose,
    fontVariant: ["tabular-nums"],
  },

  // Floating HUD when showtime is running
  floatingHUD: {
    position: "absolute",
    bottom: 12,
    left: 12,
    right: 12,
    backgroundColor: "#0f172a",
    borderRadius: Theme.borderRadius.lg,
    paddingVertical: 10,
    paddingHorizontal: 14,
    ...Theme.shadows.lg,
    elevation: 8,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.1)",
  },
  floatingHUDContent: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  pulseDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  pulseDotActive: {
    backgroundColor: "#22c55e",
  },
  pulseDotPaused: {
    backgroundColor: "#eab308",
  },
  floatingHUDTitle: {
    fontSize: 13,
    fontWeight: Theme.fonts.weight.bold,
    color: "#ffffff",
    flexShrink: 1,
  },
  floatingHUDSubtitle: {
    fontSize: 10,
    color: "#94a3b8",
    marginTop: 1,
  },
  floatingHUDTimerBadge: {
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: Theme.borderRadius.sm,
    marginRight: 10,
    borderWidth: 1,
    borderColor: "rgba(244, 63, 94, 0.3)",
  },
  floatingHUDTimerText: {
    fontSize: 18,
    fontWeight: Theme.fonts.weight.bold,
    color: "#f43f5e",
    fontVariant: ["tabular-nums"],
  },
  floatingHUDBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    justifyContent: "center",
    alignItems: "center",
  },

  // Auto-advance hint
  autoAdvanceHint: {
    fontSize: 11,
    color: Theme.colors.textSecondary,
    marginTop: 8,
    lineHeight: 16,
  },

  // Showtime Live Actions Grid
  actionsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  actionBtn: {
    flex: 1,
    minWidth: "46%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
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

  // Track Buttons (Live view — grouped events)
  trackButton: {
    backgroundColor: Theme.colors.surfaceSecondary,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: Theme.borderRadius.md,
    borderWidth: 1,
    borderColor: Theme.colors.border,
  },
  trackButtonActive: {
    backgroundColor: Theme.colors.neonRose,
    borderColor: Theme.colors.neonRose,
  },
  trackButtonPlaying: {
    borderColor: Theme.colors.success,
    borderWidth: 1.5,
    backgroundColor: "#F0FDF4",
  },
  trackButtonTextPlaying: {
    color: Theme.colors.success,
    fontWeight: "700" as any,
  },
  trackButtonStaged: {
    borderColor: Theme.colors.warning,
    borderWidth: 1.5,
    backgroundColor: "#FFFBEB",
  },
  playingPillBadge: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: Theme.borderRadius.full,
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.12)",
  },
  playingPillBadgeText: {
    color: "#000000", // Black text for high contrast
    fontSize: 9,
    fontWeight: "800" as any,
    letterSpacing: 0.5,
  },
  stagedPillBadge: {
    backgroundColor: "#FED7AA", // High contrast warm peach/orange
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: Theme.borderRadius.full,
    borderWidth: 1,
    borderColor: "#FDBA74",
  },
  stagedPillBadgeText: {
    color: "#000000", // Black text for high contrast
    fontSize: 9,
    fontWeight: "800" as any,
    letterSpacing: 0.5,
  },
  interruptedTrackBanner: {
    backgroundColor: "#FEF3C7",
    borderColor: "#F59E0B",
    borderWidth: 1,
    borderRadius: Theme.borderRadius.md,
    padding: 12,
    marginBottom: 12,
  },
  interruptedTrackTitle: {
    fontSize: Theme.fonts.size.xs,
    color: "#92400E",
  },
  interruptedTrackSubtitle: {
    fontSize: 11,
    color: "#B45309",
    marginTop: 2,
  },

  // Staged Switch Controls (Large & Spacious)
  stagedSwitchContainer: {
    gap: 12,
    marginBottom: 14,
  },
  stopAndStartLargeBtn: {
    backgroundColor: Theme.colors.danger,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    paddingVertical: 15,
    paddingHorizontal: 20,
    borderRadius: Theme.borderRadius.lg,
    ...Theme.shadows.md,
  },
  stopAndStartLargeBtnText: {
    color: Theme.colors.white,
    fontSize: Theme.fonts.size.sm,
    fontWeight: Theme.fonts.weight.bold,
    letterSpacing: 0.3,
  },
  returnToPlayingBtn: {
    backgroundColor: Theme.colors.surfaceSecondary,
    borderWidth: 1.5,
    borderColor: Theme.colors.border,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingVertical: 13,
    paddingHorizontal: 18,
    borderRadius: Theme.borderRadius.lg,
  },
  returnToPlayingBtnText: {
    color: Theme.colors.text,
    fontSize: Theme.fonts.size.sm,
    fontWeight: Theme.fonts.weight.bold,
  },
  trackButtonText: {
    fontSize: Theme.fonts.size.xs,
    fontWeight: Theme.fonts.weight.semibold,
    color: Theme.colors.text,
  },
  trackButtonTextActive: {
    color: Theme.colors.white,
  },

  // Load Track Button
  loadTrackButton: {
    backgroundColor: Theme.colors.info,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: Theme.borderRadius.md,
  },
  loadTrackButtonText: {
    color: Theme.colors.white,
    fontSize: Theme.fonts.size.xs,
    fontWeight: Theme.fonts.weight.bold,
  },

  // Cue Cards (Live)
  cueCard: {
    backgroundColor: Theme.colors.white,
    borderRadius: Theme.borderRadius.md,
    padding: Theme.spacing.md,
    borderLeftWidth: 4,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: Theme.spacing.sm,
    ...Theme.shadows.sm,
  },
  cueCardActive: {
    backgroundColor: "#EEF2FF",
    borderWidth: 1,
    borderColor: Theme.colors.primary,
  },
  cueLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
  },
  cueIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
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
    alignItems: "flex-end",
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

  // Authoring View
  eventRenameRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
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
    backgroundColor: "#FEE2E2",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Theme.borderRadius.sm,
  },
  deleteEventButtonText: {
    color: Theme.colors.danger,
    fontSize: 10,
    fontWeight: Theme.fonts.weight.bold,
  },

  // Track Management (Authoring - grouped events)
  addTrackButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: Theme.colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Theme.borderRadius.md,
  },
  addTrackButtonText: {
    color: Theme.colors.white,
    fontSize: Theme.fonts.size.xs,
    fontWeight: Theme.fonts.weight.bold,
  },
  trackRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 10,
    borderLeftWidth: 4,
    borderRadius: Theme.borderRadius.md,
    backgroundColor: Theme.colors.surfaceSecondary,
    marginBottom: 8,
  },
  editSeqButton: {
    backgroundColor: Theme.colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Theme.borderRadius.sm,
  },
  editSeqButtonActive: {
    backgroundColor: Theme.colors.neonRose,
    borderColor: Theme.colors.neonRose,
  },
  editSeqButtonText: {
    fontSize: 10,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.text,
  },
  editSeqButtonTextActive: {
    color: Theme.colors.white,
  },

  // Portion Cards (Authoring)
  portionCard: {
    borderLeftWidth: 4,
    gap: 10,
  },
  portionHeaderRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
  },
  portionOrderActions: {
    flexDirection: "row",
    gap: 4,
    flexWrap: "wrap",
    justifyContent: "flex-end",
  },
  previewActionButton: {
    width: 28,
    height: 28,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  orderActionButton: {
    backgroundColor: Theme.colors.surfaceSecondary,
    width: 30,
    height: 30,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: Theme.colors.border,
  },
  deletePortionButton: {
    backgroundColor: "#FEE2E2",
    width: 30,
    height: 30,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonDisabled: {
    opacity: 0.35,
  },
  twoColumnRow: {
    flexDirection: "row",
    gap: 10,
  },
  labelWithHint: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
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
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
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
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    ...Theme.shadows.sm,
  },
  addPortionBtnText: {
    color: Theme.colors.white,
    fontSize: Theme.fonts.size.sm,
    fontWeight: Theme.fonts.weight.bold,
  },

  // Pattern Library
  patternsGrid: {
    gap: 8,
  },
  patternCard: {
    backgroundColor: Theme.colors.white,
    borderRadius: Theme.borderRadius.md,
    padding: Theme.spacing.md,
    borderLeftWidth: 4,
    borderLeftColor: Theme.colors.primary,
    ...Theme.shadows.sm,
  },
  patternCardActive: {
    backgroundColor: "#EEF2FF",
    borderWidth: 1,
    borderColor: Theme.colors.primary,
  },
  patternLabel: {
    fontSize: Theme.fonts.size.sm,
    fontWeight: Theme.fonts.weight.semibold,
    color: Theme.colors.text,
  },
  patternActiveText: {
    fontSize: 9,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.primary,
    letterSpacing: 0.5,
    marginTop: 2,
  },

  // Empty state
  emptyMessage: {
    color: Theme.colors.textSecondary,
    fontSize: Theme.fonts.size.sm,
    textAlign: "center",
    paddingVertical: Theme.spacing.md,
  },

  // Footer
  footerContainer: {
    marginTop: Theme.spacing.lg,
    alignItems: "center",
    gap: 4,
  },
  footerText: {
    fontSize: 11,
    color: Theme.colors.textSecondary,
  },
  footerSubText: {
    fontSize: 10,
    color: Theme.colors.textSecondary,
    textAlign: "center",
  },

  // Modal
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    padding: Theme.spacing.lg,
  },
  modalCard: {
    backgroundColor: Theme.colors.white,
    borderRadius: Theme.borderRadius.lg,
    padding: Theme.spacing.lg,
    ...Theme.shadows.lg,
  },
  modalHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Theme.spacing.md,
  },
  modalTitle: {
    fontSize: Theme.fonts.size.md,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.text,
  },
  modalOptionRow: {
    flexDirection: "row",
    alignItems: "center",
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

  // Modal Inputs & Buttons
  modalInput: {
    backgroundColor: Theme.colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    borderRadius: Theme.borderRadius.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: Theme.fonts.size.sm,
    color: Theme.colors.text,
    marginBottom: 12,
  },
  modalButtonGroup: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 14,
  },
  modalTypeBtn: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: Theme.borderRadius.md,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    alignItems: "center",
    backgroundColor: Theme.colors.surfaceSecondary,
  },
  modalTypeBtnActive: {
    borderColor: Theme.colors.primary,
    backgroundColor: "#EEF2FF",
  },
  modalTypeBtnText: {
    fontSize: 12,
    fontWeight: "600" as any,
    color: Theme.colors.textSecondary,
  },
  modalTypeBtnTextActive: {
    color: Theme.colors.primary,
  },
  modalActionsRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
    marginTop: 8,
  },
  modalCancelBtn: {
    paddingVertical: 9,
    paddingHorizontal: 16,
    borderRadius: Theme.borderRadius.md,
    borderWidth: 1,
    borderColor: Theme.colors.border,
  },
  modalCancelBtnText: {
    fontSize: 13,
    color: Theme.colors.textSecondary,
    fontWeight: "600" as any,
  },
  modalConfirmBtn: {
    paddingVertical: 9,
    paddingHorizontal: 18,
    borderRadius: Theme.borderRadius.md,
    backgroundColor: Theme.colors.primary,
  },
  modalConfirmBtnText: {
    fontSize: 13,
    color: Theme.colors.white,
    fontWeight: "600" as any,
  },

  // Event Conversion & Reset Buttons
  convertEventBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: Theme.borderRadius.sm,
    backgroundColor: "#EEF2FF",
    borderWidth: 1,
    borderColor: "#C7D2FE",
  },
  convertEventBtnText: {
    fontSize: 10,
    fontWeight: "600" as any,
    color: Theme.colors.primary,
  },
  restoreDefaultsBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: Theme.borderRadius.full,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    backgroundColor: Theme.colors.surfaceSecondary,
  },
  restoreDefaultsBtnText: {
    fontSize: 12,
    color: Theme.colors.textSecondary,
    fontWeight: "500" as any,
  },

  // Operating Mode Switch
  modeSwitchCard: {
    backgroundColor: Theme.colors.surface,
    borderRadius: Theme.borderRadius.lg,
    padding: 14,
    marginBottom: Theme.spacing.md,
    ...Theme.shadows.sm,
    borderWidth: 1,
    borderColor: Theme.colors.border,
  },
  modeSwitchHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  modeSwitchTitle: {
    fontSize: 11,
    fontWeight: "700" as any,
    color: Theme.colors.textSecondary,
    letterSpacing: 0.8,
  },
  modeStatusBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Theme.borderRadius.full,
  },
  modeStatusBadgeNormal: {
    backgroundColor: "#EEF2FF",
    borderColor: "#C7D2FE",
    borderWidth: 1,
  },
  modeStatusBadgeStream: {
    backgroundColor: "#FEE2E2",
    borderColor: "#FECACA",
    borderWidth: 1,
  },
  modeStatusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  modeStatusDotNormal: {
    backgroundColor: Theme.colors.primary,
  },
  modeStatusDotStream: {
    backgroundColor: Theme.colors.error,
  },
  modeStatusBadgeText: {
    fontSize: 10,
    fontWeight: "700" as any,
  },
  modeStatusBadgeTextNormal: {
    color: Theme.colors.primary,
  },
  modeStatusBadgeTextStream: {
    color: Theme.colors.error,
  },
  modeToggleGroup: {
    flexDirection: "row",
    gap: 8,
    backgroundColor: Theme.colors.surfaceSecondary,
    padding: 4,
    borderRadius: Theme.borderRadius.md,
  },
  modeToggleButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 10,
    borderRadius: Theme.borderRadius.sm,
  },
  modeToggleButtonActiveNormal: {
    backgroundColor: Theme.colors.primary,
    ...Theme.shadows.sm,
  },
  modeToggleButtonActiveStream: {
    backgroundColor: "#DC2626",
    ...Theme.shadows.sm,
  },
  modeToggleText: {
    fontSize: Theme.fonts.size.sm,
    fontWeight: "600" as any,
    color: Theme.colors.textSecondary,
  },
  modeToggleTextActive: {
    color: Theme.colors.white,
  },

  // Stream Mode Dedicated View
  streamModeCard: {
    backgroundColor: Theme.colors.surface,
    borderRadius: Theme.borderRadius.xl,
    padding: Theme.spacing.lg,
    alignItems: "center",
    ...Theme.shadows.md,
    borderWidth: 1,
    borderColor: Theme.colors.border,
  },
  streamLiveBadgeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FEF2F2",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Theme.borderRadius.full,
    borderWidth: 1,
    borderColor: "#FCA5A5",
    marginBottom: Theme.spacing.lg,
  },
  streamPulseOuter: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: "#FECACA",
    alignItems: "center",
    justifyContent: "center",
  },
  streamPulseInner: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#DC2626",
  },
  streamLiveText: {
    fontSize: 11,
    fontWeight: "800" as any,
    color: "#DC2626",
    letterSpacing: 0.8,
  },
  streamMessageHighlight: {
    alignItems: "center",
    backgroundColor: "#FFF1F2",
    borderWidth: 1.5,
    borderColor: "#FDA4AF",
    borderRadius: Theme.borderRadius.lg,
    padding: Theme.spacing.lg,
    width: "100%",
    marginBottom: Theme.spacing.lg,
  },
  streamPrimaryMessage: {
    fontSize: Theme.fonts.size.lg,
    fontWeight: "800" as any,
    color: "#9F1239",
    textAlign: "center",
    lineHeight: 26,
    marginBottom: 8,
    textTransform: "capitalize",
  },
  streamSubMessage: {
    fontSize: Theme.fonts.size.xs,
    color: "#881337",
    textAlign: "center",
    lineHeight: 18,
    opacity: 0.85,
  },
  streamPipelineContainer: {
    width: "100%",
    backgroundColor: Theme.colors.surfaceSecondary,
    borderRadius: Theme.borderRadius.md,
    padding: Theme.spacing.md,
    gap: 12,
    marginBottom: Theme.spacing.lg,
  },
  streamPipelineItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  streamPipelineIcon: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: Theme.colors.surface,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: Theme.colors.border,
  },
  streamPipelineLabel: {
    fontSize: 10,
    fontWeight: "700" as any,
    color: Theme.colors.textSecondary,
    letterSpacing: 0.5,
  },
  streamPipelineValue: {
    fontSize: Theme.fonts.size.sm,
    fontWeight: "600" as any,
    color: Theme.colors.text,
  },
  streamActionSection: {
    width: "100%",
    marginBottom: Theme.spacing.lg,
  },
  streamActionTitle: {
    fontSize: 11,
    fontWeight: "700" as any,
    color: Theme.colors.textSecondary,
    letterSpacing: 0.8,
    marginBottom: 8,
    textAlign: "center",
  },
  streamActionRow: {
    flexDirection: "row",
    gap: 10,
  },
  streamActionButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 12,
    borderRadius: Theme.borderRadius.md,
    ...Theme.shadows.sm,
  },
  streamActionButtonText: {
    color: "#fff",
    fontSize: Theme.fonts.size.sm,
    fontWeight: "700" as any,
  },
  streamReturnButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    width: "100%",
    paddingVertical: 12,
    borderRadius: Theme.borderRadius.md,
    borderWidth: 1.5,
    borderColor: Theme.colors.primary,
    backgroundColor: "#EEF2FF",
  },
  streamReturnButtonText: {
    color: Theme.colors.primary,
    fontSize: Theme.fonts.size.sm,
    fontWeight: "700" as any,
  },

  // Fail-Safe Confirmation Modal
  confirmWarningBox: {
    backgroundColor: "#FFFBEB",
    borderWidth: 1,
    borderColor: "#FCD34D",
    borderRadius: Theme.borderRadius.md,
    padding: Theme.spacing.md,
    marginBottom: Theme.spacing.md,
  },
  confirmWarningBadge: {
    fontSize: 10,
    fontWeight: "800" as any,
    color: "#B45309",
    letterSpacing: 0.8,
    marginBottom: 6,
  },
  confirmWarningText: {
    fontSize: Theme.fonts.size.sm,
    color: "#92400E",
    lineHeight: 20,
  },
});
