import { useState, useEffect, useCallback, useRef } from 'react';
import { mqttService, MqttConnectionConfig, MqttMessage, ConnectionStatus } from '../services/mqttService';

export interface UseMqttReturn {
  connectionStatus: ConnectionStatus;
  messages: MqttMessage[];
  connect: (config: MqttConnectionConfig) => Promise<void>;
  disconnect: () => Promise<void>;
  publish: (topic: string, payload: string | object, qos?: 0 | 1 | 2, retain?: boolean) => Promise<void>;
  subscribe: (topic: string, qos?: 0 | 1 | 2) => Promise<void>;
  unsubscribe: (topic: string) => Promise<void>;
  emergencyStop: () => Promise<void>;
  clearMessages: () => void;
  isConnected: boolean;
  lastMessage: MqttMessage | null;
}

export const useMqtt = (): UseMqttReturn => {
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('disconnected');
  const [messages, setMessages] = useState<MqttMessage[]>([]);
  const [lastMessage, setLastMessage] = useState<MqttMessage | null>(null);
  
  // Use ref to avoid stale closures in callbacks
  const messagesRef = useRef<MqttMessage[]>([]);
  
  const handleConnectionStatusChange = useCallback((status: ConnectionStatus) => {
    setConnectionStatus(status);
  }, []);
  
  const handleMessageReceived = useCallback((message: MqttMessage) => {
    messagesRef.current = [message, ...messagesRef.current.slice(0, 49)]; // Keep last 50 messages
    setMessages([...messagesRef.current]);
    setLastMessage(message);
  }, []);
  
  const handleError = useCallback((error: Error) => {
    console.error('MQTT Error:', error);
  }, []);
  
  useEffect(() => {
    // Set up event callbacks
    mqttService.setEventCallbacks({
      onConnectionStatusChange: handleConnectionStatusChange,
      onMessageReceived: handleMessageReceived,
      onError: handleError,
    });
    
    // Load existing config and try to connect
    const loadConfigAndConnect = async () => {
      try {
        const config = await mqttService.loadConfig();
        if (config) {
          await mqttService.connect(config);
        }
      } catch (error) {
        console.error('Failed to auto-connect:', error);
      }
    };
    
    loadConfigAndConnect();
    
    // Get current status
    setConnectionStatus(mqttService.getConnectionStatus());
    
    // Get message history
    const history = mqttService.getMessageHistory();
    messagesRef.current = history;
    setMessages(history);
    
    return () => {
      // Cleanup - disconnect when component unmounts
      mqttService.disconnect().catch(console.error);
    };
  }, [handleConnectionStatusChange, handleMessageReceived, handleError]);
  
  const connect = useCallback(async (config: MqttConnectionConfig) => {
    try {
      await mqttService.saveConfig(config);
      await mqttService.connect(config);
    } catch (error) {
      console.error('Failed to connect:', error);
      throw error;
    }
  }, []);
  
  const disconnect = useCallback(async () => {
    try {
      await mqttService.disconnect();
    } catch (error) {
      console.error('Failed to disconnect:', error);
      throw error;
    }
  }, []);
  
  const publish = useCallback(async (
    topic: string,
    payload: string | object,
    qos: 0 | 1 | 2 = 1,
    retain: boolean = false
  ) => {
    try {
      await mqttService.publish(topic, payload, qos, retain);
    } catch (error) {
      console.error('Failed to publish:', error);
      throw error;
    }
  }, []);
  
  const subscribe = useCallback(async (topic: string, qos: 0 | 1 | 2 = 1) => {
    try {
      await mqttService.subscribe(topic, qos);
    } catch (error) {
      console.error('Failed to subscribe:', error);
      throw error;
    }
  }, []);
  
  const unsubscribe = useCallback(async (topic: string) => {
    try {
      await mqttService.unsubscribe(topic);
    } catch (error) {
      console.error('Failed to unsubscribe:', error);
      throw error;
    }
  }, []);
  
  const emergencyStop = useCallback(async () => {
    try {
      await mqttService.emergencyStop();
    } catch (error) {
      console.error('Failed to send emergency stop:', error);
      throw error;
    }
  }, []);
  
  const clearMessages = useCallback(() => {
    messagesRef.current = [];
    setMessages([]);
    setLastMessage(null);
    mqttService.clearMessageHistory();
  }, []);
  
  const isConnected = connectionStatus === 'connected';
  
  return {
    connectionStatus,
    messages,
    connect,
    disconnect,
    publish,
    subscribe,
    unsubscribe,
    emergencyStop,
    clearMessages,
    isConnected,
    lastMessage,
  };
};