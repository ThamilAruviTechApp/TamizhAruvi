import { initializeApp } from "firebase/app";
import { get, getDatabase, onValue, ref, set } from "firebase/database";
import { publish, publishStageCommand } from "./api";

// Firebase configuration
const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  databaseURL: process.env.EXPO_PUBLIC_FIREBASE_DATABASE_URL,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STROAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
  measurementId: process.env.EXPO_PUBLIC_FIREBASE_MEASUEREMENT_ID,
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const database = getDatabase(app);

// Device state management with Firebase Realtime DB
interface StageState {
  sequence: number;
  effect: number;
  brightness: number;
  speed: number;
  timestamp: number;
}

export const FirebaseService = {
  // Write stage state to Firebase and publish to MQTT
  setStageState: async (
    state: Omit<StageState, "timestamp">,
    publishToMqtt = true,
  ) => {
    try {
      const stateRef = ref(database, "stageState");
      const snapshot = await get(stateRef);

      // Only update if any value has changed or doesn't exist yet
      let shouldUpdate = true;
      if (snapshot.exists()) {
        const currentState = snapshot.val() as StageState;
        if (
          currentState.sequence === state.sequence &&
          currentState.effect === state.effect &&
          currentState.brightness === state.brightness &&
          currentState.speed === state.speed
        ) {
          shouldUpdate = false;
          console.log("Firebase: Stage state unchanged, skipping update");
        }
      }

      if (shouldUpdate) {
        // Store in Firebase
        await set(stateRef, {
          ...state,
          timestamp: Date.now(),
        });

        console.log("Firebase: Updated stage state", state);
      }

      // Always publish to MQTT if requested, regardless of Firebase update
      if (publishToMqtt) {
        await publishStageCommand(state);
      }
    } catch (error) {
      console.error(error);
      console.log("Firebase setStageState error - will retry on next update");
    }
  },

  // Subscribe to stage state changes
  subscribeToStageState: (callback: (state: StageState | null) => void) => {
    const stateRef = ref(database, "stageState");

    return onValue(stateRef, (snapshot) => {
      if (snapshot.exists()) {
        const state = snapshot.val() as StageState;
        callback(state);
      } else {
        callback(null);
      }
    });
  },

  // Legacy device state management
  setDeviceState: async (
    topic: string,
    value: string,
    publishToMqtt = true,
  ) => {
    try {
      const topicKey = topic.replace(/\//g, "_");
      const topicRef = ref(database, `deviceStates/${topicKey}`);
      const snapshot = await get(topicRef);

      let shouldUpdate = true;
      if (snapshot.exists()) {
        const currentData = snapshot.val();
        if (currentData.value === value) {
          shouldUpdate = false;
          console.log(
            `Firebase: Value unchanged for ${topic}, skipping update`,
          );
        }
      }

      if (shouldUpdate) {
        await set(topicRef, {
          value,
          timestamp: Date.now(),
          topic: topic,
        });

        console.log(`Firebase: Set ${topic} = ${value}`);
        FirebaseService._previousValues[topicKey] = value;
      }

      if (publishToMqtt) {
        await publish(topic, value);
      }
    } catch (error) {
      console.error(error);
      console.log("Firebase setDeviceState error - will retry on next update");
    }
  },

  // Read device state from Firebase
  getDeviceState: async (topic: string): Promise<string | null> => {
    try {
      const topicRef = ref(
        database,
        `deviceStates/${topic.replace(/\//g, "_")}`,
      );
      const snapshot = await get(topicRef);

      if (snapshot.exists()) {
        return snapshot.val().value;
      }
      return null;
    } catch (error) {
      console.log("Firebase getDeviceState error - returning default value");
      return null;
    }
  },

  // Store previous values to detect real changes
  _previousValues: {} as Record<string, string | null>,

  // Subscribe to device state changes in real-time
  subscribeToDeviceState: (
    topic: string,
    callback: (value: string | null) => void,
  ) => {
    const topicRef = ref(database, `deviceStates/${topic.replace(/\//g, "_")}`);
    const topicKey = topic.replace(/\//g, "_");

    return onValue(topicRef, (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.val();
        const newValue = data.value;
        const previousValue = FirebaseService._previousValues[topicKey];

        if (newValue !== previousValue) {
          FirebaseService._previousValues[topicKey] = newValue;
          callback(newValue);

          if (topic.includes("power") || topic.includes("emergency")) {
            console.log(
              `Firebase: ${topic} changed to ${newValue} (was: ${previousValue ?? "unset"})`,
            );
          }
        }
      } else {
        if (FirebaseService._previousValues[topicKey] !== null) {
          FirebaseService._previousValues[topicKey] = null;
          callback(null);
        }
      }
    });
  },

  // Store previous all-states hash for change detection
  _previousAllStatesHash: "",

  // Subscribe to all device state changes
  subscribeToAllDeviceStates: (
    callback: (states: Record<string, string>) => void,
  ) => {
    const allStatesRef = ref(database, "deviceStates");

    return onValue(allStatesRef, (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.val();
        const states: Record<string, string> = {};

        Object.entries(data).forEach(([key, value]: [string, any]) => {
          const topic = key.replace(/_/g, "/");
          states[topic] = value.value;
        });

        const statesHash = JSON.stringify(states);

        if (statesHash !== FirebaseService._previousAllStatesHash) {
          FirebaseService._previousAllStatesHash = statesHash;
          callback(states);
          console.log("Firebase: Device states changed, synchronizing UI");
        }
      } else {
        callback({});
      }
    });
  },

  // Helper functions for specific device types
  lamps: {
    setLampState: (lampId: number, state: "ON" | "OFF") =>
      FirebaseService.setDeviceState(
        `tamizhAruvi/lamps/${lampId}/power`,
        state,
      ),

    setAllLampsState: (state: "ON" | "OFF") =>
      FirebaseService.setDeviceState("tamizhAruvi/lamps/all/power", state),

    subscribeLampState: (
      lampId: number,
      callback: (state: string | null) => void,
    ) =>
      FirebaseService.subscribeToDeviceState(
        `tamizhAruvi/lamps/${lampId}/power`,
        callback,
      ),
  },

  photobooth: {
    setPower: (state: "ON" | "OFF") =>
      FirebaseService.setDeviceState("tamizhAruvi/photobooth/power", state),

    setBrightness: (brightness: number) =>
      FirebaseService.setDeviceState(
        "tamizhAruvi/photobooth/brightness",
        brightness.toString(),
      ),

    setPattern: (pattern: string) =>
      FirebaseService.setDeviceState("tamizhAruvi/photobooth/pattern", pattern),

    setSync: (state: "ON" | "OFF") =>
      FirebaseService.setDeviceState("tamizhAruvi/photobooth/sync", state),

    subscribePower: (callback: (state: string | null) => void) =>
      FirebaseService.subscribeToDeviceState(
        "tamizhAruvi/photobooth/power",
        callback,
      ),

    subscribeBrightness: (callback: (brightness: string | null) => void) =>
      FirebaseService.subscribeToDeviceState(
        "tamizhAruvi/photobooth/brightness",
        callback,
      ),

    subscribePattern: (callback: (pattern: string | null) => void) =>
      FirebaseService.subscribeToDeviceState(
        "tamizhAruvi/photobooth/pattern",
        callback,
      ),
  },

  backstage: {
    setPower: (state: "ON" | "OFF") =>
      FirebaseService.setDeviceState("ta25stage/command/enable", state),

    setBrightness: (brightness: number) =>
      FirebaseService.setDeviceState(
        "ta25stage/command/brightness",
        brightness.toString(),
      ),

    setPattern: (pattern: string) =>
      FirebaseService.setDeviceState("ta25stage/command/pattern", pattern),

    // New method for unified stage control
    setStage: (
      sequence: number,
      effect: number,
      brightness: number,
      speed: number,
    ) => FirebaseService.setStageState({ sequence, effect, brightness, speed }),

    // Subscribe to unified stage state
    subscribeStage: (callback: (state: StageState | null) => void) =>
      FirebaseService.subscribeToStageState(callback),

    subscribePower: (callback: (state: string | null) => void) =>
      FirebaseService.subscribeToDeviceState(
        "ta25stage/command/enable",
        callback,
      ),

    subscribeBrightness: (callback: (brightness: string | null) => void) =>
      FirebaseService.subscribeToDeviceState(
        "ta25stage/command/brightness",
        callback,
      ),
  },

  motor: {
    setSpeed: (speed: number) =>
      FirebaseService.setDeviceState(
        "tamizhAruvi/motor/speed",
        speed.toString(),
      ),

    setDirection: (direction: string) =>
      FirebaseService.setDeviceState("tamizhAruvi/motor/direction", direction),

    setPower: (state: "ON" | "OFF") =>
      FirebaseService.setDeviceState("tamizhAruvi/motor/power", state),

    emergencyStop: () =>
      FirebaseService.setDeviceState(
        "tamizhAruvi/system/emergency_stop",
        "TRIGGERED",
      ),

    subscribeSpeed: (callback: (speed: string | null) => void) =>
      FirebaseService.subscribeToDeviceState(
        "tamizhAruvi/motor/speed",
        callback,
      ),
  },

  kingcontrol: {
    setLightState: (lightId: number, state: "ON" | "OFF") =>
      FirebaseService.setDeviceState(
        `tamizhAruvi/kingcontrol/light${lightId}/power`,
        state,
      ),

    setAllLightsState: async (state: "ON" | "OFF") => {
      await Promise.all(
        Array.from({ length: 6 }, (_, i) =>
          FirebaseService.setDeviceState(
            `tamizhAruvi/kingcontrol/light${i + 1}/power`,
            state,
          ),
        ),
      );
    },

    subscribeLightState: (
      lightId: number,
      callback: (state: string | null) => void,
    ) =>
      FirebaseService.subscribeToDeviceState(
        `tamizhAruvi/kingcontrol/light${lightId}/power`,
        callback,
      ),
  },
};
