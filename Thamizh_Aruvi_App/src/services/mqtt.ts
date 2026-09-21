import mqtt, { MqttClient } from "mqtt";
import { DEFAULT_SETTINGS, SettingsService } from "./settings";

export const MQTT_BROKER_URL = DEFAULT_SETTINGS.brokerUrl;

export type MqttStatus = "connected" | "disconnected" | "connecting" | "error";

export interface StageCommand {
  sequence: number; // 0, 1, 2, 3
  effect: number; // pattern number
  brightness: number; // 0-255
  speed: number; // 0-100
}

// Rate-limited logging to reduce console spam
export const logCache = {
  lastMqttErrorTime: 0,
  consecutiveErrors: 0,
};

export const logMqttError = (message: string, forceLog = false) => {
  const now = Date.now();
  const timeSinceLastError = now - logCache.lastMqttErrorTime;

  logCache.consecutiveErrors++;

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

export class MQTTProvider {
  private client: MqttClient | null = null;
  private status: MqttStatus = "disconnected";
  private statusListeners: Set<(status: MqttStatus) => void> = new Set();
  private topicListeners: Map<string, Set<(topic: string, message: string) => void>> = new Map();
  private subscribedPatterns: Set<string> = new Set();
  private brokerUrl: string = DEFAULT_SETTINGS.brokerUrl;
  private deviceName: string = DEFAULT_SETTINGS.deviceName;

  constructor(
    brokerUrl: string = DEFAULT_SETTINGS.brokerUrl,
    deviceName: string = DEFAULT_SETTINGS.deviceName,
    autoConnect: boolean = true,
  ) {
    this.brokerUrl = brokerUrl;
    this.deviceName = deviceName;
    if (autoConnect) {
      this.initFromStorageAndConnect();
    }
  }

  private async initFromStorageAndConnect(): Promise<void> {
    try {
      const stored = await SettingsService.getSettings();
      this.brokerUrl = stored.brokerUrl;
      this.deviceName = stored.deviceName;
    } catch (e) {
      console.warn("Could not load stored MQTT settings, using defaults", e);
    }
    this.connect();
  }

  public get currentStatus(): MqttStatus {
    return this.status;
  }

  public get isConnected(): boolean {
    return this.status === "connected" && (this.client?.connected ?? false);
  }

  public getStatus(): { status: MqttStatus } {
    return { status: this.status };
  }

  public getBrokerUrl(): string {
    return this.brokerUrl;
  }

  public getDeviceName(): string {
    return this.deviceName;
  }

  private sessionSuffix: string = Math.random().toString(36).slice(2, 7);

  public getClientId(): string {
    return MQTTProvider.formatClientId(this.deviceName, this.sessionSuffix);
  }

  public static formatClientId(deviceName: string, suffix?: string): string {
    const cleaned = (deviceName || "").trim().replace(/[^a-zA-Z0-9_-]/g, "_");
    const s = suffix ? `_${suffix}` : "";
    return cleaned
      ? `taruvi_${cleaned}${s}`
      : `taruvi_client_${Math.random().toString(16).slice(2, 8)}`;
  }

  public async updateSettings(
    brokerUrl: string,
    deviceName: string,
    reconnect: boolean = true,
  ): Promise<{ message: string }> {
    this.brokerUrl = brokerUrl.trim() || DEFAULT_SETTINGS.brokerUrl;
    this.deviceName = deviceName.trim() || DEFAULT_SETTINGS.deviceName;

    await SettingsService.saveSettings({
      brokerUrl: this.brokerUrl,
      deviceName: this.deviceName,
    });

    if (reconnect) {
      if (this.client) {
        await this.disconnect();
      }
      return this.connect();
    }

    return { message: "Settings saved successfully" };
  }

  public addStatusListener(listener: (status: MqttStatus) => void): () => void {
    this.statusListeners.add(listener);
    // Notify listener of current status immediately
    listener(this.status);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  private setStatus(newStatus: MqttStatus): void {
    if (this.status !== newStatus) {
      this.status = newStatus;
      this.statusListeners.forEach((listener) => {
        try {
          listener(newStatus);
        } catch (err) {
          console.error("Error in MQTT status listener:", err);
        }
      });
    }
  }

  public async connect(
    url: string = this.brokerUrl,
  ): Promise<{ message: string }> {
    this.brokerUrl = url;

    if (this.client && this.client.connected) {
      return { message: "Already connected to MQTT broker" };
    }

    if (this.client) {
      this.client.end(true);
      this.client = null;
    }

    this.setStatus("connecting");

    return new Promise((resolve) => {
      let resolved = false;
      const timeoutId = setTimeout(() => {
        if (!resolved && this.status === "connecting") {
          resolved = true;
          resolve({
            message: "MQTT connection timeout - broker may be unreachable",
          });
        }
      }, 7000);

      try {
        const clientId = this.getClientId();
        // console.log(`MQTT connecting to ${this.brokerUrl} with clientId: ${clientId}`);

        const client = mqtt.connect(this.brokerUrl, {
          clientId,
          clean: true,
          connectTimeout: 5000,
          reconnectPeriod: 5000,
        });

        this.client = client;

        client.on("connect", () => {
          //console.log("MQTT connected to", this.brokerUrl, "as", clientId);
          logCache.consecutiveErrors = 0;
          this.setStatus("connected");

          // Resubscribe to all active topic patterns
          this.subscribedPatterns.forEach((pattern) => {
            try {
              this.client?.subscribe(pattern, { qos: 1 });
            } catch (err) {
              console.warn(`MQTT resubscribe error on ${pattern}:`, err);
            }
          });

          if (!resolved) {
            resolved = true;
            clearTimeout(timeoutId);
            resolve({ message: "Successfully connected to MQTT broker" });
          }
        });

        client.on("message", (topic: string, payload: any) => {
          try {
            const message = payload ? payload.toString() : "";
            this.notifyTopicListeners(topic, message);
          } catch (err) {
            console.error("Error processing incoming MQTT message:", err);
          }
        });

        client.on("reconnect", () => {
          // Only flip to connecting if not currently in error, avoiding rapid UI toggling
          if (this.status !== "error") {
            this.setStatus("connecting");
          }
        });

        client.on("close", () => {
          // console.log("MQTT connection closed");
          if (this.status !== "error") {
            this.setStatus("disconnected");
          }
        });

        client.on("offline", () => {
          //console.log("MQTT client offline");
          this.setStatus("disconnected");
        });

        client.on("error", (err) => {
          logMqttError(`MQTT connection error: ${err.message}`);
          this.setStatus("error");
          if (!resolved) {
            resolved = true;
            clearTimeout(timeoutId);
            resolve({ message: `MQTT error: ${err.message}` });
          }
        });
      } catch (err: any) {
        logMqttError(`Failed to initialize MQTT connection: ${err?.message}`);
        this.setStatus("error");
        if (!resolved) {
          resolved = true;
          clearTimeout(timeoutId);
          resolve({ message: `Failed to initialize MQTT: ${err?.message}` });
        }
      }
    });
  }

  public async disconnect(): Promise<{ message: string }> {
    if (!this.client || !this.client.connected) {
      this.setStatus("disconnected");
      return { message: "Already disconnected" };
    }

    return new Promise((resolve) => {
      this.client!.end(true, () => {
        //console.log("Disconnected from MQTT broker");
        this.client = null;
        this.setStatus("disconnected");
        resolve({ message: "Successfully disconnected from MQTT broker" });
      });
    });
  }

  public async publish(
    topic: string,
    message: string,
  ): Promise<{ message: string }> {
    if (!topic || message === undefined) {
      return { message: "Topic and message are required" };
    }

    if (!this.client || !this.client.connected) {
      logMqttError(`MQTT client not connected, message to ${topic} not sent`);
      return { message: "MQTT client is not connected, message not sent" };
    }

    const isImportant =
      topic.includes("power") ||
      topic.includes("emergency") ||
      message === "ON" ||
      message === "OFF";

    if (isImportant) {
      console.log(`MQTT Publishing to ${topic}: ${message}`);
    }

    return new Promise((resolve) => {
      this.client!.publish(topic, message, { qos: 1 }, (err) => {
        if (err) {
          logMqttError(`Failed to publish to ${topic}: ${err.message}`);
          resolve({ message: `Failed to publish to ${topic}` });
        } else {
          if (isImportant) {
            console.log(`Successfully published to ${topic}`);
          }
          logCache.consecutiveErrors = 0;
          resolve({ message: `Successfully published to ${topic}` });
        }
      });
    });
  }

  public async publishStageCommand(
    command: StageCommand,
  ): Promise<{ message: string }> {
    return this.publish("ta25stage/command", JSON.stringify(command));
  }

  public subscribe(
    topicPattern: string,
    listener: (topic: string, message: string) => void,
  ): () => void {
    if (!this.topicListeners.has(topicPattern)) {
      this.topicListeners.set(topicPattern, new Set());
    }
    this.topicListeners.get(topicPattern)!.add(listener);
    this.subscribedPatterns.add(topicPattern);

    if (this.client && this.client.connected) {
      try {
        this.client.subscribe(topicPattern, { qos: 1 });
      } catch (err) {
        console.warn(`Failed to subscribe to ${topicPattern}:`, err);
      }
    }

    return () => {
      const listeners = this.topicListeners.get(topicPattern);
      if (listeners) {
        listeners.delete(listener);
        if (listeners.size === 0) {
          this.topicListeners.delete(topicPattern);
          this.subscribedPatterns.delete(topicPattern);
          if (this.client && this.client.connected) {
            try {
              this.client.unsubscribe(topicPattern);
            } catch (err) {
              console.warn(`Failed to unsubscribe from ${topicPattern}:`, err);
            }
          }
        }
      }
    };
  }

  private matchesTopicPattern(pattern: string, topic: string): boolean {
    if (pattern === topic || pattern === "#") return true;
    const patternParts = pattern.split("/");
    const topicParts = topic.split("/");
    for (let i = 0; i < patternParts.length; i++) {
      if (patternParts[i] === "#") return true;
      if (patternParts[i] === "+") {
        if (i >= topicParts.length) return false;
        continue;
      }
      if (patternParts[i] !== topicParts[i]) return false;
    }
    return patternParts.length === topicParts.length;
  }

  private notifyTopicListeners(topic: string, message: string): void {
    this.topicListeners.forEach((listeners, pattern) => {
      if (this.matchesTopicPattern(pattern, topic)) {
        listeners.forEach((listener) => {
          try {
            listener(topic, message);
          } catch (err) {
            console.error("Error in MQTT topic listener:", err);
          }
        });
      }
    });
  }

  public publishTest(): void {
    this.publish("test", "hello");
    this.publish(
      "ta25/motor/command",
      '{"sequence": 0, "effect": 1, "brightness": 255, "speed": 50}',
    );
    console.log("Test message published");
  }

  public getRawClient(): MqttClient | null {
    return this.client;
  }
}

export const mqttProvider = new MQTTProvider();

export const publishTest = () => mqttProvider.publishTest();

export default mqttProvider;
