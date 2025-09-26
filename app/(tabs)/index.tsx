import { connect, disconnect, getStatus, publish } from '@/src/services/api';
import { Theme } from '@/src/utils/theme';
import { MqttTopics } from '@/src/utils/topics';
import { Link } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

type MqttStatus = 'connected' | 'disconnected' | 'connecting' | 'error';

export default function HomeScreen() {
  const [connectionStatus, setConnectionStatus] = useState<MqttStatus>('disconnected');

  const checkStatus = async () => {
    try {
      const response = await getStatus();
      setConnectionStatus(response.status);
    } catch (error) {
      console.error('Failed to get status:', error);
      setConnectionStatus('error');
    }
  };

  useEffect(() => {
    // Check status immediately on mount
    checkStatus();
    // And then poll every 3 seconds
    const interval = setInterval(checkStatus, 3000);
    return () => clearInterval(interval);
  }, []);

  const handleConnect = async () => {
    try {
      setConnectionStatus('connecting');
      await connect();
      await checkStatus(); // Re-check status after connect attempt
    } catch (error) {
      console.error('Failed to connect:', error);
      setConnectionStatus('error');
    }
  };

  const handleDisconnect = async () => {
    try {
      await disconnect();
      await checkStatus(); // Re-check status after disconnect attempt
    } catch (error) {
      console.error('Failed to disconnect:', error);
      setConnectionStatus('error');
    }
  };
  
  const handleEmergencyStop = useCallback(() => {
    console.log('🛑 Emergency Stop Triggered');
    publish(MqttTopics.SYSTEM.EMERGENCY_STOP, 'TRIGGERED');
  }, []);

  const getConnectionStatusColor = () => {
    switch (connectionStatus) {
      case 'connected':
        return Theme.colors.success;
      case 'connecting':
        return Theme.colors.warning;
      case 'disconnected':
        return Theme.colors.textSecondary;
      case 'error':
      default:
        return Theme.colors.error;
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={[]}>
      <StatusBar style={Platform.OS === 'ios' ? 'light' : 'auto'} />
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>Tamizh Aruvi</Text>
            <Text style={styles.subtitle}>Fountain Control Panel</Text>
          </View>
          <TouchableOpacity style={styles.settingsButton}>
            <Text style={styles.settingsIcon}>⚙️</Text>
          </TouchableOpacity>
        </View>

        {/* Connection Status */}
        <View style={styles.card}>
          <View style={styles.connectionStatus}>
            <View style={[styles.statusIndicator, { backgroundColor: getConnectionStatusColor() }]} />
            <Text style={[styles.connectionText, { color: getConnectionStatusColor() }]}>
              {connectionStatus.toUpperCase()}
            </Text>
          </View>

          <View style={styles.buttonContainer}>
            <TouchableOpacity 
              style={[styles.connectButton, { backgroundColor: Theme.colors.success }]}
              onPress={handleConnect}
              disabled={connectionStatus === 'connected' || connectionStatus === 'connecting'}
            >
              <Text style={styles.connectButtonText}>Connect</Text>
            </TouchableOpacity>
            <TouchableOpacity 
              style={[styles.connectButton, { backgroundColor: Theme.colors.error }]}
              onPress={handleDisconnect}
              disabled={connectionStatus === 'disconnected'}
            >
              <Text style={styles.connectButtonText}>Disconnect</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Quick Actions */}
        <View style={styles.quickActions}>
          <Text style={styles.sectionTitle}>Quick Actions</Text>
          <View style={styles.card}>
            <TouchableOpacity style={styles.quickActionItem} onPress={handleEmergencyStop}>
              <Text style={styles.quickActionIcon}>🛑</Text>
              <Text style={styles.quickActionText}>Emergency Stop</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Navigation Links */}
        <View style={styles.navLinks}>
          <Text style={styles.sectionTitle}>Controls</Text>
          <View style={styles.card}>
            <Link href="/photobooth" style={styles.navLink}>
              <Text style={styles.navLinkText}>📸 Photobooth</Text>
            </Link>
            <View style={styles.separator} />
            <Link href="/lamps" style={styles.navLink}>
              <Text style={styles.navLinkText}>💡 Lamps</Text>
            </Link>
            <View style={styles.separator} />
            <Link href="/motor" style={styles.navLink}>
              <Text style={styles.navLinkText}>🔩 Motor</Text>
            </Link>
            <View style={styles.separator} />
            <Link href="/backstage" style={styles.navLink}>
              <Text style={styles.navLinkText}>🎭 Backstage</Text>
            </Link>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Theme.colors.background,
  },
  scrollContent: {
    padding: Theme.spacing.md,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Theme.spacing.lg,
  },
  title: {
    fontSize: Theme.fonts.size.xl,
    fontWeight: Theme.fonts.weight.bold,
    color: Theme.colors.text,
    fontFamily: Theme.fonts.family.bold,
  },
  subtitle: {
    fontSize: Theme.fonts.size.sm,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.textSecondary,
  },
  settingsButton: {
    padding: Theme.spacing.sm,
  },
  settingsIcon: {
    fontSize: Theme.fonts.size.xl,
  },
  connectionStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: Theme.spacing.md,
  },
  statusIndicator: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginRight: Theme.spacing.sm,
  },
  connectionText: {
    fontSize: Theme.fonts.size.lg,
    fontWeight: Theme.fonts.weight.bold,
    fontFamily: Theme.fonts.family.regular,
  },
  buttonContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginTop: Theme.spacing.md,
  },
  connectButton: {
    paddingVertical: Theme.spacing.sm,
    paddingHorizontal: Theme.spacing.lg,
    borderRadius: Theme.borderRadius.full,
    ...Theme.shadows.md,
  },
  connectButtonText: {
    color: Theme.colors.white,
    fontSize: Theme.fonts.size.md,
    fontWeight: Theme.fonts.weight.semibold,
    fontFamily: Theme.fonts.family.regular,
  },
  quickActions: {
    marginTop: Theme.spacing.lg,
  },
  sectionTitle: {
    fontSize: Theme.fonts.size.lg,
    fontWeight: Theme.fonts.weight.semibold,
    color: Theme.colors.text,
    marginBottom: Theme.spacing.sm,
    fontFamily: Theme.fonts.family.semibold,
  },
  card: {
    backgroundColor: Theme.colors.surface,
    borderRadius: Theme.borderRadius.lg,
    padding: Theme.spacing.md,
    ...Theme.shadows.lg,
  },
  quickActionItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  quickActionIcon: {
    fontSize: Theme.fonts.size.lg,
    marginRight: Theme.spacing.md,
  },
  quickActionText: {
    fontSize: Theme.fonts.size.md,
    color: Theme.colors.text,
    fontFamily: Theme.fonts.family.regular,
  },
  navLinks: {
    marginTop: Theme.spacing.lg,
  },
  navLink: {
    paddingVertical: Theme.spacing.md,
  },
  navLinkText: {
    fontSize: Theme.fonts.size.md,
    color: Theme.colors.primary,
    fontFamily: Theme.fonts.family.semibold,
  },
  separator: {
    height: 1,
    backgroundColor: Theme.colors.border,
  },
});