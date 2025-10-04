/**
 * Development Configuration
 * 
 * This file contains development-specific settings that can be used
 * to control app behavior during development and testing.
 */

export const DEV_CONFIG = {
  /**
   * Development Mode
   * When true, allows UI interaction without MQTT connection for testing
   * Set to false for production builds
   */
  DEVELOPMENT_MODE: true,

  /**
   * Mock Data Mode
   * When true, uses mock data instead of real MQTT messages
   */
  MOCK_DATA_MODE: false,

  /**
   * Debug Logging
   * When true, enables verbose console logging
   */
  DEBUG_LOGGING: true,

  /**
   * Skip Connection Checks
   * When true, bypasses MQTT connection requirements for UI interactions
   */
  SKIP_CONNECTION_CHECKS: true,
} as const;

/**
 * Helper function to check if UI should be enabled
 * @param isConnected - Current MQTT connection status
 * @returns true if UI should be enabled (either connected or in dev mode)
 */
export const isUIEnabled = (isConnected: boolean): boolean => {
  return DEV_CONFIG.DEVELOPMENT_MODE || isConnected;
};

/**
 * Helper function to check if MQTT operations should be attempted
 * @param isConnected - Current MQTT connection status
 * @returns true if MQTT operations should be attempted
 */
export const shouldUseMqtt = (isConnected: boolean): boolean => {
  return isConnected && !DEV_CONFIG.MOCK_DATA_MODE;
};