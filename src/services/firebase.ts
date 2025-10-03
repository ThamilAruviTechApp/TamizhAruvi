import { initializeApp } from 'firebase/app';
import { get, getDatabase, onValue, ref, set } from 'firebase/database';

// Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyA_HpbDXqCEbrTsKLswvNyumYTXrYSZEvE",
  authDomain: "thamizh-aruvi.firebaseapp.com",
  databaseURL: "https://thamizh-aruvi-default-rtdb.firebaseio.com",
  projectId: "thamizh-aruvi",
  storageBucket: "thamizh-aruvi.firebasestorage.app",
  messagingSenderId: "74824686593",
  appId: "1:74824686593:web:c5a80016c93dddd708f400"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const database = getDatabase(app);

// Device state management with Firebase Realtime DB
// Topics are stored as keys, values as strings (e.g., 'ON', 'OFF', '50', etc.)

export const FirebaseService = {
  // Write device state to Firebase (and optionally publish to MQTT)
  setDeviceState: async (topic: string, value: string, publishToMqtt = true) => {
    try {
      // Check current value first
      const topicKey = topic.replace(/\//g, '_');
      const topicRef = ref(database, `deviceStates/${topicKey}`);
      const snapshot = await get(topicRef);
      
      // Only update if value has changed or doesn't exist yet
      let shouldUpdate = true;
      if (snapshot.exists()) {
        const currentData = snapshot.val();
        if (currentData.value === value) {
          shouldUpdate = false;
          console.log(`Firebase: Value unchanged for ${topic}, skipping update`);
        }
      }
      
      if (shouldUpdate) {
        // Store in Firebase with topic as key
        await set(topicRef, {
          value,
          timestamp: Date.now(),
          topic: topic
        });
        
        console.log(`Firebase: Set ${topic} = ${value}`);
        
        // Also update the local cache to prevent duplicate notifications
        FirebaseService._previousValues[topicKey] = value;
      }

      // Always publish to MQTT if requested, regardless of Firebase update
      // because hardware control might still need the command
      if (publishToMqtt) {
        await fetch('https://tamizh-aruvi.vercel.app/publish', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ topic, message: value })
        });
      }
    } catch (error) {
      console.log('Firebase setDeviceState error - will retry on next update');
      // Don't throw the error - allows app to continue functioning even with Firebase issues
    }
  },

  // Read device state from Firebase
  getDeviceState: async (topic: string): Promise<string | null> => {
    try {
      const topicRef = ref(database, `deviceStates/${topic.replace(/\//g, '_')}`);
      const snapshot = await get(topicRef);
      
      if (snapshot.exists()) {
        return snapshot.val().value;
      }
      return null;
    } catch (error) {
      console.log('Firebase getDeviceState error - returning default value');
      return null;
    }
  },

  // Store previous values to detect real changes
  _previousValues: {} as Record<string, string | null>,
  
  // Subscribe to device state changes in real-time
  subscribeToDeviceState: (topic: string, callback: (value: string | null) => void) => {
    const topicRef = ref(database, `deviceStates/${topic.replace(/\//g, '_')}`);
    const topicKey = topic.replace(/\//g, '_');
    
    const unsubscribe = onValue(topicRef, (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.val();
        const newValue = data.value;
        const previousValue = FirebaseService._previousValues[topicKey];
        
        // Only trigger callback and log if the value has actually changed
        if (newValue !== previousValue) {
          FirebaseService._previousValues[topicKey] = newValue;
          callback(newValue);
          
          // Only log important topics (lamps, motor controls, etc.) or filter as needed
          if (topic.includes('power') || topic.includes('emergency')) {
            console.log(`Firebase: ${topic} changed to ${newValue} (was: ${previousValue ?? 'unset'})`);
          }
        }
      } else {
        if (FirebaseService._previousValues[topicKey] !== null) {
          FirebaseService._previousValues[topicKey] = null;
          callback(null);
        }
      }
    });

    // Return unsubscribe function (which Firebase provides directly)
    return unsubscribe;
  },

  // Store previous all-states hash for change detection
  _previousAllStatesHash: '',
  
  // Subscribe to all device state changes
  subscribeToAllDeviceStates: (callback: (states: Record<string, string>) => void) => {
    const allStatesRef = ref(database, 'deviceStates');
    
    const unsubscribe = onValue(allStatesRef, (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.val();
        const states: Record<string, string> = {};
        
        // Convert Firebase keys back to MQTT topics and extract values
        Object.entries(data).forEach(([key, value]: [string, any]) => {
          const topic = key.replace(/_/g, '/');
          states[topic] = value.value;
        });
        
        // Calculate a simple hash of all values to detect changes
        const statesHash = JSON.stringify(states);
        
        // Only trigger callback if states have actually changed
        if (statesHash !== FirebaseService._previousAllStatesHash) {
          FirebaseService._previousAllStatesHash = statesHash;
          callback(states);
          console.log('Firebase: Device states changed, synchronizing UI');
        }
      } else {
        callback({});
      }
    });

    // Return unsubscribe function (which Firebase provides directly)
    return unsubscribe;
  },

  // Helper functions for specific device types
  lamps: {
    setLampState: (lampId: number, state: 'ON' | 'OFF') => 
      FirebaseService.setDeviceState(`tamizhAruvi/lamps/${lampId}/power`, state),
    
    setAllLampsState: (state: 'ON' | 'OFF') => 
      FirebaseService.setDeviceState('tamizhAruvi/lamps/all/power', state),
    
    subscribeLampState: (lampId: number, callback: (state: string | null) => void) =>
      FirebaseService.subscribeToDeviceState(`tamizhAruvi/lamps/${lampId}/power`, callback),
  },

  photobooth: {
    setPower: (state: 'ON' | 'OFF') => 
      FirebaseService.setDeviceState('tamizhAruvi/photobooth/power', state),
    
    setBrightness: (brightness: number) => 
      FirebaseService.setDeviceState('tamizhAruvi/photobooth/brightness', brightness.toString()),
    
    setPattern: (pattern: string) => 
      FirebaseService.setDeviceState('tamizhAruvi/photobooth/pattern', pattern),
    
    setSync: (state: 'ON' | 'OFF') => 
      FirebaseService.setDeviceState('tamizhAruvi/photobooth/sync', state),
    
    subscribePower: (callback: (state: string | null) => void) =>
      FirebaseService.subscribeToDeviceState('tamizhAruvi/photobooth/power', callback),
    
    subscribeBrightness: (callback: (brightness: string | null) => void) =>
      FirebaseService.subscribeToDeviceState('tamizhAruvi/photobooth/brightness', callback),
    
    subscribePattern: (callback: (pattern: string | null) => void) =>
      FirebaseService.subscribeToDeviceState('tamizhAruvi/photobooth/pattern', callback),
  },

  backstage: {
    setPower: (state: 'ON' | 'OFF') => 
      FirebaseService.setDeviceState('kirus-108light/strip1', state),
    
    setBrightness: (brightness: number) => 
      FirebaseService.setDeviceState('kirus-108light/brightness1', brightness.toString()),
    
    setPattern: (pattern: string) => 
      FirebaseService.setDeviceState('tamizhAruvi/backstage/pattern', pattern),
    
    subscribePower: (callback: (state: string | null) => void) =>
      FirebaseService.subscribeToDeviceState('kirus-108light/strip1', callback),
    
    subscribeBrightness: (callback: (brightness: string | null) => void) =>
      FirebaseService.subscribeToDeviceState('kirus-108light/brightness1', callback),
  },

  motor: {
    setSpeed: (speed: number) => 
      FirebaseService.setDeviceState('tamizhAruvi/motor/speed', speed.toString()),
    
    setDirection: (direction: string) => 
      FirebaseService.setDeviceState('tamizhAruvi/motor/direction', direction),
    
    setPower: (state: 'ON' | 'OFF') => 
      FirebaseService.setDeviceState('tamizhAruvi/motor/power', state),
    
    emergencyStop: () => 
      FirebaseService.setDeviceState('tamizhAruvi/system/emergency_stop', 'TRIGGERED'),
    
    subscribeSpeed: (callback: (speed: string | null) => void) =>
      FirebaseService.subscribeToDeviceState('tamizhAruvi/motor/speed', callback),
    
    subscribeDirection: (callback: (direction: string | null) => void) =>
      FirebaseService.subscribeToDeviceState('tamizhAruvi/motor/direction', callback),
  },
};

export default FirebaseService;