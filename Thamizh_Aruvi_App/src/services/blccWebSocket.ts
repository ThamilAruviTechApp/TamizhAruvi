import { SettingsService } from './settings';

export type BlccWsStatus = 'connected' | 'connecting' | 'disconnected' | 'error';

export interface BlccCommandPayload {
  cmd: string;
  [key: string]: any;
}

class BlccWebSocketService {
  private socket: WebSocket | null = null;
  private currentStatus: BlccWsStatus = 'disconnected';
  private currentUrl: string = 'ws://localhost:8765';
  private listeners: Set<(status: BlccWsStatus) => void> = new Set();
  private messageListeners: Set<(data: any) => void> = new Set();
  private reconnectTimeout: any = null;
  private shouldAutoReconnect: boolean = false;

  constructor() {
    this.init();
  }

  private async init() {
    try {
      const settings = await SettingsService.getSettings();
      if (settings.pythonWsUrl) {
        this.currentUrl = settings.pythonWsUrl;
      }
    } catch (e) {
      console.warn('BlccWebSocket: Failed to load initial URL', e);
    }
  }

  public getStatus(): BlccWsStatus {
    return this.currentStatus;
  }

  public getUrl(): string {
    return this.currentUrl;
  }

  public addStatusListener(listener: (status: BlccWsStatus) => void): () => void {
    this.listeners.add(listener);
    listener(this.currentStatus);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public addMessageListener(listener: (data: any) => void): () => void {
    this.messageListeners.add(listener);
    return () => {
      this.messageListeners.delete(listener);
    };
  }

  private setStatus(status: BlccWsStatus) {
    if (this.currentStatus !== status) {
      this.currentStatus = status;
      this.listeners.forEach((listener) => {
        try {
          listener(status);
        } catch (e) {
          console.error('Error in Blcc status listener:', e);
        }
      });
    }
  }

  public async connect(targetUrl?: string): Promise<{ success: boolean; message: string }> {
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }

    const url = (targetUrl || this.currentUrl).trim();
    if (!url) {
      this.setStatus('error');
      return { success: false, message: 'Invalid WebSocket URL' };
    }

    this.currentUrl = url;
    this.shouldAutoReconnect = true;

    // If existing socket open/connecting, close it first
    if (this.socket) {
      try {
        this.socket.onclose = null;
        this.socket.onerror = null;
        this.socket.onmessage = null;
        this.socket.close();
      } catch (e) {
        // ignore
      }
      this.socket = null;
    }

    this.setStatus('connecting');

    return new Promise((resolve) => {
      try {
        const ws = new WebSocket(url);

        const connectionTimeout = setTimeout(() => {
          if (ws.readyState !== WebSocket.OPEN) {
            try {
              ws.close();
            } catch (e) {}
            this.setStatus('error');
            resolve({ success: false, message: 'Connection timed out' });
          }
        }, 5000);

        ws.onopen = () => {
          clearTimeout(connectionTimeout);
          this.socket = ws;
          this.setStatus('connected');
          console.log(`[BLCC] Connected to ${url}`);
          resolve({ success: true, message: `Connected to ${url}` });
        };

        ws.onclose = (event) => {
          clearTimeout(connectionTimeout);
          console.log('[BLCC] WebSocket closed:', event.code, event.reason);
          this.socket = null;
          this.setStatus('disconnected');
        };

        ws.onerror = (error) => {
          clearTimeout(connectionTimeout);
          console.warn('[BLCC] WebSocket error:', error);
          this.setStatus('error');
          resolve({ success: false, message: 'WebSocket connection failed' });
        };

        ws.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            this.messageListeners.forEach((listener) => {
              try {
                listener(data);
              } catch (e) {
                console.error('Error in BLCC message listener:', e);
              }
            });
          } catch (e) {
            // raw string message
            this.messageListeners.forEach((listener) => listener(event.data));
          }
        };
      } catch (err: any) {
        this.setStatus('error');
        resolve({ success: false, message: err?.message || 'Failed to create WebSocket' });
      }
    });
  }

  public disconnect() {
    this.shouldAutoReconnect = false;
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }
    if (this.socket) {
      try {
        this.socket.close();
      } catch (e) {}
      this.socket = null;
    }
    this.setStatus('disconnected');
  }

  public send(payload: BlccCommandPayload): boolean {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      try {
        const json = JSON.stringify(payload);
        this.socket.send(json);
        console.log('[BLCC] Sent:', json);
        return true;
      } catch (err) {
        console.error('[BLCC] Failed to send payload:', err);
        return false;
      }
    } else {
      console.warn('[BLCC] Cannot send, socket not open. State:', this.socket?.readyState);
      return false;
    }
  }
}

export const blccWs = new BlccWebSocketService();
export default blccWs;
