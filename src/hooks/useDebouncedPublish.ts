import { useCallback, useRef } from 'react';
import { useMqtt } from './useMqtt';

export interface UseDebouncedPublishOptions {
  delay?: number;
  qos?: 0 | 1 | 2;
  retain?: boolean;
}

export const useDebouncedPublish = (options: UseDebouncedPublishOptions = {}) => {
  const { delay = 300, qos = 1, retain = false } = options;
  const { publish, isConnected } = useMqtt();
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingPublishRef = useRef<{
    topic: string;
    payload: string | object;
    qos: 0 | 1 | 2;
    retain: boolean;
  } | null>(null);
  
  const debouncedPublish = useCallback(
    (topic: string, payload: string | object, customQos?: 0 | 1 | 2, customRetain?: boolean) => {
      // Clear existing timeout
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
      
      // Store the pending publish
      pendingPublishRef.current = {
        topic,
        payload,
        qos: customQos ?? qos,
        retain: customRetain ?? retain,
      };
      
      // Set new timeout
      timeoutRef.current = setTimeout(async () => {
        if (pendingPublishRef.current && isConnected) {
          try {
            await publish(
              pendingPublishRef.current.topic,
              pendingPublishRef.current.payload,
              pendingPublishRef.current.qos,
              pendingPublishRef.current.retain
            );
          } catch (error) {
            console.error('Debounced publish failed:', error);
          }
        }
        pendingPublishRef.current = null;
        timeoutRef.current = null;
      }, delay);
    },
    [publish, isConnected, delay, qos, retain]
  );
  
  const flushPendingPublish = useCallback(async () => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    
    if (pendingPublishRef.current && isConnected) {
      try {
        await publish(
          pendingPublishRef.current.topic,
          pendingPublishRef.current.payload,
          pendingPublishRef.current.qos,
          pendingPublishRef.current.retain
        );
      } catch (error) {
        console.error('Flush pending publish failed:', error);
      }
      pendingPublishRef.current = null;
    }
  }, [publish, isConnected]);
  
  const cancelPendingPublish = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    pendingPublishRef.current = null;
  }, []);
  
  return {
    debouncedPublish,
    flushPendingPublish,
    cancelPendingPublish,
    hasPendingPublish: !!pendingPublishRef.current,
  };
};