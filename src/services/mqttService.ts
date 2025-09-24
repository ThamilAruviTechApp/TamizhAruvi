import AsyncStorage from '@react-native-async-storage/async-storage';
import { connect, IClientOptions, IConnackPacket, IPublishPacket, MqttClient } from 'mqtt';
import { MqttConfig, MqttQoS, MqttTopics } from '../utils/topics';

export interface MqttConnectionConfig {
  host: string;
  port: number;
  username?: string;
  password?: string;
  useSSL: boolean;
  clientId: string;
}

export interface MqttMessage {
  topic: string;
  payload: string;
  timestamp: Date;
  qos: number;
}

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

export class MqttService {
  private client: MqttClient | null = null;
  private config: MqttConnectionConfig | null = null;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;
  private reconnectTimeout: NodeJS.Timeout | null = null;
  
  // Event callbacks
  private onConnectionStatusChange: ((status: ConnectionStatus) => void) | null = null;
  private onMessageReceived: ((message: MqttMessage) => void) | null = null;
  private onError: ((error: Error) => void) | null = null;
  
  // Message history for debugging
  private messageHistory: MqttMessage[] = [];
  private maxHistorySize = 50;
  
  /**
   * Set event callbacks
   */
  setEventCallbacks(callbacks: {
    onConnectionStatusChange?: (status: ConnectionStatus) => void;
    onMessageReceived?: (message: MqttMessage) => void;
    onError?: (error: Error) => void;
  }) {
    this.onConnectionStatusChange = callbacks.onConnectionStatusChange || null;
    this.onMessageReceived = callbacks.onMessageReceived || null;
    this.onError = callbacks.onError || null;
  }
  
  /**
   * Load connection configuration from storage
   */
  async loadConfig(): Promise<MqttConnectionConfig | null> {
    try {
      const configJson = await AsyncStorage.getItem('mqtt_config');
      if (configJson) {
        this.config = JSON.parse(configJson);
        return this.config;
      }
    } catch (error) {
      console.error('Failed to load MQTT config:', error);
    }
    return null;
  }
  
  /**
   * Save connection configuration to storage
   */
  async saveConfig(config: MqttConnectionConfig): Promise<void> {
    try {
      await AsyncStorage.setItem('mqtt_config', JSON.stringify(config));
      this.config = config;
    } catch (error) {
      console.error('Failed to save MQTT config:', error);
      throw error;
    }
  }
  
  /**
   * Connect to MQTT broker
   */
  async connect(config?: MqttConnectionConfig): Promise<void> {
    if (config) {
      this.config = config;
    }
    
    if (!this.config) {
      throw new Error('No MQTT configuration available');
    }
    
    if (this.client && this.client.connected) {
      await this.disconnect();
    }
    
    this.notifyStatusChange('connecting');
    
    const protocol = this.config.useSSL ? 'mqtts://' : 'mqtt://';
    const brokerUrl = `${protocol}${this.config.host}:${this.config.port}`;
    
    const options: IClientOptions = {
      clientId: this.config.clientId || `tamizhAruvi_${Math.random().toString(16).substr(2, 8)}`,
      username: this.config.username,
      password: this.config.password,
      keepalive: MqttConfig.KEEPALIVE,
      clean: MqttConfig.CLEAN_SESSION,
      reconnectPeriod: 0, // We handle reconnection manually
      connectTimeout: MqttConfig.CONNECT_TIMEOUT,
      will: {
        topic: MqttTopics.SYSTEM.STATUS,
        payload: JSON.stringify({ status: 'offline', clientId: this.config.clientId }),
        qos: MqttQoS.AT_LEAST_ONCE,
        retain: true,
      },
    };
    
    try {
      this.client = connect(brokerUrl, options);
      
      this.client.on('connect', (connack: IConnackPacket) => {
        console.log('MQTT connected:', connack);
        this.reconnectAttempts = 0;
        this.notifyStatusChange('connected');
        this.setupSubscriptions();
        this.publishStatus('online');
      });
      
      this.client.on('message', (topic: string, message: Buffer, packet: IPublishPacket) => {
        const mqttMessage: MqttMessage = {
          topic,
          payload: message.toString(),
          timestamp: new Date(),
          qos: packet.qos,
        };
        
        this.addToHistory(mqttMessage);
        
        if (this.onMessageReceived) {
          this.onMessageReceived(mqttMessage);
        }
      });
      
      this.client.on('error', (error: Error) => {
        console.error('MQTT error:', error);
        this.notifyStatusChange('error');
        if (this.onError) {
          this.onError(error);
        }
        this.scheduleReconnect();
      });
      
      this.client.on('close', () => {
        console.log('MQTT connection closed');
        this.notifyStatusChange('disconnected');
        this.scheduleReconnect();
      });
      
      this.client.on('offline', () => {
        console.log('MQTT client offline');
        this.notifyStatusChange('disconnected');
      });
      
    } catch (error) {
      console.error('Failed to connect to MQTT broker:', error);
      this.notifyStatusChange('error');
      throw error;
    }
  }
  
  /**
   * Disconnect from MQTT broker
   */
  async disconnect(): Promise<void> {
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }
    
    if (this.client) {
      await this.publishStatus('offline');
      await new Promise<void>((resolve, reject) => {
        this.client!.end(false, {}, (error?: Error) => {
          if (error) {
            reject(error);
          } else {
            resolve();
          }
        });
      });
      this.client = null;
    }
    
    this.notifyStatusChange('disconnected');
  }
  
  /**
   * Publish a message to a topic
   */
  async publish(topic: string, payload: string | object, qos: 0 | 1 | 2 = 1, retain: boolean = false): Promise<void> {
    if (!this.client || !this.client.connected) {
      throw new Error('MQTT client not connected');
    }
    
    const message = typeof payload === 'string' ? payload : JSON.stringify(payload);
    
    return new Promise((resolve, reject) => {
      this.client!.publish(topic, message, { qos: qos as any, retain }, (error?: Error) => {
        if (error) {
          reject(error);
        } else {
          resolve();
        }
      });
    });
  }
  
  /**
   * Subscribe to a topic
   */
  async subscribe(topic: string, qos: 0 | 1 | 2 = 1): Promise<void> {
    if (!this.client || !this.client.connected) {
      throw new Error('MQTT client not connected');
    }
    
    return new Promise((resolve, reject) => {
      this.client!.subscribe(topic, { qos: qos as any }, (error: Error | null) => {
        if (error) {
          reject(error);
        } else {
          resolve();
        }
      });
    });
  }
  
  /**
   * Unsubscribe from a topic
   */
  async unsubscribe(topic: string): Promise<void> {
    if (!this.client || !this.client.connected) {
      return;
    }
    
    return new Promise((resolve, reject) => {
      this.client!.unsubscribe(topic, {}, (error: any) => {
        if (error) {
          reject(error);
        } else {
          resolve();
        }
      });
    });
  }
  
  /**
   * Get connection status
   */
  getConnectionStatus(): ConnectionStatus {
    if (!this.client) return 'disconnected';
    if (this.client.connected) return 'connected';
    if (this.client.reconnecting) return 'connecting';
    return 'disconnected';
  }
  
  /**
   * Get message history
   */
  getMessageHistory(): MqttMessage[] {
    return [...this.messageHistory];
  }
  
  /**
   * Clear message history
   */
  clearMessageHistory(): void {
    this.messageHistory = [];
  }
  
  /**
   * Emergency stop - publish to emergency stop topic
   */
  async emergencyStop(): Promise<void> {
    try {
      await this.publish(MqttTopics.SYSTEM.EMERGENCY_STOP, {
        timestamp: new Date().toISOString(),
        source: 'mobile_app',
      }, MqttQoS.EXACTLY_ONCE);
    } catch (error) {
      console.error('Failed to send emergency stop:', error);
      throw error;
    }
  }
  
  // Private methods
  
  private setupSubscriptions(): void {
    if (!this.client) return;
    
    // Subscribe to all state topics
    const stateTopics = [
      MqttTopics.LAMPS.STATE(1),
      MqttTopics.LAMPS.STATE(2),
      MqttTopics.LAMPS.STATE(3),
      MqttTopics.LAMPS.STATE(4),
      MqttTopics.LAMPS.STATE(5),
      MqttTopics.LAMPS.STATUS,
      MqttTopics.BACKSTAGE_LEDS.BRIGHTNESS_STATE,
      MqttTopics.BACKSTAGE_LEDS.PATTERN_STATE,
      MqttTopics.BACKSTAGE_LEDS.POWER_STATE,
      MqttTopics.MOTOR.DIRECTION_STATE,
      MqttTopics.MOTOR.SPEED_STATE,
      MqttTopics.MOTOR.POWER_STATE,
      MqttTopics.PHOTO_BOOTH.BRIGHTNESS_STATE,
      MqttTopics.PHOTO_BOOTH.PATTERN_STATE,
      MqttTopics.PHOTO_BOOTH.POWER_STATE,
      MqttTopics.SYSTEM.STATUS,
      MqttTopics.SYSTEM.HEARTBEAT,
      MqttTopics.AI_ANALYZER.RESPONSE,
    ];
    
    stateTopics.forEach((topic) => {
      this.subscribe(topic).catch((error) => {
        console.error(`Failed to subscribe to ${topic}:`, error);
      });
    });
  }
  
  private async publishStatus(status: 'online' | 'offline'): Promise<void> {
    if (!this.client || !this.config) return;
    
    try {
      await this.publish(
        MqttTopics.SYSTEM.STATUS,
        {
          status,
          clientId: this.config.clientId,
          timestamp: new Date().toISOString(),
        },
        MqttQoS.AT_LEAST_ONCE,
        true
      );
    } catch (error) {
      console.error('Failed to publish status:', error);
    }
  }
  
  private scheduleReconnect(): void {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      console.log('Max reconnection attempts reached');
      this.notifyStatusChange('error');
      return;
    }
    
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
    }
    
    const delay = Math.min(1000 * Math.pow(2, this.reconnectAttempts), 30000);
    this.reconnectAttempts++;
    
    console.log(`Scheduling reconnect attempt ${this.reconnectAttempts} in ${delay}ms`);
    
    this.reconnectTimeout = setTimeout(() => {
      if (this.config) {
        this.connect(this.config).catch((error) => {
          console.error('Reconnection failed:', error);
        });
      }
    }, delay);
  }
  
  private notifyStatusChange(status: ConnectionStatus): void {
    if (this.onConnectionStatusChange) {
      this.onConnectionStatusChange(status);
    }
  }
  
  private addToHistory(message: MqttMessage): void {
    this.messageHistory.push(message);
    if (this.messageHistory.length > this.maxHistorySize) {
      this.messageHistory.shift();
    }
  }
}

// Singleton instance
export const mqttService = new MqttService();