import { MqttSettingsModal } from '@/src/components/MqttSettingsModal';
import { useMqtt } from '@/src/hooks/useMqtt';
import { Theme } from '@/src/utils/theme';
import { Link } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function HomeScreen() {
  const { connectionStatus, emergencyStop } = useMqtt();
  const [showMqttSettings, setShowMqttSettings] = useState(false);

  const handleEmergencyStop = async () => {
    try {
      await emergencyStop();
    } catch (error) {
      console.error('Emergency stop failed:', error);
    }
  };

  const getConnectionStatusColor = () => {
    switch (connectionStatus) {
      case 'connected': return Theme.colors.success;
      case 'connecting': return Theme.colors.warning;
      case 'error': return Theme.colors.error;
      default: return Theme.colors.textSecondary;
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={[]}>
      <StatusBar style="auto" />
      <ScrollView style={styles.scrollView} contentContainerStyle={styles.content}>
        {/* Header Section */}
        <View style={styles.header}>
          <Text style={styles.title}>TamizhAruvi</Text>
          <Text style={styles.subtitle}>Control Center</Text>
        </View>
        
        {/* Status Card */}
        <View style={styles.statusCard}>
          <View style={styles.statusHeader}>
            <View>
              <Text style={styles.statusTitle}>System Status</Text>
              <Text style={styles.statusSubtitle}>Real-time connection monitoring</Text>
            </View>
            <TouchableOpacity
              style={styles.settingsButton}
              onPress={() => setShowMqttSettings(true)}
            >
              <Text style={styles.settingsIcon}>⚙️</Text>
            </TouchableOpacity>
          </View>
          
          <View style={styles.connectionStatus}>
            <View style={[styles.statusIndicator, { backgroundColor: getConnectionStatusColor() }]} />
            <Text style={[styles.connectionText, { color: getConnectionStatusColor() }]}>
              {connectionStatus.toUpperCase()}
            </Text>
          </View>

          {connectionStatus === 'disconnected' && (
            <TouchableOpacity
              style={styles.connectButton}
              onPress={() => setShowMqttSettings(true)}
            >
              <Text style={styles.connectButtonText}>Configure Connection</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Quick Actions */}
        <View style={styles.quickActions}>
          <Text style={styles.sectionTitle}>Device Controls</Text>
          
          <View style={styles.actionGrid}>
            <Link href="/lamps" asChild>
              <TouchableOpacity style={styles.actionCard}>
                <View style={[styles.actionIcon, { backgroundColor: Theme.colors.warning }]}>
                  <Text style={styles.actionEmoji}>💡</Text>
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
                  <Text style={styles.actionEmoji}>📸</Text>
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

        <MqttSettingsModal
          visible={showMqttSettings}
          onClose={() => setShowMqttSettings(false)}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Theme.colors.background,
  },
  scrollView: {
    flex: 1,
  },
  content: {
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
  connectButton: {
    ...Theme.button.primary,
    alignItems: 'center',
  },
  connectButtonText: {
    fontSize: Theme.fonts.size.md,
    fontWeight: Theme.fonts.weight.medium,
    fontFamily: Theme.fonts.family.regular,
    color: Theme.colors.textInverse,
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
