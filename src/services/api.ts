const API_BASE_URL = 'https://tamizh-aruvi.vercel.app';

// Generate a unique user ID for this session
const USER_ID = `user_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

type MqttStatus = 'connected' | 'disconnected' | 'connecting' | 'error';

export const connect = async (): Promise<{ message: string }> => {
  try {
    const response = await fetch(`${API_BASE_URL}/connect`, { method: 'POST' });
    if (!response.ok) {
      throw new Error('Failed to connect');
    }
    return response.json();
  } catch (error) {
    console.error('Error connecting via API:', error);
    throw error;
  }
};

export const disconnect = async (): Promise<{ message: string }> => {
  try {
    const response = await fetch(`${API_BASE_URL}/disconnect`, { method: 'POST' });
    if (!response.ok) {
      throw new Error('Failed to disconnect');
    }
    return response.json();
  } catch (error) {
    console.error('Error disconnecting via API:', error);
    throw error;
  }
};

// New centralized control function for multi-user environment
export const controlDevice = async (device: string, action: string, value: any): Promise<any> => {
  try {
    const response = await fetch(`${API_BASE_URL}/control`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ device, action, value, userId: USER_ID }),
    });
    
    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.message || 'Failed to control device');
    }
    
    return response.json();
  } catch (error) {
    console.error(`Error controlling ${device}.${action}:`, error);
    throw error;
  }
};

// Get current device state from server (single source of truth)
export const getDeviceState = async (): Promise<any> => {
  try {
    const response = await fetch(`${API_BASE_URL}/state`);
    if (!response.ok) {
      throw new Error('Failed to get device state');
    }
    return response.json();
  } catch (error) {
    console.error('Error getting device state:', error);
    throw error;
  }
};

// Legacy publish function (deprecated but kept for compatibility)
export const publish = async (topic: string, message: string): Promise<{ message: string }> => {
  try {
    const response = await fetch(`${API_BASE_URL}/publish`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ topic, message }),
    });
    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.message || 'Failed to publish');
    }
    return response.json();
  } catch (error) {
    console.error(`Error publishing to ${topic} via API:`, error);
    throw error;
  }
};

export const getStatus = async (): Promise<{ status: MqttStatus; activeUsers?: string[] }> => {
  try {
    const response = await fetch(`${API_BASE_URL}/status`);
    if (!response.ok) {
      throw new Error('Failed to get status');
    }
    return response.json();
  } catch (error) {
    console.error('Error getting status via API:', error);
    return { status: 'error' };
  }
};
