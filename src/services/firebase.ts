import { initializeApp } from 'firebase/app';
import { get, getDatabase, off, onValue, ref, set } from 'firebase/database';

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
      // Store in Firebase with topic as key
      const topicRef = ref(database, `deviceStates/${topic.replace(/\//g, '_')}`);
      await set(topicRef, {
        value,
        timestamp: Date.now(),
        topic: topic
      });

      // Also publish to MQTT if requested
      if (publishToMqtt) {
        await fetch('https://tamizh-aruvi.vercel.app/publish', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ topic, message: value })
        });
      }

      console.log(`Firebase: Set ${topic} = ${value}`);
    } catch (error) {
      console.error('Firebase setDeviceState error:', error);
      throw error;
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
      console.error('Firebase getDeviceState error:', error);
      return null;
    }
  },

  // Subscribe to device state changes in real-time
  subscribeToDeviceState: (topic: string, callback: (value: string | null) => void) => {
    const topicRef = ref(database, `deviceStates/${topic.replace(/\//g, '_')}`);
    
    const unsubscribe = onValue(topicRef, (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.val();
        callback(data.value);
        console.log(`Firebase: ${topic} changed to ${data.value}`);
      } else {
        callback(null);
      }
    });

    // Return unsubscribe function
    return () => off(topicRef, 'value', unsubscribe);
  },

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
        
        callback(states);
        console.log('Firebase: All device states updated', states);
      } else {
        callback({});
      }
    });

    // Return unsubscribe function
    return () => off(allStatesRef, 'value', unsubscribe);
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