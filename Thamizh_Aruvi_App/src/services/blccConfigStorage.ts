import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import defaultConfigFile from "../../backdrop_events_config.json";

// ──────────────────────────────────────────────────────────────
// Schema & Interfaces
// ──────────────────────────────────────────────────────────────

export interface Portion {
  id: string;
  label: string;
  startTime: number;
  duration: number;
  type: string;
  sequence: string;
}

export interface Track {
  id: string;
  name: string;
  audioPath: string;
  portions: Portion[];
}

export interface CueEvent {
  id: string;
  name: string;
  portions: Portion[];
  audioPath?: string;
  tracks?: Track[];
  activeTrackId?: string | null;
}

export interface BLCCConfig {
  schemaVersion: number;
  appName: string;
  lastModified: string;
  serverMode: "normal" | "stream";
  activeEventId: string;
  events: CueEvent[];
}

export interface ConfigValidationResult {
  valid: boolean;
  config?: BLCCConfig;
  errors: string[];
}

// ──────────────────────────────────────────────────────────────
// Storage Keys
// ──────────────────────────────────────────────────────────────

export const BLCC_CONFIG_STORAGE_KEY = "@backdrop_blcc_config_v1";
export const LEGACY_EVENTS_STORAGE_KEY = "@backdrop_cue_events_v4";
export const LEGACY_SERVER_MODE_KEY = "@backdrop_blcc_server_mode_v1";

// ──────────────────────────────────────────────────────────────
// Helpers & Path Sanitization
// ──────────────────────────────────────────────────────────────

export const uid = () => Math.random().toString(36).slice(2, 10);

export const sanitizeAudioPath = (p: string | undefined): string => {
  if (!p) return "";
  const norm = p.replace(/\\/g, "/");
  for (const marker of ["Vocal audio", "Dance audio", "audio", "tracks"]) {
    const idx = norm.toLowerCase().indexOf(marker.toLowerCase() + "/");
    if (idx !== -1) {
      return norm.slice(idx);
    }
  }
  return p;
};

export const DEFAULT_SEQUENCE: Record<string, string> = {
  MELODY: "VOCAL",
  BEAT: "CHASE",
  FAST_BEAT: "BUILDING_PAIRS",
  COMBINED: "MULTIBAND",
  STATIC: "BASELINE",
};

export const newPortion = (startTime = 0): Portion => ({
  id: uid(),
  label: "New portion",
  startTime,
  duration: 30,
  type: "MELODY",
  sequence: DEFAULT_SEQUENCE["MELODY"] || "VOCAL",
});

export const newEvent = (name: string): CueEvent => ({
  id: uid(),
  name,
  audioPath: "",
  portions: [newPortion(0)],
});

// ──────────────────────────────────────────────────────────────
// Pre-loaded Confirmed Timelines & Default Configuration
// ──────────────────────────────────────────────────────────────

export const CONFIRMED_TIMELINE: [number, number, string, string, string][] = [
  [0, 37, "Dialogue - Opener", "STATIC", "BLACKOUT"],
  [37, 197, "Vocal + Centroid", "COMBINED", "VOCAL_CENTROID"],
  [197, 215, "Dialogue", "STATIC", "BLACKOUT"],
  [215, 313, "Multiband Pairs", "COMBINED", "MULTIBAND"],
  [313, 331, "Dialogue", "STATIC", "BLACKOUT"],
  [331, 473, "Dynamics", "COMBINED", "DYNAMICS"],
  [473, 487, "Dialogue (short)", "STATIC", "EMBER"],
  [487, 604, "Depth-Pair Sweep", "FAST_BEAT", "DEPTH_SWEEP"],
  [604, 614, "Dialogue (short)", "STATIC", "EMBER"],
  [614, 725, "All-Together Pulse", "COMBINED", "ALL_PULSE"],
  [725, 744, "Dialogue", "STATIC", "BLACKOUT"],
  [744, 977, "Vocal Spotlight", "COMBINED", "VOCAL"],
  [977, 988, "Dialogue (short)", "STATIC", "EMBER"],
  [988, 1094, "Multiband Pairs", "COMBINED", "MULTIBAND"],
  [1094, 1104, "Dialogue (short)", "STATIC", "EMBER"],
  [1104, 1264, "Spectral Centroid", "COMBINED", "CENTROID"],
  [1264, 1287, "Dialogue - Closer", "STATIC", "BLACKOUT"],
];

export const MIDDLE_TIMELINE: [number, number, string, string, string][] = [
  [0, 130, "Multiband Pairs", "COMBINED", "MULTIBAND"],
  [130, 240, "Spectral Centroid Sweep", "COMBINED", "CENTROID"],
  [240, 390, "Dynamics", "COMBINED", "DYNAMICS"],
  [390, 498, "Building Pairs", "FAST_BEAT", "BUILDING_PAIRS"],
  [498, 610, "All-Together Phase", "COMBINED", "ALL_PULSE"],
  [610, 683, "Dynamics", "COMBINED", "DYNAMICS"],
  [683, 853, "All-Together Pulse", "COMBINED", "ALL_PULSE"],
];

export const VOCAL_TRACKS: [string, string][] = [
  ["Vocal 01 - Tamizhi", "Vocal audio/01. Tamizhi updated.wav"],
  [
    "Vocal 02 - Kabaddi Kabaddi",
    "Vocal audio/02. Kabaddi-Kabaddi-MassTamilan.org_no_vocals_split_by_lalalai.mp3.mpeg.wav",
  ],
  ["Vocal 03 - Pesamale", "Vocal audio/03. Pesamale Kareoke FL Mastered.wav"],
  [
    "Vocal 04 - Vazhithunaiye",
    "Vocal audio/04. Vazhithunaiye_no_vocals_split_by_lalalai.mp3.mpeg.wav",
  ],
  [
    "Vocal 05 - Innum Konjam Neram",
    "Vocal audio/05. Innum-Konjam-Neram_no_vocals_split_by_lalalai.mp3.mpeg.wav",
  ],
  ["Vocal 06 - Oo Aaiye Aiye", "Vocal audio/06. oo aaiye aiye Mastered.wav"],
  [
    "Vocal 07 - Rangola",
    "Vocal audio/07. Rangola_no_vocals_split_by_lalalai.mp3.mpeg.wav",
  ],
  [
    "Vocal 08 - Andangkaka Kondakari",
    "Vocal audio/08. Anniyan_Andangkaka_Kondakari_-_Lyrical_Video_Vikram__no_vocals_split_by_lalalai.wav",
  ],
  [
    "Vocal 09 - Poraney Poraney",
    "Vocal audio/09. Poraney-Poraney_no_vocals_split_by_lalalai.mp3.mpeg.wav",
  ],
  [
    "Vocal 10 - Pattampoochi",
    "Vocal audio/10. Pattampoochi_no_vocals_split_by_lalalai.mp3.mpeg.wav",
  ],
  ["Vocal 11 - Uppukaruvaadu", "Vocal audio/11. Uppukaruvaadu updated.wav"],
  [
    "Vocal 12 - Kokkarakko",
    "Vocal audio/12. Kokkarakko_no_vocals_split_by_lalalai.mp3.mpeg.wav",
  ],
  [
    "Vocal 13 - Otha Sollaala",
    "Vocal audio/13. Otha-Sollaala_no_vocals_split_by_lalalai.mp3.mpeg.wav",
  ],
];

export const timelineToPortions = (
  timeline: [number, number, string, string, string][],
): Portion[] =>
  timeline.map(([start, end, label, type, sequence]) => ({
    id: uid(),
    label,
    startTime: start,
    duration: end - start,
    type,
    sequence,
  }));

export const confirmedEvent = (): CueEvent => ({
  id: uid(),
  name: "Dance - Main Performance",
  audioPath: "Dance audio/Last performance track with voicee.mp3.mpeg.wav",
  portions: timelineToPortions(CONFIRMED_TIMELINE),
});

export const confirmedMiddleEvent = (): CueEvent => ({
  id: uid(),
  name: "Dance - Middle Performance",
  audioPath:
    "Dance audio/Thamizharuvi middle performance final draft track.mp3.mpeg.wav",
  portions: timelineToPortions(MIDDLE_TIMELINE),
});

export const groupedEvent = (
  name: string,
  tracksList: [string, string][],
  defaultSequence = "VOCAL",
  portionLabel = "Vocal Spotlight - full song",
): CueEvent => {
  const makeDefaultPortions = (): Portion[] => [
    {
      id: uid(),
      label: portionLabel,
      startTime: 0,
      duration: 99 * 60,
      type: "MELODY",
      sequence: defaultSequence,
    },
  ];
  const tracks: Track[] = tracksList.map(([tname, audioPath]) => ({
    id: uid(),
    name: tname,
    audioPath,
    portions: makeDefaultPortions(),
  }));
  return {
    id: uid(),
    name,
    tracks,
    activeTrackId: tracks[0]?.id || null,
    audioPath: tracks[0]?.audioPath || "",
    portions: [],
  };
};

export const defaultEvents = (): CueEvent[] => [
  confirmedEvent(),
  confirmedMiddleEvent(),
  groupedEvent("Vocal Event 1", VOCAL_TRACKS.slice(0, 7)),
  groupedEvent("Vocal Event 2", VOCAL_TRACKS.slice(7)),
  groupedEvent("Drama Event 1", [], "BASELINE", "Drama portion - full track"),
  groupedEvent("Drama Event 2", [], "BASELINE", "Drama portion - full track"),
];

export const getDefaultConfig = (): BLCCConfig => {
  if (defaultConfigFile && Array.isArray((defaultConfigFile as any).events) && (defaultConfigFile as any).events.length > 0) {
    const rawEvents = (defaultConfigFile as any).events as CueEvent[];
    return {
      schemaVersion: (defaultConfigFile as any).schemaVersion || 1,
      appName: (defaultConfigFile as any).appName || "ThamizhAruvi_BLCC",
      lastModified: (defaultConfigFile as any).lastModified || new Date().toISOString(),
      serverMode: (defaultConfigFile as any).serverMode === "stream" ? "stream" : "normal",
      activeEventId: (defaultConfigFile as any).activeEventId || rawEvents[0]?.id || "",
      events: rawEvents,
    };
  }
  const defs = defaultEvents();
  return {
    schemaVersion: 1,
    appName: "ThamizhAruvi_BLCC",
    lastModified: new Date().toISOString(),
    serverMode: "normal",
    activeEventId: defs[0].id,
    events: defs,
  };
};

// ──────────────────────────────────────────────────────────────
// Schema Validation
// ──────────────────────────────────────────────────────────────

export const validateConfigSchema = (
  obj: any,
): { valid: boolean; errors: string[] } => {
  const errors: string[] = [];
  if (!obj || typeof obj !== "object") {
    errors.push("Root JSON is not an object.");
    return { valid: false, errors };
  }

  if (!Array.isArray(obj.events) && !Array.isArray(obj)) {
    errors.push("Missing 'events' array in configuration.");
  }

  const eventsList = Array.isArray(obj.events) ? obj.events : Array.isArray(obj) ? obj : [];

  eventsList.forEach((ev: any, evIdx: number) => {
    if (!ev || typeof ev !== "object") {
      errors.push(`Event at index ${evIdx} is not an object.`);
      return;
    }
    if (!ev.id || typeof ev.id !== "string") {
      errors.push(`Event at index ${evIdx} is missing a valid 'id'.`);
    }
    if (!ev.name || typeof ev.name !== "string") {
      errors.push(`Event at index ${evIdx} is missing a valid 'name'.`);
    }
    if (ev.portions && !Array.isArray(ev.portions)) {
      errors.push(`Event '${ev.name || evIdx}' portions must be an array.`);
    }
    if (ev.tracks && !Array.isArray(ev.tracks)) {
      errors.push(`Event '${ev.name || evIdx}' tracks must be an array.`);
    }
  });

  return { valid: errors.length === 0, errors };
};

// ──────────────────────────────────────────────────────────────
// File & Storage Service
// ──────────────────────────────────────────────────────────────

export const BLCCConfigStorage = {
  /**
   * Loads the current configuration from AsyncStorage.
   * If a legacy format or no saved state exists, migrates or falls back to default.
   */
  async loadConfig(): Promise<BLCCConfig> {
    try {
      // 1. Try reading the unified raw JSON config
      const raw = await AsyncStorage.getItem(BLCC_CONFIG_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const val = validateConfigSchema(parsed);
        if (val.valid) {
          // Normalize paths
          const events: CueEvent[] = parsed.events.map((e: CueEvent) => ({
            ...e,
            audioPath: sanitizeAudioPath(e.audioPath),
            tracks: e.tracks?.map((t) => ({
              ...t,
              audioPath: sanitizeAudioPath(t.audioPath),
            })),
          }));

          return {
            schemaVersion: parsed.schemaVersion || 1,
            appName: parsed.appName || "ThamizhAruvi_BLCC",
            lastModified: parsed.lastModified || new Date().toISOString(),
            serverMode: parsed.serverMode === "stream" ? "stream" : "normal",
            activeEventId: parsed.activeEventId || events[0]?.id || "",
            events,
          };
        }
      }

      // 2. Legacy Migration: check older separate keys (@backdrop_cue_events_v4 & mode)
      const [legacyEventsRaw, legacyMode] = await Promise.all([
        AsyncStorage.getItem(LEGACY_EVENTS_STORAGE_KEY),
        AsyncStorage.getItem(LEGACY_SERVER_MODE_KEY),
      ]);

      if (legacyEventsRaw) {
        const legacyEvents = JSON.parse(legacyEventsRaw);
        if (Array.isArray(legacyEvents) && legacyEvents.length > 0) {
          const migratedEvents: CueEvent[] = legacyEvents.map((e: CueEvent) => ({
            ...e,
            audioPath: sanitizeAudioPath(e.audioPath),
            tracks: e.tracks?.map((t) => ({
              ...t,
              audioPath: sanitizeAudioPath(t.audioPath),
            })),
          }));

          const migratedConfig: BLCCConfig = {
            schemaVersion: 1,
            appName: "ThamizhAruvi_BLCC",
            lastModified: new Date().toISOString(),
            serverMode: legacyMode === "stream" ? "stream" : "normal",
            activeEventId: migratedEvents[0]?.id || "",
            events: migratedEvents,
          };

          // Save unified config
          await this.saveConfig(migratedConfig);
          return migratedConfig;
        }
      }

      // 3. Fresh installation or clean state — return default config
      const def = getDefaultConfig();
      await this.saveConfig(def);
      return def;
    } catch (err) {
      console.warn("[BLCCConfigStorage] Failed to load config, restoring defaults:", err);
      return getDefaultConfig();
    }
  },

  /**
   * Saves the entire configuration state to persistent AsyncStorage as raw JSON.
   */
  async saveConfig(config: BLCCConfig): Promise<boolean> {
    try {
      const sanitized: BLCCConfig = {
        ...config,
        schemaVersion: config.schemaVersion || 1,
        appName: "ThamizhAruvi_BLCC",
        lastModified: new Date().toISOString(),
        events: config.events.map((e) => ({
          ...e,
          audioPath: sanitizeAudioPath(e.audioPath),
          tracks: e.tracks?.map((t) => ({
            ...t,
            audioPath: sanitizeAudioPath(t.audioPath),
          })),
        })),
      };

      const raw = JSON.stringify(sanitized, null, 2);
      await AsyncStorage.setItem(BLCC_CONFIG_STORAGE_KEY, raw);

      // Keep legacy keys updated for backward-compatibility
      await Promise.all([
        AsyncStorage.setItem(LEGACY_EVENTS_STORAGE_KEY, JSON.stringify(sanitized.events)),
        AsyncStorage.setItem(LEGACY_SERVER_MODE_KEY, sanitized.serverMode),
      ]);

      return true;
    } catch (err) {
      console.error("[BLCCConfigStorage] Failed to save config:", err);
      return false;
    }
  },

  /**
   * Exports the entire configuration as a formatted raw JSON string.
   */
  exportRawJSON(config: BLCCConfig): string {
    return JSON.stringify(config, null, 2);
  },

  /**
   * Imports configuration from a raw JSON string with full schema validation.
   */
  importFromRawJSON(rawJson: string): ConfigValidationResult {
    try {
      const parsed = JSON.parse(rawJson);
      const validation = validateConfigSchema(parsed);
      if (!validation.valid) {
        return { valid: false, errors: validation.errors };
      }

      // If user provided array of events directly or wrapped in BLCCConfig
      let events: CueEvent[];
      let serverMode: "normal" | "stream" = "normal";
      let activeEventId = "";

      if (Array.isArray(parsed)) {
        events = parsed;
        activeEventId = events[0]?.id || "";
      } else {
        events = parsed.events;
        serverMode = parsed.serverMode === "stream" ? "stream" : "normal";
        activeEventId = parsed.activeEventId || events[0]?.id || "";
      }

      const cleanEvents = events.map((e) => ({
        ...e,
        id: e.id || uid(),
        audioPath: sanitizeAudioPath(e.audioPath),
        portions: Array.isArray(e.portions) ? e.portions : [],
        tracks: e.tracks?.map((t) => ({
          ...t,
          id: t.id || uid(),
          audioPath: sanitizeAudioPath(t.audioPath),
          portions: Array.isArray(t.portions) ? t.portions : [],
        })),
      }));

      const config: BLCCConfig = {
        schemaVersion: 1,
        appName: "ThamizhAruvi_BLCC",
        lastModified: new Date().toISOString(),
        serverMode,
        activeEventId: activeEventId || cleanEvents[0]?.id || "",
        events: cleanEvents,
      };

      return { valid: true, config, errors: [] };
    } catch (err: any) {
      return { valid: false, errors: [`JSON Parse Error: ${err.message || err}`] };
    }
  },

  /**
   * Restores stable baseline default configuration.
   */
  async resetToDefaultConfig(): Promise<BLCCConfig> {
    const def = getDefaultConfig();
    await this.saveConfig(def);
    return def;
  },

  /**
   * Triggers a browser download / save of the raw JSON configuration file.
   * On Web, it initiates a file download for 'backdrop_events_config.json'.
   * On other platforms, it returns the serialized string and status.
   */
  async downloadConfigFile(
    config: BLCCConfig,
    filename = "backdrop_events_config.json",
  ): Promise<{ success: boolean; rawJson: string; message: string }> {
    const rawJson = this.exportRawJSON(config);
    if (Platform.OS === "web" && typeof document !== "undefined") {
      try {
        const blob = new Blob([rawJson], { type: "application/json;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        return { success: true, rawJson, message: `Configuration downloaded as ${filename}` };
      } catch (err: any) {
        return { success: false, rawJson, message: `Download error: ${err?.message || err}` };
      }
    }
    return { success: true, rawJson, message: "Raw JSON ready." };
  },

  /**
   * Prompts the user to pick and open a raw JSON configuration file from disk.
   * Parses and validates the file, and returns the loaded BLCCConfig.
   */
  async pickAndLoadConfigFile(): Promise<ConfigValidationResult> {
    if (Platform.OS === "web" && typeof document !== "undefined") {
      return new Promise<ConfigValidationResult>((resolve) => {
        try {
          const input = document.createElement("input");
          input.type = "file";
          input.accept = ".json,application/json";
          input.style.display = "none";
          input.onchange = (e: any) => {
            const file = e.target?.files?.[0];
            if (!file) {
              resolve({ valid: false, errors: ["No file selected."] });
              return;
            }
            const reader = new FileReader();
            reader.onload = (event) => {
              const text = event.target?.result;
              if (typeof text === "string") {
                const res = BLCCConfigStorage.importFromRawJSON(text);
                resolve(res);
              } else {
                resolve({ valid: false, errors: ["Unable to read file content."] });
              }
            };
            reader.onerror = () => {
              resolve({ valid: false, errors: ["Error reading selected file."] });
            };
            reader.readAsText(file);
          };
          document.body.appendChild(input);
          input.click();
          setTimeout(() => {
            if (document.body.contains(input)) {
              document.body.removeChild(input);
            }
          }, 1000);
        } catch (err: any) {
          resolve({ valid: false, errors: [`File picker error: ${err?.message || err}`] });
        }
      });
    }
    return {
      valid: false,
      errors: ["Direct file picker is not supported on this device. Paste raw JSON to import."],
    };
  },
};
