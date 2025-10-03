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
      // Downgraded from console.error to avoid red errors in console
      console.log('Status check failed, continuing with Firebase sync');
      setConnectionStatus('disconnected'); // Use 'disconnected' instead of 'error' for better UX
    }
  };

  useEffect(() => {
    // Check status immediately on mount
    checkStatus();
    
    // Poll less frequently (every 10 seconds) to reduce API calls and log noise
    // This is fine since we're primarily using Firebase for state synchronization
    const interval = setInterval(checkStatus, 10000);
    return () => clearInterval(interval);
  }, []);

  const handleConnect = async () => {
    try {
      setConnectionStatus('connecting');
      const result = await connect();
      console.log('Connect attempt result:', result.message);
      await checkStatus(); // Re-check status after connect attempt
    } catch (error) {
      console.log('Connect attempt failed, continuing with Firebase sync');
      setConnectionStatus('disconnected');
    }
  };

  const handleDisconnect = async () => {
    try {
      const result = await disconnect();
      console.log('Disconnect attempt result:', result.message);
      await checkStatus(); // Re-check status after disconnect attempt
    } catch (error) {
      console.log('Disconnect attempt failed, continuing with Firebase sync');
      setConnectionStatus('disconnected');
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
            <Text style={styles.subtitle}>Control Panel</Text>
          </View>
          <TouchableOpacity style={styles.settingsButton}>
            <Text style={styles.settingsIcon}>⚙️</Text>
          </TouchableOpacity>
        </View>

        {/* Connection Status */}
        <View style={styles.statusCard}>
          <View style={styles.statusHeader}>
            <View>
              <Text style={styles.statusTitle}>System Status</Text>
              <Text style={styles.statusSubtitle}>Real-time connection monitoring</Text>
            </View>
            <View style={[styles.statusIndicator, { backgroundColor: getConnectionStatusColor() }]} />
          </View>
          
          <View style={styles.connectionStatus}>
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
          <Text style={styles.sectionTitle}>Device Controls</Text>
          
          <View style={styles.actionGrid}>
            <Link href="/lamps" asChild>
              <TouchableOpacity style={styles.actionCard}>
                <View style={[styles.actionIcon, { backgroundColor: Theme.colors.warning }]}>
                  <Text style={styles.actionEmoji}>�</Text>
                </View>
                <Text style={styles.actionTitle}>Oil Lamps</Text>
                <Text style={styles.actionDescription}>Control traditional lighting</Text>
              </TouchableOpacity>
            </Link>

            <Link href="/backstage" asChild>
              <TouchableOpacity style={styles.actionCard}>
                <View style={[styles.actionIcon, { backgroundColor: Theme.colors.info }]}>
                  <Text style={styles.actionEmoji}>🌈</Text>
                </View>
                <Text style={styles.actionTitle}>Backstage LEDs</Text>
                <Text style={styles.actionDescription}>Stage lighting effects</Text>
              </TouchableOpacity>
            </Link>

            <Link href="/motor" asChild>
              <TouchableOpacity style={styles.actionCard}>
                <View style={[styles.actionIcon, { backgroundColor: Theme.colors.secondary }]}>
                  <Text style={styles.actionEmoji}>⚙️</Text>
                </View>
                <Text style={styles.actionTitle}>Launch Motor</Text>
                <Text style={styles.actionDescription}>Book launch mechanism</Text>
              </TouchableOpacity>
            </Link>

            <Link href="/photobooth" asChild>
              <TouchableOpacity style={styles.actionCard}>
                <View style={[styles.actionIcon, { backgroundColor: Theme.colors.accent }]}>
                  <Text style={styles.actionEmoji}>�</Text>
                </View>
                <Text style={styles.actionTitle}>Photo Booth</Text>
                <Text style={styles.actionDescription}>Perfect lighting setup</Text>
              </TouchableOpacity>
            </Link>
          </View>
        </View>

        {/* Emergency Stop */}
        <TouchableOpacity 
          style={styles.emergencyButton}
          onPress={handleEmergencyStop}
        >
          <Text style={styles.emergencyText}>EMERGENCY STOP</Text>
          <Text style={styles.emergencySubtext}>Stops all devices immediately</Text>
        </TouchableOpacity>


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
    paddingBottom: Platform.OS === 'android' ? Theme.spacing['4xl'] : Theme.spacing['2xl'],
  },
  header: {
    alignItems: 'center',
    marginBottom: Theme.spacing.xl,
    paddingTop: Theme.spacing.md,
  },
  title: {
    fontSize: Theme.fonts.size.display,
    fontWeight: Theme.fonts.weight.bold,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.primary,
    textAlign: 'center',
    marginBottom: Theme.spacing.xs,
  },
  subtitle: {
    fontSize: Theme.fonts.size.xl,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.textSecondary,
    textAlign: 'center',
  },
  statusCard: {
    ...Theme.card.elevated,
    marginBottom: Theme.spacing.xl,
  },
  statusHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: Theme.spacing.md,
  },
  statusTitle: {
    fontSize: Theme.fonts.size.lg,
    fontWeight: Theme.fonts.weight.semibold,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.text,
    marginBottom: Theme.spacing.xs,
  },
  statusSubtitle: {
    fontSize: Theme.fonts.size.sm,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.textSecondary,
  },
  settingsButton: {
    padding: Theme.spacing.sm,
    borderRadius: Theme.borderRadius.md,
    backgroundColor: Theme.colors.surfaceSecondary,
  },
  settingsIcon: {
    fontSize: 20,
  },
  connectionStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Theme.spacing.md,
  },
  statusIndicator: {
    width: 12,
    height: 12,
    borderRadius: Theme.borderRadius.full,
    marginRight: Theme.spacing.sm,
  },
  connectionText: {
    fontSize: Theme.fonts.size.md,
    fontWeight: Theme.fonts.weight.medium,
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
    marginBottom: Theme.spacing.xl,
  },
  sectionTitle: {
    fontSize: Theme.fonts.size['2xl'],
    fontWeight: Theme.fonts.weight.semibold,
    fontFamily: Theme.fonts.family.semibold,
    color: Theme.colors.text,
    marginBottom: Theme.spacing.lg,
  },
  actionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: Theme.spacing.md,
  },
  actionCard: {
    width: '47%',
    backgroundColor: Theme.colors.surface,
    borderRadius: Theme.borderRadius.lg,
    padding: Theme.spacing.lg,
    alignItems: 'center',
    ...Theme.shadows.md,
  },
  actionIcon: {
    width: 56,
    height: 56,
    borderRadius: Theme.borderRadius.lg,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: Theme.spacing.md,
  },
  actionEmoji: {
    fontSize: 24,
  },
  actionTitle: {
    fontSize: Theme.fonts.size.md,
    fontWeight: Theme.fonts.weight.semibold,
    fontFamily: Theme.fonts.family.semibold,
    color: Theme.colors.text,
    textAlign: 'center',
    marginBottom: Theme.spacing.xs,
  },
  actionDescription: {
    fontSize: Theme.fonts.size.sm,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.textSecondary,
    textAlign: 'center',
  },
  testButton: {
    backgroundColor: Theme.colors.info,
    borderRadius: Theme.borderRadius.lg,
    padding: Theme.spacing.lg,
    alignItems: 'center',
    ...Theme.shadows.md,
    marginBottom: Theme.spacing.lg,
  },
  testText: {
    fontSize: Theme.fonts.size.md,
    fontWeight: Theme.fonts.weight.semibold,
    fontFamily: Theme.fonts.family.semibold,
    color: Theme.colors.textInverse,
    marginBottom: Theme.spacing.xs,
  },
  testSubtext: {
    fontSize: Theme.fonts.size.sm,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.textInverse,
    opacity: 0.9,
  },
  emergencyButton: {
    backgroundColor: Theme.colors.error,
    borderRadius: Theme.borderRadius.lg,
    padding: Theme.spacing.lg,
    alignItems: 'center',
    ...Theme.shadows.lg,
  },
  emergencyIcon: {
    fontSize: 32,
    marginBottom: Theme.spacing.sm,
  },
  emergencyText: {
    fontSize: Theme.fonts.size.lg,
    fontWeight: Theme.fonts.weight.bold,
    fontFamily: Theme.fonts.family.bold,
    color: Theme.colors.textInverse,
    letterSpacing: Theme.fonts.letterSpacing.wide,
    marginBottom: Theme.spacing.xs,
  },
  emergencySubtext: {
    fontSize: Theme.fonts.size.sm,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.textInverse,
    opacity: 0.9,
  },
});