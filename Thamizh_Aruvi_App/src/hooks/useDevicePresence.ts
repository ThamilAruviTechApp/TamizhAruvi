import { useEffect, useState } from "react";
import { FirebaseService } from "../services/firebase";
import mqttProvider from "../services/mqtt";

/**
 * Tracks real-time presence of a single ESP32 device using MQTT LWT & Firebase fallback
 */
export function useSingleDevicePresence(topic: string, defaultState: boolean = false) {
  const [isOnline, setIsOnline] = useState<boolean>(defaultState);

  useEffect(() => {
    let isMounted = true;

    const handlePayload = (msg: string | null) => {
      if (!isMounted || !msg) return;
      const clean = msg.trim().toUpperCase();
      if (clean === "ONLINE" || clean === "1" || clean === "TRUE") {
        setIsOnline(true);
      } else if (clean === "OFFLINE" || clean === "0" || clean === "FALSE") {
        setIsOnline(false);
      }
    };

    // 1. MQTT Direct Subscription (Zero Latency over local broker)
    const unsubscribeMqtt = mqttProvider.subscribe(topic, (_t, message) => {
      handlePayload(message);
    });

    // 2. Firebase RTDB Subscription (Cloud Mirror / Multi-device Sync)
    const unsubscribeFirebase = FirebaseService.subscribeToDeviceState(topic, (val) => {
      handlePayload(val);
    });

    // 3. Initial fetch from Firebase cache
    FirebaseService.getDeviceState(topic)
      .then((val) => {
        if (isMounted && val) handlePayload(val);
      })
      .catch(() => {});

    return () => {
      isMounted = false;
      unsubscribeMqtt();
      unsubscribeFirebase();
    };
  }, [topic]);

  return isOnline;
}

export interface KingPanelsPresence {
  nodes: Record<number, boolean>;
  onlineCount: number;
  totalCount: number;
}

/**
 * Tracks real-time presence of all 6 ESP32 King Control panels
 */
export function useKingPanelsPresence(): KingPanelsPresence {
  const [nodes, setNodes] = useState<Record<number, boolean>>({
    1: false,
    2: false,
    3: false,
    4: false,
    5: false,
    6: false,
  });

  useEffect(() => {
    let isMounted = true;

    const updateNode = (id: number, status: string | null) => {
      if (!isMounted || !status) return;
      const clean = status.trim().toUpperCase();
      const online = clean === "ONLINE" || clean === "1" || clean === "TRUE";
      setNodes((prev) => {
        if (prev[id] === online) return prev;
        return { ...prev, [id]: online };
      });
    };

    // 1. MQTT Wildcard Subscription for all 6 panels
    const unsubscribeMqtt = mqttProvider.subscribe("tamizhAruvi/kingcontrol/+/online", (topic, message) => {
      const match = topic.match(/light(\d+)\/online/);
      if (match && match[1]) {
        const id = parseInt(match[1], 10);
        if (id >= 1 && id <= 6) {
          updateNode(id, message);
        }
      }
    });

    // 2. Firebase listeners for each light
    const unsubs: (() => void)[] = [];
    for (let i = 1; i <= 6; i++) {
      const topic = `tamizhAruvi/kingcontrol/light${i}/online`;
      const unsub = FirebaseService.subscribeToDeviceState(topic, (val) => {
        updateNode(i, val);
      });
      unsubs.push(unsub);

      // Initial read
      FirebaseService.getDeviceState(topic)
        .then((val) => {
          if (isMounted && val) updateNode(i, val);
        })
        .catch(() => {});
    }

    return () => {
      isMounted = false;
      unsubscribeMqtt();
      unsubs.forEach((u) => u());
    };
  }, []);

  const onlineCount = Object.values(nodes).filter(Boolean).length;

  return {
    nodes,
    onlineCount,
    totalCount: 6,
  };
}
