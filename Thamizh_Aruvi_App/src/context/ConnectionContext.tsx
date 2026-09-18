import { addStatusListener } from '@/src/services/api';
import { MqttStatus } from '@/src/services/mqtt';
import { blccWs, BlccWsStatus } from '@/src/services/blccWebSocket';
import { FirebaseService } from '@/src/services/firebase';
import React, { createContext, ReactNode, useContext, useEffect, useState } from 'react';

interface ConnectionContextType {
  connectionStatus: MqttStatus;
  isConnected: boolean;
  pythonStatus: BlccWsStatus;
  isPythonConnected: boolean;
  isFirebaseSyncEnabled: boolean;
}

const ConnectionContext = createContext<ConnectionContextType | undefined>(undefined);

export const ConnectionProvider = ({ children }: { children: ReactNode }) => {
  const [connectionStatus, setConnectionStatus] = useState<MqttStatus>('disconnected');
  const [pythonStatus, setPythonStatus] = useState<BlccWsStatus>(blccWs.getStatus());
  const [isFirebaseSyncEnabled, setIsFirebaseSyncEnabled] = useState<boolean>(
    FirebaseService.isSyncEnabled()
  );

  useEffect(() => {
    // Subscribe to immediate event-driven status changes from MQTT client
    const unsubscribeMqtt = addStatusListener((status) => {
      setConnectionStatus(status);
    });

    // Subscribe to immediate event-driven status changes from BLCC Python WebSocket
    const unsubscribePy = blccWs.addStatusListener((status) => {
      setPythonStatus(status);
    });

    // Subscribe to immediate event-driven status changes from Firebase synchronization
    const unsubscribeFirebase = FirebaseService.addSyncListener((enabled) => {
      setIsFirebaseSyncEnabled(enabled);
    });

    return () => {
      unsubscribeMqtt();
      unsubscribePy();
      unsubscribeFirebase();
    };
  }, []);

  const isConnected = connectionStatus === 'connected';
  const isPythonConnected = pythonStatus === 'connected';

  return (
    <ConnectionContext.Provider
      value={{
        connectionStatus,
        isConnected,
        pythonStatus,
        isPythonConnected,
        isFirebaseSyncEnabled,
      }}
    >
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
