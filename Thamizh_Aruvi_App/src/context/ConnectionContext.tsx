import { addStatusListener } from '@/src/services/api';
import { MqttStatus } from '@/src/services/mqtt';
import React, { createContext, ReactNode, useContext, useEffect, useState } from 'react';

interface ConnectionContextType {
  connectionStatus: MqttStatus;
  isConnected: boolean;
}

const ConnectionContext = createContext<ConnectionContextType | undefined>(undefined);

export const ConnectionProvider = ({ children }: { children: ReactNode }) => {
  const [connectionStatus, setConnectionStatus] = useState<MqttStatus>('disconnected');

  useEffect(() => {
    // Subscribe to immediate event-driven status changes from MQTT client
    const unsubscribe = addStatusListener((status) => {
      setConnectionStatus(status);
    });

    return () => {
      unsubscribe();
    };
  }, []);

  const isConnected = connectionStatus === 'connected';

  return (
    <ConnectionContext.Provider value={{ connectionStatus, isConnected }}>
      {children}
    </ConnectionContext.Provider>
  );
};

export const useConnection = () => {
  const context = useContext(ConnectionContext);
  if (context === undefined) {
    throw new Error('useConnection must be used within a ConnectionProvider');
  }
  return context;
};
