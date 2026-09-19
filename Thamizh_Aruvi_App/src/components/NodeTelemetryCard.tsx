import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

export interface TelemetryRowItem {
  label: string;
  value: string;
  color?: string;
  bold?: boolean;
}

interface MultiNodeTelemetryCardProps {
  title?: string;
  nodes: Record<number, boolean>;
  totalNodes?: number;
  nodeLabels?: Record<number, string>;
  topicPrefix?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  extraRows?: TelemetryRowItem[];
}

/**
 * Telemetry card for screens with multiple ESP32 nodes (e.g. King Control with 6 stage panels)
 */
export const MultiNodeTelemetryCard: React.FC<MultiNodeTelemetryCardProps> = ({
  title = 'Stage Panel Telemetry',
  nodes,
  totalNodes = 6,
  nodeLabels,
  topicPrefix = 'tamizhAruvi/kingcontrol/light',
  icon = 'hardware-chip-outline',
  extraRows = [],
}) => {
  const nodeIds = Array.from({ length: totalNodes }, (_, i) => i + 1);
  const onlineCount = nodeIds.filter((id) => !!nodes[id]).length;
  const allOnline = onlineCount === totalNodes;
  const noneOnline = onlineCount === 0;

  return (
    <View style={styles.card}>
      {/* Header Row */}
      <View style={styles.cardHeaderRow}>
        <View style={styles.titleWithIcon}>
          <Ionicons name={icon} size={18} color="#d97706" />
          <Text style={styles.cardTitle}>{title}</Text>
        </View>
        <View
          style={[
            styles.countBadge,
            {
              backgroundColor: allOnline
                ? '#ecfdf5'
                : noneOnline
                ? '#fff1f2'
                : '#fffbeb',
              borderColor: allOnline
                ? '#a7f3d0'
                : noneOnline
                ? '#fecdd3'
                : '#fde68a',
            },
          ]}
        >
          <View
            style={[
              styles.pulseDot,
              {
                backgroundColor: allOnline
                  ? '#10b981'
                  : noneOnline
                  ? '#f43f5e'
                  : '#f59e0b',
              },
            ]}
          />
          <Text
            style={[
              styles.countBadgeText,
              {
                color: allOnline
                  ? '#047857'
                  : noneOnline
                  ? '#be123c'
                  : '#b45309',
              },
            ]}
          >
            {onlineCount} / {totalNodes} Online
          </Text>
        </View>
      </View>

      {/* Extra Info Rows (Mesh status, active panels, etc.) */}
      {extraRows.map((row, idx) => (
        <View key={idx} style={styles.infoRow}>
          <Text style={styles.infoLabel}>{row.label}</Text>
          <Text
            style={[
              styles.infoValue,
              row.color ? { color: row.color } : null,
              row.bold ? { fontWeight: '700' } : null,
            ]}
          >
            {row.value}
          </Text>
        </View>
      ))}

      {/* Subtitle / Section label */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionLabel}>ESP32 HARDWARE LINKS</Text>
        <Text style={styles.sectionHint}>
          {allOnline
            ? 'All modules synced'
            : noneOnline
            ? 'No hardware detected'
            : `${totalNodes - onlineCount} module offline`}
        </Text>
      </View>

      {/* 3x2 Symmetrical Grid of ESP32 Node Status Chips */}
      <View style={styles.nodeGrid}>
        {nodeIds.map((id) => {
          const isOnline = !!nodes[id];
          const label = nodeLabels?.[id] || `P${id}`;

          return (
            <View
              key={id}
              style={[
                styles.nodeChip,
                {
                  backgroundColor: isOnline ? '#f0fdf4' : '#fff1f2',
                  borderColor: isOnline ? '#bbf7d0' : '#fecdd3',
                },
              ]}
            >
              <View style={styles.nodeChipLeft}>
                <View
                  style={[
                    styles.nodeDot,
                    { backgroundColor: isOnline ? '#16a34a' : '#e11d48' },
                  ]}
                />
                <Text
                  style={[
                    styles.nodeChipLabel,
                    { color: isOnline ? '#15803d' : '#9f1239' },
                  ]}
                  numberOfLines={1}
                >
                  {label}
                </Text>
              </View>

              <View
                style={[
                  styles.nodeChipBadge,
                  {
                    backgroundColor: isOnline ? '#dcfce7' : '#fee2e2',
                  },
                ]}
              >
                <Text
                  style={[
                    styles.nodeChipStatus,
                    { color: isOnline ? '#15803d' : '#be123c' },
                  ]}
                >
                  {isOnline ? 'ON' : 'OFF'}
                </Text>
              </View>
            </View>
          );
        })}
      </View>

      {/* Footer Topic Link */}
      <View style={styles.footerRow}>
        <Text style={styles.footerLabel}>MQTT Channel</Text>
        <Text style={styles.footerTopicMono}>
          {topicPrefix}
          {'{1-6}'}/online
        </Text>
      </View>
    </View>
  );
};

interface SingleNodeTelemetryCardProps {
  title?: string;
  deviceName: string;
  isOnline: boolean;
  topic: string;
  icon?: keyof typeof Ionicons.glyphMap;
  subtitle?: string;
  extraRows?: TelemetryRowItem[];
}

/**
 * Unified telemetry card for screens with 1 dedicated ESP32 controller (Oil Lamps, Motor Rig)
 */
export const SingleNodeTelemetryCard: React.FC<SingleNodeTelemetryCardProps> = ({
  title = 'Hardware & Network Telemetry',
  deviceName,
  isOnline,
  topic,
  icon = 'hardware-chip-outline',
  subtitle,
  extraRows = [],
}) => {
  return (
    <View style={styles.card}>
      {/* Header Row */}
      <View style={styles.cardHeaderRow}>
        <View style={styles.titleWithIcon}>
          <Ionicons name={icon} size={18} color="#d97706" />
          <Text style={styles.cardTitle}>{title}</Text>
        </View>
        <View
          style={[
            styles.countBadge,
            {
              backgroundColor: isOnline ? '#ecfdf5' : '#fff1f2',
              borderColor: isOnline ? '#a7f3d0' : '#fecdd3',
            },
          ]}
        >
          <View
            style={[
              styles.pulseDot,
              { backgroundColor: isOnline ? '#10b981' : '#f43f5e' },
            ]}
          />
          <Text
            style={[
              styles.countBadgeText,
              { color: isOnline ? '#047857' : '#be123c' },
            ]}
          >
            {isOnline ? '1 / 1 Connected' : '0 / 1 Offline'}
          </Text>
        </View>
      </View>

      {/* Extra Info Rows (Status, Speed, Mesh, Active Lamps, etc.) */}
      {extraRows.map((row, idx) => (
        <View key={idx} style={styles.infoRow}>
          <Text style={styles.infoLabel}>{row.label}</Text>
          <Text
            style={[
              styles.infoValue,
              row.color ? { color: row.color } : null,
              row.bold ? { fontWeight: '700' } : null,
            ]}
          >
            {row.value}
          </Text>
        </View>
      ))}

      {/* Dedicated ESP32 Device Row */}
      <View style={styles.singleNodeRow}>
        <View style={styles.nodeLeft}>
          <View
            style={[
              styles.deviceIconBox,
              { backgroundColor: isOnline ? '#f0fdf4' : '#fff1f2' },
            ]}
          >
            <Ionicons
              name={isOnline ? 'checkmark-circle' : 'alert-circle'}
              size={20}
              color={isOnline ? '#16a34a' : '#e11d48'}
            />
          </View>
          <View style={styles.deviceTextCol}>
            <Text style={styles.deviceNameText} numberOfLines={1}>
              {deviceName}
            </Text>
            <Text style={styles.deviceTopicText} numberOfLines={1}>
              {topic}
            </Text>
          </View>
        </View>

        <View
          style={[
            styles.statusPill,
            {
              backgroundColor: isOnline ? '#dcfce7' : '#fee2e2',
              borderColor: isOnline ? '#86efac' : '#fca5a5',
            },
          ]}
        >
          <Text
            style={[
              styles.statusPillText,
              { color: isOnline ? '#15803d' : '#991b1b' },
            ]}
          >
            {isOnline ? 'ONLINE' : 'OFFLINE'}
          </Text>
        </View>
      </View>

      {subtitle ? <Text style={styles.singleFooterHint}>{subtitle}</Text> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
    width: '100%',
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  titleWithIcon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
    letterSpacing: -0.2,
  },
  countBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    gap: 6,
  },
  pulseDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  countBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },

  // Info Rows
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  infoLabel: {
    fontSize: 12,
    color: '#64748b',
    fontWeight: '600',
  },
  infoValue: {
    fontSize: 12,
    color: '#0f172a',
    fontWeight: '600',
  },

  // Section Header for Multi-Node
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    marginBottom: 6,
  },
  sectionLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#94a3b8',
    letterSpacing: 0.8,
  },
  sectionHint: {
    fontSize: 10,
    color: '#64748b',
    fontWeight: '500',
  },

  // 3-Column Node Grid
  nodeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 8,
    marginTop: 4,
    marginBottom: 10,
  },
  nodeChip: {
    width: '31.5%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderRadius: 10,
    borderWidth: 1,
    minHeight: 36,
  },
  nodeChipLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flex: 1,
  },
  nodeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  nodeChipLabel: {
    fontSize: 11,
    fontWeight: '700',
  },
  nodeChipBadge: {
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 6,
  },
  nodeChipStatus: {
    fontSize: 9,
    fontWeight: '800',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },

  // Footer Row
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  footerLabel: {
    fontSize: 11,
    color: '#94a3b8',
    fontWeight: '600',
  },
  footerTopicMono: {
    fontSize: 10,
    color: '#64748b',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },

  // Single Node Row
  singleNodeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#f8fafc',
    padding: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginTop: 10,
  },
  nodeLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    marginRight: 8,
  },
  deviceIconBox: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deviceTextCol: {
    flex: 1,
  },
  deviceNameText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1e293b',
  },
  deviceTopicText: {
    fontSize: 10,
    color: '#64748b',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    marginTop: 1,
  },
  statusPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 7,
    borderWidth: 1,
    flexShrink: 0,
  },
  statusPillText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  singleFooterHint: {
    fontSize: 10,
    color: '#94a3b8',
    fontWeight: '500',
    marginTop: 6,
    textAlign: 'center',
  },
});
