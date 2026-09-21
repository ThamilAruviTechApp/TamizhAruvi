import AsyncStorage from "@react-native-async-storage/async-storage";

export interface AppSettings {
  brokerUrl: string;
  deviceName: string;
  pythonWsUrl: string;
}

export const DEFAULT_SETTINGS: AppSettings = {
  brokerUrl: "ws://10.10.77.127:8083/mqtt",
  deviceName: "Mobile_Client",
  pythonWsUrl: "ws://localhost:8765",
};

const STORAGE_KEYS = {
  BROKER_URL: "@tamizh_aruvi_broker_url",
  DEVICE_NAME: "@tamizh_aruvi_device_name",
  PYTHON_WS_URL: "@tamizh_aruvi_python_ws_url",
};

export const SettingsService = {
  async getSettings(): Promise<AppSettings> {
    try {
      const [storedUrl, storedName, storedPythonWsUrl] = await Promise.all([
        AsyncStorage.getItem(STORAGE_KEYS.BROKER_URL),
        AsyncStorage.getItem(STORAGE_KEYS.DEVICE_NAME),
        AsyncStorage.getItem(STORAGE_KEYS.PYTHON_WS_URL),
      ]);

      return {
        brokerUrl: storedUrl?.trim() || DEFAULT_SETTINGS.brokerUrl,
        deviceName: storedName?.trim() || DEFAULT_SETTINGS.deviceName,
        pythonWsUrl: storedPythonWsUrl?.trim() || DEFAULT_SETTINGS.pythonWsUrl,
      };
    } catch (error) {
      console.error("Failed to load settings from storage:", error);
      return DEFAULT_SETTINGS;
    }
  },

  async saveSettings(settings: Partial<AppSettings>): Promise<AppSettings> {
    try {
      const current = await this.getSettings();
      const updated: AppSettings = {
        brokerUrl: settings.brokerUrl !== undefined ? settings.brokerUrl.trim() : current.brokerUrl,
        deviceName: settings.deviceName !== undefined ? settings.deviceName.trim() : current.deviceName,
        pythonWsUrl: settings.pythonWsUrl !== undefined ? settings.pythonWsUrl.trim() : current.pythonWsUrl,
      };

      await Promise.all([
        AsyncStorage.setItem(STORAGE_KEYS.BROKER_URL, updated.brokerUrl),
        AsyncStorage.setItem(STORAGE_KEYS.DEVICE_NAME, updated.deviceName),
        AsyncStorage.setItem(STORAGE_KEYS.PYTHON_WS_URL, updated.pythonWsUrl),
      ]);

      return updated;
    } catch (error) {
      console.error("Failed to save settings to storage:", error);
      throw error;
    }
  },

  async resetToDefaults(): Promise<AppSettings> {
    try {
      await Promise.all([
        AsyncStorage.removeItem(STORAGE_KEYS.BROKER_URL),
        AsyncStorage.removeItem(STORAGE_KEYS.DEVICE_NAME),
        AsyncStorage.removeItem(STORAGE_KEYS.PYTHON_WS_URL),
      ]);
      return DEFAULT_SETTINGS;
    } catch (error) {
      console.error("Failed to reset settings:", error);
      return DEFAULT_SETTINGS;
    }
  },
};
