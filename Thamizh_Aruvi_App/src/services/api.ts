import { logCache, logMqttError, MqttStatus, StageCommand } from "./mqtt";

const API_BASE_URL = "https://tamizh-aruvi.vercel.app";

export const connect = async (): Promise<{ message: string }> => {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000); // 10 second timeout for connect

    const response = await fetch(`${API_BASE_URL}/connect`, {
      method: "POST",
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      logMqttError(
        "MQTT server connection failed, continuing with Firebase sync only",
        true,
      );
      return { message: "Firebase sync active (MQTT server unavailable)" };
    }

    // Reset consecutive error count on success
    logCache.consecutiveErrors = 0;
    return response.json();
  } catch (error) {
    logMqttError(
      "MQTT server not reachable, continuing with Firebase sync only",
    );
    return { message: "Firebase sync active (MQTT server unavailable)" };
  }
};

export const disconnect = async (): Promise<{ message: string }> => {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000); // 5 second timeout

    const response = await fetch(`${API_BASE_URL}/disconnect`, {
      method: "POST",
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      logMqttError(
        "MQTT server disconnect failed, but continuing with Firebase sync",
      );
      return { message: "Firebase sync continues (MQTT server unavailable)" };
    }

    // Reset consecutive error count on success
    logCache.consecutiveErrors = 0;
    return response.json();
  } catch (error) {
    logMqttError(
      "MQTT server not reachable for disconnect, continuing with Firebase sync only",
    );
    return { message: "Firebase sync continues (MQTT server unavailable)" };
  }
};

// Regular publish function for individual MQTT topics (used by motor, photobooth, etc.)
export const publish = async (
  topic: string,
  message: string,
): Promise<{ message: string }> => {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000); // 8 second timeout for publish

    const response = await fetch(`${API_BASE_URL}/publish`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ topic, message }),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      logMqttError(
        `Failed to publish to ${topic}, hardware control may not work`,
      );
      return { message: "Publish failed (MQTT server unavailable)" };
    }

    // Reset consecutive error count on success
    logCache.consecutiveErrors = 0;
    return response.json();
  } catch (error) {
    logMqttError(`Could not publish to ${topic}, hardware control unavailable`);
    return { message: "Publish failed (MQTT server unavailable)" };
  }
};

// Simple publish function for MQTT hardware control with new payload format
export const publishStageCommand = async (
  command: StageCommand,
): Promise<{ message: string }> => {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000); // 8 second timeout for publish

    const response = await fetch(`${API_BASE_URL}/publish`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        topic: "ta25stage/command",
        message: JSON.stringify(command),
      }),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      logMqttError(
        `Failed to publish stage command, hardware control may not work`,
      );
      return { message: "Publish failed (MQTT server unavailable)" };
    }

    // Reset consecutive error count on success
    logCache.consecutiveErrors = 0;
    return response.json();
  } catch (error) {
    logMqttError(
      `Could not publish stage command, hardware control unavailable`,
    );
    return { message: "Publish failed (MQTT server unavailable)" };
  }
};

export const getStatus = async (): Promise<{
  status: MqttStatus;
  activeUsers?: string[];
}> => {
  try {
    // Create abort controller for timeout
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000); // 5 second timeout

    const response = await fetch(`${API_BASE_URL}/status`, {
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      logMqttError("Server returned non-OK status, treating as disconnected");
      return { status: "disconnected" };
    }

    // Reset consecutive error count on success
    logCache.consecutiveErrors = 0;
    return response.json();
  } catch (error) {
    // Use rate-limited logging for MQTT server connection issues
    logMqttError(
      "MQTT server not reachable, continuing with Firebase sync only",
    );
    return { status: "disconnected" };
  }
};
