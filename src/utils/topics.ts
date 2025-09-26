/**
 * MQTT Topics for TamizhAruvi Control Center
 * Prefix: kirus-108lights/
 */
export const MqttTopics = {
  // Photobooth Topics
  PHOTOBOOTH: {
    POWER: 'kirus-108lights/photobooth/power', // "ON" | "OFF"
    BRIGHTNESS: 'kirus-108lights/photobooth/brightness', // "0" - "100"
    PATTERN: 'kirus-108lights/photobooth/pattern', // "photo_solid", "photo_warm", etc.
    SYNC: 'kirus-108lights/photobooth/sync', // "ON" | "OFF"
  },

  // Backstage LED Topics
  BACKSTAGE: {
    POWER: 'kirus-108lights/strip1', // "ON" | "OFF"
    BRIGHTNESS: 'kirus-108lights/backstage/brightness', // "0" - "100"
    PATTERN: 'kirus-108lights/backstage/pattern', // "solid", "pulse", etc.
  },

  // Oil Lamp Topics
  LAMPS: {
    // Topic for a single lamp, e.g., kirus-108lights/lamps/1/power
    POWER: (lampId: number) => `kirus-108lights/lamps/${lampId}/power`, // "ON" | "OFF"
    // Topic to control all lamps at once
    ALL_POWER: 'kirus-108lights/lamps/all/power', // "ON" | "OFF"
  },

  // Motor Topics
  MOTOR: {
    POWER: 'kirus-108lights/motor/power', // "ON" | "OFF"
    SPEED: 'kirus-108lights/motor/speed', // "0" - "100"
    DIRECTION: 'kirus-108lights/motor/direction', // "forward" | "reverse" | "stop"
  },

  // System-wide Topics
  SYSTEM: {
    EMERGENCY_STOP: 'kirus-108lights/system/emergency-stop', // "TRIGGERED"
  },
} as const;
