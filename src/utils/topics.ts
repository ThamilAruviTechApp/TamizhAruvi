/**
 * MQTT topic constants for TamizhAruvi Control Center
 */
export const MqttTopics = {
  // Base topic prefix
  BASE: 'control-center',
  
  // Oil Lamps (5 lamps)
  LAMPS: {
    SET: (id: number) => `control-center/lamp/${id}/set`,
    STATE: (id: number) => `control-center/lamp/${id}/state`,
    ALL_SET: 'control-center/lamps/all/set',
    STATUS: 'control-center/lamps/status',
  },
  
  // Backstage LEDs
  BACKSTAGE_LEDS: {
    BRIGHTNESS_SET: 'control-center/leds/backstage/brightness/set',
    BRIGHTNESS_STATE: 'control-center/leds/backstage/brightness/state',
    PATTERN_SET: 'control-center/leds/backstage/pattern/set',
    PATTERN_STATE: 'control-center/leds/backstage/pattern/state',
    POWER_SET: 'control-center/leds/backstage/power/set',
    POWER_STATE: 'control-center/leds/backstage/power/state',
  },
  
  // Book Launch Motor
  MOTOR: {
    DIRECTION_SET: 'control-center/motor/direction/set',
    DIRECTION_STATE: 'control-center/motor/direction/state',
    SPEED_SET: 'control-center/motor/speed/set',
    SPEED_STATE: 'control-center/motor/speed/state',
    POWER_SET: 'control-center/motor/power/set',
    POWER_STATE: 'control-center/motor/power/state',
    EMERGENCY_STOP: 'control-center/motor/emergency-stop',
  },
  
  // Photo Booth Backlight
  PHOTO_BOOTH: {
    BRIGHTNESS_SET: 'control-center/photo-booth/brightness/set',
    BRIGHTNESS_STATE: 'control-center/photo-booth/brightness/state',
    PATTERN_SET: 'control-center/photo-booth/pattern/set',
    PATTERN_STATE: 'control-center/photo-booth/pattern/state',
    POWER_SET: 'control-center/photo-booth/power/set',
    POWER_STATE: 'control-center/photo-booth/power/state',
    SYNC_SET: 'control-center/photo-booth/sync/set',
  },
  
  // System-wide topics
  SYSTEM: {
    EMERGENCY_STOP: 'control-center/system/emergency-stop',
    STATUS: 'control-center/system/status',
    HEARTBEAT: 'control-center/system/heartbeat',
    CONFIG: 'control-center/system/config',
  },
  
  // AI Configuration Analyzer
  AI_ANALYZER: {
    REQUEST: 'control-center/ai/analyze/request',
    RESPONSE: 'control-center/ai/analyze/response',
    CONFIG: 'control-center/ai/config',
  },
} as const;

export const MqttQoS = {
  AT_MOST_ONCE: 0,
  AT_LEAST_ONCE: 1,
  EXACTLY_ONCE: 2,
} as const;

export const MqttConfig = {
  DEFAULT_PORT: 1883,
  DEFAULT_SECURE_PORT: 8883,
  KEEPALIVE: 60,
  CLEAN_SESSION: true,
  RECONNECT_PERIOD: 1000,
  CONNECT_TIMEOUT: 30000,
} as const;