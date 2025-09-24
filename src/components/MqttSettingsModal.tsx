import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Switch,
  Alert,
} from 'react-native';
import { Theme } from '../utils/theme';
import { useMqtt } from '../hooks/useMqtt';
import { MqttConnectionConfig } from '../services/mqttService';

interface MqttSettingsModalProps {
  visible: boolean;
  onClose: () => void;
}

export const MqttSettingsModal: React.FC<MqttSettingsModalProps> = ({
  visible,
  onClose,
}) => {
  const { connect, disconnect, connectionStatus } = useMqtt();
  
  const [config, setConfig] = useState<MqttConnectionConfig>({
    host: 'broker.hivemq.com',
    port: 1883,
    username: '',
    password: '',
    useSSL: false,
    clientId: `tamizhAruvi_${Math.random().toString(16).substr(2, 8)}`,
  });
  
  const [isConnecting, setIsConnecting] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);

  useEffect(() => {
    // Load existing config when modal opens
    if (visible) {
      loadExistingConfig();
    }
  }, [visible]);

  const loadExistingConfig = async () => {
    try {
      // The useMqtt hook should provide a way to get current config
      // For now, we'll use defaults
    } catch (error) {
      console.error('Failed to load existing config:', error);
    }
  };

  const handleConnect = async () => {
    if (!config.host.trim()) {
      Alert.alert('Error', 'Please enter a broker host');
      return;
    }

    setIsConnecting(true);
    try {
      await connect(config);
      Alert.alert('Success', 'Connected to MQTT broker successfully!');
      onClose();
    } catch (error) {
      Alert.alert('Connection Failed', `Failed to connect: ${error}`);
    } finally {
      setIsConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    try {
      await disconnect();
      Alert.alert('Disconnected', 'Disconnected from MQTT broker');
    } catch (error) {
      Alert.alert('Error', `Failed to disconnect: ${error}`);
    }
  };

  const handleTestConnection = async () => {
    setIsConnecting(true);
    try {
      // Create a temporary connection to test
      const testConfig = { ...config, clientId: `test_${Date.now()}` };
      await connect(testConfig);
      Alert.alert('Test Successful', 'Connection test passed!');
      await disconnect();
    } catch (error) {
      Alert.alert('Test Failed', `Connection test failed: ${error}`);
    } finally {
      setIsConnecting(false);
    }
  };

  const generateClientId = () => {
    const newClientId = `tamizhAruvi_${Math.random().toString(16).substr(2, 8)}`;
    setConfig(prev => ({ ...prev, clientId: newClientId }));
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} style={styles.closeButton}>
            <Text style={styles.closeButtonText}>Cancel</Text>
          </TouchableOpacity>
          <Text style={styles.title}>MQTT Settings</Text>
          <TouchableOpacity onPress={handleConnect} style={styles.saveButton} disabled={isConnecting}>
            <Text style={styles.saveButtonText}>
              {isConnecting ? 'Connecting...' : 'Connect'}
            </Text>
          </TouchableOpacity>
        </View>

        <ScrollView style={styles.content} contentContainerStyle={styles.contentContainer}>
          {/* Connection Status */}
          <View style={styles.statusSection}>
            <Text style={styles.sectionTitle}>Connection Status</Text>
            <View style={styles.statusContainer}>
              <View style={[styles.statusIndicator, { 
                backgroundColor: connectionStatus === 'connected' ? Theme.colors.connected : Theme.colors.disconnected 
              }]} />
              <Text style={styles.statusText}>{connectionStatus.toUpperCase()}</Text>
              {connectionStatus === 'connected' && (
                <TouchableOpacity onPress={handleDisconnect} style={styles.disconnectButton}>
                  <Text style={styles.disconnectButtonText}>Disconnect</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>

          {/* Basic Settings */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Broker Settings</Text>
            
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Host *</Text>
              <TextInput
                style={styles.input}
                value={config.host}
                onChangeText={(text) => setConfig(prev => ({ ...prev, host: text }))}
                placeholder="broker.hivemq.com"
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Port *</Text>
              <TextInput
                style={styles.input}
                value={config.port.toString()}
                onChangeText={(text) => setConfig(prev => ({ ...prev, port: parseInt(text) || 1883 }))}
                placeholder="1883"
                keyboardType="numeric"
              />
            </View>

            <View style={styles.switchGroup}>
              <Text style={styles.label}>Use SSL/TLS</Text>
              <Switch
                value={config.useSSL}
                onValueChange={(value) => setConfig(prev => ({ 
                  ...prev, 
                  useSSL: value,
                  port: value ? 8883 : 1883  // Auto-adjust port
                }))}
                trackColor={{
                  false: Theme.colors.borderSecondary,
                  true: Theme.colors.primary,
                }}
                thumbColor={config.useSSL ? Theme.colors.accent : Theme.colors.white}
              />
            </View>
          </View>

          {/* Authentication */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Authentication (Optional)</Text>
            
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Username</Text>
              <TextInput
                style={styles.input}
                value={config.username}
                onChangeText={(text) => setConfig(prev => ({ ...prev, username: text }))}
                placeholder="Leave empty if not required"
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Password</Text>
              <TextInput
                style={styles.input}
                value={config.password}
                onChangeText={(text) => setConfig(prev => ({ ...prev, password: text }))}
                placeholder="Leave empty if not required"
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>
          </View>

          {/* Advanced Settings */}
          <View style={styles.section}>
            <TouchableOpacity 
              onPress={() => setShowAdvanced(!showAdvanced)}
              style={styles.advancedToggle}
            >
              <Text style={styles.sectionTitle}>Advanced Settings</Text>
              <Text style={styles.toggleIcon}>{showAdvanced ? '▼' : '▶'}</Text>
            </TouchableOpacity>

            {showAdvanced && (
              <View style={styles.advancedContent}>
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Client ID</Text>
                  <View style={styles.clientIdRow}>
                    <TextInput
                      style={[styles.input, styles.clientIdInput]}
                      value={config.clientId}
                      onChangeText={(text) => setConfig(prev => ({ ...prev, clientId: text }))}
                      placeholder="Unique client identifier"
                      autoCapitalize="none"
                      autoCorrect={false}
                    />
                    <TouchableOpacity onPress={generateClientId} style={styles.generateButton}>
                      <Text style={styles.generateButtonText}>Generate</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            )}
          </View>

          {/* Quick Presets */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Quick Presets</Text>
            <View style={styles.presetButtons}>
              <TouchableOpacity
                style={styles.presetButton}
                onPress={() => setConfig(prev => ({
                  ...prev,
                  host: 'broker.hivemq.com',
                  port: 1883,
                  useSSL: false,
                  username: '',
                  password: '',
                }))}
              >
                <Text style={styles.presetButtonText}>HiveMQ Public</Text>
              </TouchableOpacity>
              
              <TouchableOpacity
                style={styles.presetButton}
                onPress={() => setConfig(prev => ({
                  ...prev,
                  host: 'test.mosquitto.org',
                  port: 1883,
                  useSSL: false,
                  username: '',
                  password: '',
                }))}
              >
                <Text style={styles.presetButtonText}>Eclipse Test</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Test Connection */}
          <TouchableOpacity
            style={styles.testButton}
            onPress={handleTestConnection}
            disabled={isConnecting || !config.host.trim()}
          >
            <Text style={styles.testButtonText}>Test Connection</Text>
          </TouchableOpacity>

          {/* Help Text */}
          <View style={styles.helpSection}>
            <Text style={styles.helpTitle}>💡 Connection Tips</Text>
            <Text style={styles.helpText}>• Use HiveMQ Public or Eclipse Test for testing</Text>
            <Text style={styles.helpText}>• SSL/TLS is recommended for production</Text>
            <Text style={styles.helpText}>• Ensure your broker allows client connections</Text>
            <Text style={styles.helpText}>• Client ID must be unique across all connections</Text>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Theme.colors.background,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Theme.spacing.md,
    paddingTop: Theme.spacing.lg,
    paddingBottom: Theme.spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Theme.colors.border,
    backgroundColor: Theme.colors.white,
  },
  closeButton: {
    padding: Theme.spacing.sm,
  },
  closeButtonText: {
    fontSize: Theme.fonts.size.md,
    color: Theme.colors.primary,
    fontFamily: Theme.fonts.family.regular,
  },
  title: {
    fontSize: Theme.fonts.size.lg,
    fontWeight: Theme.fonts.weight.bold,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.black,
  },
  saveButton: {
    padding: Theme.spacing.sm,
    backgroundColor: Theme.colors.primary,
    borderRadius: Theme.borderRadius.md,
  },
  saveButtonText: {
    fontSize: Theme.fonts.size.md,
    fontWeight: Theme.fonts.weight.medium,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.white,
  },
  content: {
    flex: 1,
  },
  contentContainer: {
    padding: Theme.spacing.md,
  },
  statusSection: {
    backgroundColor: Theme.colors.white,
    padding: Theme.spacing.md,
    borderRadius: Theme.borderRadius.lg,
    marginBottom: Theme.spacing.lg,
    ...Theme.shadows.md,
  },
  statusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: Theme.spacing.sm,
  },
  statusIndicator: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginRight: Theme.spacing.sm,
  },
  statusText: {
    fontSize: Theme.fonts.size.md,
    fontWeight: Theme.fonts.weight.medium,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.black,
    flex: 1,
  },
  disconnectButton: {
    padding: Theme.spacing.sm,
    backgroundColor: Theme.colors.error,
    borderRadius: Theme.borderRadius.md,
  },
  disconnectButtonText: {
    fontSize: Theme.fonts.size.sm,
    fontWeight: Theme.fonts.weight.medium,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.white,
  },
  section: {
    backgroundColor: Theme.colors.white,
    padding: Theme.spacing.md,
    borderRadius: Theme.borderRadius.lg,
    marginBottom: Theme.spacing.lg,
    ...Theme.shadows.md,
  },
  sectionTitle: {
    fontSize: Theme.fonts.size.lg,
    fontWeight: Theme.fonts.weight.semibold,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.black,
    marginBottom: Theme.spacing.md,
  },
  inputGroup: {
    marginBottom: Theme.spacing.md,
  },
  label: {
    fontSize: Theme.fonts.size.md,
    fontWeight: Theme.fonts.weight.medium,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.black,
    marginBottom: Theme.spacing.xs,
  },
  input: {
    borderWidth: 1,
    borderColor: Theme.colors.border,
    borderRadius: Theme.borderRadius.md,
    padding: Theme.spacing.sm,
    fontSize: Theme.fonts.size.md,
    fontFamily: Theme.fonts.family.regular,
    backgroundColor: Theme.colors.white,
  },
  switchGroup: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Theme.spacing.md,
  },
  advancedToggle: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Theme.spacing.md,
  },
  toggleIcon: {
    fontSize: Theme.fonts.size.md,
    color: Theme.colors.textSecondary,
  },
  advancedContent: {
    marginTop: Theme.spacing.sm,
  },
  clientIdRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  clientIdInput: {
    flex: 1,
    marginRight: Theme.spacing.sm,
  },
  generateButton: {
    padding: Theme.spacing.sm,
    backgroundColor: Theme.colors.accent,
    borderRadius: Theme.borderRadius.md,
  },
  generateButtonText: {
    fontSize: Theme.fonts.size.sm,
    fontWeight: Theme.fonts.weight.medium,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.primary,
  },
  presetButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: Theme.spacing.sm,
  },
  presetButton: {
    flex: 0.48,
    padding: Theme.spacing.sm,
    backgroundColor: Theme.colors.surfaceSecondary,
    borderRadius: Theme.borderRadius.md,
    alignItems: 'center',
  },
  presetButtonText: {
    fontSize: Theme.fonts.size.sm,
    fontWeight: Theme.fonts.weight.medium,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.black,
  },
  testButton: {
    backgroundColor: Theme.colors.info,
    padding: Theme.spacing.md,
    borderRadius: Theme.borderRadius.lg,
    alignItems: 'center',
    marginBottom: Theme.spacing.lg,
    ...Theme.shadows.md,
  },
  testButtonText: {
    fontSize: Theme.fonts.size.md,
    fontWeight: Theme.fonts.weight.semibold,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.white,
  },
  helpSection: {
    backgroundColor: Theme.colors.accent,
    padding: Theme.spacing.md,
    borderRadius: Theme.borderRadius.lg,
    ...Theme.shadows.md,
  },
  helpTitle: {
    fontSize: Theme.fonts.size.md,
    fontWeight: Theme.fonts.weight.semibold,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.primary,
    marginBottom: Theme.spacing.sm,
  },
  helpText: {
    fontSize: Theme.fonts.size.sm,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.black,
    marginBottom: Theme.spacing.xs,
  },
});