import { useConnection } from "@/src/context/ConnectionContext";
import blccWs, { BlccWsStatus } from "@/src/services/blccWebSocket";
import { FirebaseService } from "@/src/services/firebase";
import mqttProvider, { MQTTProvider } from "@/src/services/mqtt";
import { DEFAULT_SETTINGS, SettingsService } from "@/src/services/settings";
import { Theme } from "@/src/utils/theme";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function SettingsScreen() {
  const router = useRouter();
  const { connectionStatus } = useConnection();

  const [brokerUrl, setBrokerUrl] = useState(DEFAULT_SETTINGS.brokerUrl);
  const [deviceName, setDeviceName] = useState(DEFAULT_SETTINGS.deviceName);
  const [isLoading, setIsLoading] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  // BLCC Python server states
  const [pythonWsUrl, setPythonWsUrl] = useState(DEFAULT_SETTINGS.pythonWsUrl);
  const [pyWsStatus, setPyWsStatus] = useState<BlccWsStatus>(blccWs.getStatus());
  const [isPyLoading, setIsPyLoading] = useState(false);
  const [pySaveMessage, setPySaveMessage] = useState<string | null>(null);

  // Load existing settings on mount
  useEffect(() => {
    async function load() {
      try {
        const stored = await SettingsService.getSettings();
        setBrokerUrl(stored.brokerUrl);
        setDeviceName(stored.deviceName);
        if (stored.pythonWsUrl) {
          setPythonWsUrl(stored.pythonWsUrl);
        }
      } catch (e) {
        console.error("Failed to load settings:", e);
      }
    }
    load();

    const unsubscribe = blccWs.addStatusListener(setPyWsStatus);
    return () => unsubscribe();
  }, []);

  const generatedClientId = MQTTProvider.formatClientId(deviceName);

  const handleSaveAndReconnect = async () => {
    if (!brokerUrl.trim()) {
      Alert.alert("Validation Error", "Broker URL cannot be empty.");
      return;
    }
    if (!deviceName.trim()) {
      Alert.alert("Validation Error", "Device name cannot be empty.");
      return;
    }

    setIsLoading(true);
    setSaveMessage(null);
    try {
      const result = await mqttProvider.updateSettings(
        brokerUrl.trim(),
        deviceName.trim(),
        true,
      );
      setSaveMessage(result.message || "Settings saved & connecting...");
      setTimeout(() => setSaveMessage(null), 4000);
    } catch (error: any) {
      Alert.alert("Error", error?.message || "Failed to update MQTT settings.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetDefaults = () => {
    Alert.alert(
      "Reset Settings",
      "Are you sure you want to reset the broker URL and device name to default values?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Reset",
          style: "destructive",
          onPress: async () => {
            await SettingsService.resetToDefaults();
            setBrokerUrl(DEFAULT_SETTINGS.brokerUrl);
            setDeviceName(DEFAULT_SETTINGS.deviceName);
            await mqttProvider.updateSettings(
              DEFAULT_SETTINGS.brokerUrl,
              DEFAULT_SETTINGS.deviceName,
              true,
            );
            setSaveMessage("Reset to defaults and reconnecting");
            setTimeout(() => setSaveMessage(null), 3000);
          },
        },
      ],
    );
  };

  const handleDisconnect = async () => {
    setIsLoading(true);
    try {
      await mqttProvider.disconnect();
      FirebaseService.disableSync();
    } finally {
      setIsLoading(false);
    }
  };

  const getConnectionStatusColor = () => {
    switch (connectionStatus) {
      case "connected":
        return Theme.colors.success;
      case "connecting":
        return Theme.colors.warning;
      case "disconnected":
        return Theme.colors.textSecondary;
      case "error":
      default:
        return Theme.colors.error;
    }
  };

  const handleSaveAndConnectPython = async () => {
    if (!pythonWsUrl.trim()) {
      Alert.alert("Validation Error", "Python WebSocket URL cannot be empty.");
      return;
    }

    setIsPyLoading(true);
    setPySaveMessage(null);
    try {
      await SettingsService.saveSettings({ pythonWsUrl: pythonWsUrl.trim() });
      const result = await blccWs.connect(pythonWsUrl.trim());
      setPySaveMessage(result.message);
      setTimeout(() => setPySaveMessage(null), 4000);
    } catch (error: any) {
      Alert.alert("Error", error?.message || "Failed to connect to Python server.");
    } finally {
      setIsPyLoading(false);
    }
  };

  const handleDisconnectPython = () => {
    blccWs.disconnect();
  };

  const getPyConnectionStatusColor = () => {
    switch (pyWsStatus) {
      case "connected":
        return Theme.colors.success;
      case "connecting":
        return Theme.colors.warning;
      case "disconnected":
        return Theme.colors.textSecondary;
      case "error":
      default:
        return Theme.colors.error;
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      <StatusBar style={Platform.OS === "ios" ? "light" : "auto"} />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {/* Header Description */}
          <View style={styles.header}>
            <Text style={styles.headerTitle}>MQTT Settings</Text>
            <Text style={styles.headerSubtitle}>
              Configure your direct broker connection and device identifier
            </Text>
          </View>

          {/* Connection Status Card */}
          <View style={styles.card}>
            <View style={styles.statusRow}>
              <View>
                <Text style={styles.cardLabel}>Live Status</Text>
                <Text
                  style={[
                    styles.statusText,
                    { color: getConnectionStatusColor() },
                  ]}
                >
                  {connectionStatus.toUpperCase()}
                </Text>
              </View>
              <View
                style={[
                  styles.statusIndicator,
                  { backgroundColor: getConnectionStatusColor() },
                ]}
              />
            </View>

            {connectionStatus === "connected" && (
              <TouchableOpacity
                style={styles.secondaryButton}
                onPress={handleDisconnect}
                disabled={isLoading}
              >
                <Text style={styles.secondaryButtonText}>Disconnect</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Form Fields Card */}
          <View style={styles.card}>
            {/* Broker URL Field */}
            <View style={styles.fieldGroup}>
              <View style={styles.labelRow}>
                <Text style={styles.label}>MQTT Broker WebSocket URL</Text>
                <TouchableOpacity
                  onPress={() => setBrokerUrl(DEFAULT_SETTINGS.brokerUrl)}
                >
                  <Text style={styles.linkText}>Reset URL</Text>
                </TouchableOpacity>
              </View>
              <TextInput
                style={styles.input}
                value={brokerUrl}
                onChangeText={setBrokerUrl}
                placeholder="ws://10.10.77.127:8083/mqtt"
                placeholderTextColor={Theme.colors.textSecondary}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
              />
              <Text style={styles.helperText}>
                Use WebSocket protocol (ws:// or wss://). Typical EMQX port is
                8083 for ws.
              </Text>
            </View>

            {/* Device Name Field */}
            <View style={styles.fieldGroup}>
              <View style={styles.labelRow}>
                <Text style={styles.label}>Device Name</Text>
                <TouchableOpacity
                  onPress={() => setDeviceName(DEFAULT_SETTINGS.deviceName)}
                >
                  <Text style={styles.linkText}>Reset Name</Text>
                </TouchableOpacity>
              </View>
              <TextInput
                style={styles.input}
                value={deviceName}
                onChangeText={setDeviceName}
                placeholder="e.g. Stage_Manager or Lamp_Control"
                placeholderTextColor={Theme.colors.textSecondary}
                autoCapitalize="words"
                autoCorrect={false}
              />
              <Text style={styles.helperText}>
                Used to generate your unique MQTT client identifier.
              </Text>
            </View>

            {/* Client ID Preview Card */}
            <View style={styles.clientIdPreview}>
              <Text style={styles.clientIdLabel}>Active MQTT Client ID:</Text>
              <Text style={styles.clientIdValue}>{generatedClientId}</Text>
            </View>
          </View>

          {/* Save Status Banner */}
          {saveMessage && (
            <View style={styles.messageBanner}>
              <Text style={styles.messageBannerText}>{saveMessage}</Text>
            </View>
          )}

          {/* Action Buttons */}
          <View style={styles.actionsContainer}>
            <TouchableOpacity
              style={[styles.primaryButton, isLoading && styles.buttonDisabled]}
              onPress={handleSaveAndReconnect}
              disabled={isLoading}
            >
              {isLoading ? (
                <ActivityIndicator color={Theme.colors.white} />
              ) : (
                <Text style={styles.primaryButtonText}>Save & Reconnect</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.outlineButton}
              onPress={handleResetDefaults}
              disabled={isLoading}
            >
              <Text style={styles.outlineButtonText}>Restore All Defaults</Text>
            </TouchableOpacity>
          </View>

          {/* Divider */}
          <View style={styles.sectionDivider} />

          {/* BLCC Python Server Section */}
          <View style={styles.header}>
            <Text style={styles.headerTitle}>BLCC Python Server</Text>
            <Text style={styles.headerSubtitle}>
              Audio-reactive backdrop lighting cue controller WebSocket bridge
            </Text>
          </View>

          {/* Python Server Connection Status Card */}
          <View style={styles.card}>
            <View style={styles.statusRow}>
              <View>
                <Text style={styles.cardLabel}>Python Server Status</Text>
                <Text
                  style={[
                    styles.statusText,
                    { color: getPyConnectionStatusColor() },
                  ]}
                >
                  {pyWsStatus.toUpperCase()}
                </Text>
              </View>
              <View
                style={[
                  styles.statusIndicator,
                  { backgroundColor: getPyConnectionStatusColor() },
                ]}
              />
            </View>

            {pyWsStatus === "connected" && (
              <TouchableOpacity
                style={styles.secondaryButton}
                onPress={handleDisconnectPython}
                disabled={isPyLoading}
              >
                <Text style={styles.secondaryButtonText}>Disconnect</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Python Server URL Card */}
          <View style={styles.card}>
            <View style={styles.fieldGroup}>
              <View style={styles.labelRow}>
                <Text style={styles.label}>Python WebSocket URL</Text>
                <TouchableOpacity
                  onPress={() => setPythonWsUrl(DEFAULT_SETTINGS.pythonWsUrl)}
                >
                  <Text style={styles.linkText}>Reset URL</Text>
                </TouchableOpacity>
              </View>
              <TextInput
                style={styles.input}
                value={pythonWsUrl}
                onChangeText={setPythonWsUrl}
                placeholder="ws://localhost:8765"
                placeholderTextColor={Theme.colors.textSecondary}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
              />
              <Text style={styles.helperText}>
                Point to your local venue audio-analysis / cue bridge on the local network (e.g. ws://192.168.1.100:8765).
              </Text>
            </View>
          </View>

          {/* Python Save Status Banner */}
          {pySaveMessage && (
            <View style={styles.messageBanner}>
              <Text style={styles.messageBannerText}>{pySaveMessage}</Text>
            </View>
          )}

          {/* Python Server Action Buttons */}
          <View style={styles.actionsContainer}>
            <TouchableOpacity
              style={[styles.primaryButton, { backgroundColor: '#8B5CF6' }, isPyLoading && styles.buttonDisabled]}
              onPress={handleSaveAndConnectPython}
              disabled={isPyLoading}
            >
              {isPyLoading ? (
                <ActivityIndicator color={Theme.colors.white} />
              ) : (
                <Text style={styles.primaryButtonText}>Save & Connect to BLCC Server</Text>
              )}
            </TouchableOpacity>
          </View>

          {/* Troubleshooting Info */}
          <View style={styles.infoCard}>
            <Text style={styles.infoTitle}>💡 Connection Tips</Text>
            <Text style={styles.infoBullet}>
              • Make sure your mobile device is connected to the same Wi-Fi
              network as the MQTT broker when using a local IP.
            </Text>
            <Text style={styles.infoBullet}>
              • Direct WebSocket URLs must begin with{" "}
              <Text style={{ fontWeight: "bold" }}>ws://</Text> (or{" "}
              <Text style={{ fontWeight: "bold" }}>wss://</Text> for SSL).
            </Text>
            <Text style={styles.infoBullet}>
              • Each connected phone should have a distinct Device Name so
              client IDs do not clash on the broker.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Theme.colors.background,
  },
  scrollContent: {
    padding: Theme.spacing.lg,
    paddingBottom:
      Platform.OS === "android" ? Theme.spacing["4xl"] : Theme.spacing["2xl"],
  },
  header: {
    marginBottom: Theme.spacing.xl,
  },
  headerTitle: {
    fontSize: Theme.fonts.size["2xl"],
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.primary,
    marginBottom: Theme.spacing.xs,
  },
  headerSubtitle: {
    fontSize: Theme.fonts.size.sm,
    color: Theme.colors.textSecondary,
  },
  card: {
    ...Theme.card.elevated,
    marginBottom: Theme.spacing.lg,
  },
  statusRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  cardLabel: {
    fontSize: Theme.fonts.size.xs,
    color: Theme.colors.textSecondary,
    fontWeight: Theme.fonts.weight.medium,
    textTransform: "uppercase",
    marginBottom: 2,
  },
  statusText: {
    fontSize: Theme.fonts.size.lg,
    fontWeight: Theme.fonts.weight.bold,
  },
  statusIndicator: {
    width: 14,
    height: 14,
    borderRadius: 7,
  },
  fieldGroup: {
    marginBottom: Theme.spacing.lg,
  },
  labelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Theme.spacing.xs,
  },
  label: {
    fontSize: Theme.fonts.size.sm,
    fontWeight: Theme.fonts.weight.semibold,
    color: Theme.colors.text,
  },
  linkText: {
    fontSize: Theme.fonts.size.xs,
    color: Theme.colors.primary,
    fontWeight: Theme.fonts.weight.medium,
  },
  input: {
    backgroundColor: Theme.colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Theme.colors.border,
    borderRadius: Theme.borderRadius.md,
    paddingHorizontal: Theme.spacing.md,
    paddingVertical:
      Platform.OS === "ios" ? Theme.spacing.md : Theme.spacing.sm,
    fontSize: Theme.fonts.size.md,
    color: Theme.colors.text,
  },
  helperText: {
    fontSize: Theme.fonts.size.xs,
    color: Theme.colors.textSecondary,
    marginTop: 4,
  },
  clientIdPreview: {
    backgroundColor: Theme.colors.surfaceSecondary,
    padding: Theme.spacing.md,
    borderRadius: Theme.borderRadius.md,
    borderLeftWidth: 4,
    borderLeftColor: Theme.colors.primary,
  },
  clientIdLabel: {
    fontSize: Theme.fonts.size.xs,
    color: Theme.colors.textSecondary,
    fontWeight: Theme.fonts.weight.semibold,
    marginBottom: 2,
  },
  clientIdValue: {
    fontSize: Theme.fonts.size.sm,
    fontFamily: Platform.OS === "ios" ? "Courier" : "monospace",
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.primary,
  },
  messageBanner: {
    backgroundColor: Theme.colors.surfaceSecondary,
    padding: Theme.spacing.md,
    borderRadius: Theme.borderRadius.md,
    marginBottom: Theme.spacing.lg,
    borderWidth: 1,
    borderColor: Theme.colors.success,
  },
  messageBannerText: {
    color: Theme.colors.success,
    fontSize: Theme.fonts.size.sm,
    fontWeight: Theme.fonts.weight.medium,
    textAlign: "center",
  },
  actionsContainer: {
    gap: Theme.spacing.md,
    marginBottom: Theme.spacing.xl,
  },
  primaryButton: {
    backgroundColor: Theme.colors.primary,
    paddingVertical: Theme.spacing.md,
    borderRadius: Theme.borderRadius.full,
    alignItems: "center",
    justifyContent: "center",
    ...Theme.shadows.md,
  },
  primaryButtonText: {
    color: Theme.colors.white,
    fontSize: Theme.fonts.size.md,
    fontWeight: Theme.fonts.weight.bold,
  },
  secondaryButton: {
    marginTop: Theme.spacing.md,
    paddingVertical: Theme.spacing.sm,
    paddingHorizontal: Theme.spacing.md,
    borderRadius: Theme.borderRadius.md,
    backgroundColor: Theme.colors.surfaceSecondary,
    alignItems: "center",
  },
  secondaryButtonText: {
    color: Theme.colors.error,
    fontSize: Theme.fonts.size.sm,
    fontWeight: Theme.fonts.weight.semibold,
  },
  outlineButton: {
    borderWidth: 1,
    borderColor: Theme.colors.border,
    paddingVertical: Theme.spacing.md,
    borderRadius: Theme.borderRadius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  outlineButtonText: {
    color: Theme.colors.textSecondary,
    fontSize: Theme.fonts.size.sm,
    fontWeight: Theme.fonts.weight.medium,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  infoCard: {
    backgroundColor: Theme.colors.surfaceSecondary,
    padding: Theme.spacing.lg,
    borderRadius: Theme.borderRadius.lg,
    borderWidth: 1,
    borderColor: Theme.colors.border,
  },
  infoTitle: {
    fontSize: Theme.fonts.size.sm,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.text,
    marginBottom: Theme.spacing.sm,
  },
  infoBullet: {
    fontSize: Theme.fonts.size.xs,
    color: Theme.colors.textSecondary,
    lineHeight: 18,
    marginBottom: Theme.spacing.xs,
  },
  sectionDivider: {
    height: 1,
    backgroundColor: Theme.colors.border,
    marginVertical: Theme.spacing.xl,
  },
});
