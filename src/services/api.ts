const API_BASE_URL = 'https://tamizh-aruvi.vercel.app';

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

export const getStatus = async (): Promise<{ status: MqttStatus }> => {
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
