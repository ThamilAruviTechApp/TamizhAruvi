import AsyncStorage from "@react-native-async-storage/async-storage";

export interface AppSettings {
  brokerUrl: string;
  deviceName: string;
}

export const DEFAULT_SETTINGS: AppSettings = {
  brokerUrl: "ws://10.10.77.127:8083/mqtt",
  deviceName: "Mobile_Client",
};

const STORAGE_KEYS = {
  BROKER_URL: "@tamizh_aruvi_broker_url",
  DEVICE_NAME: "@tamizh_aruvi_device_name",
};

export const SettingsService = {
  async getSettings(): Promise<AppSettings> {
    try {
      const [storedUrl, storedName] = await Promise.all([
        AsyncStorage.getItem(STORAGE_KEYS.BROKER_URL),
        AsyncStorage.getItem(STORAGE_KEYS.DEVICE_NAME),
      ]);

      return {
        brokerUrl: storedUrl?.trim() || DEFAULT_SETTINGS.brokerUrl,
        deviceName: storedName?.trim() || DEFAULT_SETTINGS.deviceName,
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
      };

      await Promise.all([
        AsyncStorage.setItem(STORAGE_KEYS.BROKER_URL, updated.brokerUrl),
        AsyncStorage.setItem(STORAGE_KEYS.DEVICE_NAME, updated.deviceName),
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
      ]);
      return DEFAULT_SETTINGS;
    } catch (error) {
      console.error("Failed to reset settings:", error);
      return DEFAULT_SETTINGS;
    }
  },
};
