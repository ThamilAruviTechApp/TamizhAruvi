import { getStatus } from '@/src/services/api';
import React, { createContext, ReactNode, useContext, useEffect, useState } from 'react';

type MqttStatus = 'connected' | 'disconnected' | 'connecting' | 'error';

interface ConnectionContextType {
  connectionStatus: MqttStatus;
  isConnected: boolean;
}

const ConnectionContext = createContext<ConnectionContextType | undefined>(undefined);

export const ConnectionProvider = ({ children }: { children: ReactNode }) => {
  const [connectionStatus, setConnectionStatus] = useState<MqttStatus>('disconnected');

  useEffect(() => {
    const checkStatus = async () => {
      try {
        const response = await getStatus();
        setConnectionStatus(response.status);
      } catch (error) {
        console.error('Error getting status in ConnectionProvider:', error);
        setConnectionStatus('error');
      }
    };

    checkStatus(); // Initial check
    const interval = setInterval(checkStatus, 3000); // Poll every 3 seconds

    return () => clearInterval(interval);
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
