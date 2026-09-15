import mqtt from "mqtt";

const MQTT_BROKER_URL = "ws://10.10.77.127:8083/mqtt";

export type MqttStatus = "connected" | "disconnected" | "connecting" | "error";

export interface StageCommand {
  sequence: number; // 0, 1, 2, 3
  effect: number; // pattern number
  brightness: number; // 0-255
  speed: number; // 0-100
}

const client = mqtt.connect(MQTT_BROKER_URL, {
  clientId: `taruvi_app_${Math.random().toString(16).slice(2)}`,
  clean: true,
});

client.on("connect", () => {
  console.log("Mqtt connected");
});

export const publishTest = () => {
  client.publish("test", "hello", { qos: 1 });
  client.publish(
    "ta25/motor/command",
    '{"sequence": 0, "effect": 1, "brightness": 255, "speed": 50}',
    { qos: 1 },
  );
  console.log("Test message published");
};

// Rate-limited logging to reduce console spam
export const logCache = {
  lastMqttErrorTime: 0,
  consecutiveErrors: 0,
};

export const logMqttError = (message: string, forceLog = false) => {
  const now = Date.now();
  const timeSinceLastError = now - logCache.lastMqttErrorTime;

  // Update error count
  logCache.consecutiveErrors++;

  // Log first error, then only log every 10 seconds or every 10th error
  if (
    forceLog ||
    logCache.consecutiveErrors === 1 ||
    timeSinceLastError > 10000 ||
    logCache.consecutiveErrors % 10 === 0
  ) {
    if (logCache.consecutiveErrors > 1 && !forceLog) {
      console.log(
        `${message} (${logCache.consecutiveErrors} consecutive errors)`,
      );
    } else {
      console.log(message);
    }
    logCache.lastMqttErrorTime = now;
  }
};

export default client;
