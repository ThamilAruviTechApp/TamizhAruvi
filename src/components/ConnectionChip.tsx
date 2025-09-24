import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Theme } from '../utils/theme';
import { ConnectionStatus } from '../services/mqttService';

interface ConnectionChipProps {
  status: ConnectionStatus;
  style?: any;
}

export const ConnectionChip: React.FC<ConnectionChipProps> = ({ status, style }) => {
  const getStatusConfig = () => {
    switch (status) {
      case 'connected':
        return {
          backgroundColor: Theme.colors.connected,
          text: 'Connected',
          textColor: Theme.colors.white,
        };
      case 'connecting':
        return {
          backgroundColor: Theme.colors.connecting,
          text: 'Connecting...',
          textColor: Theme.colors.white,
        };
      case 'disconnected':
        return {
          backgroundColor: Theme.colors.textSecondary,
          text: 'Disconnected',
          textColor: Theme.colors.white,
        };
      case 'error':
        return {
          backgroundColor: Theme.colors.disconnected,
          text: 'Error',
          textColor: Theme.colors.white,
        };
      default:
        return {
          backgroundColor: Theme.colors.textSecondary,
          text: 'Unknown',
          textColor: Theme.colors.white,
        };
    }
  };

  const config = getStatusConfig();

  return (
    <View style={[styles.container, { backgroundColor: config.backgroundColor }, style]}>
      <View style={styles.indicator} />
      <Text style={[styles.text, { color: config.textColor }]}>{config.text}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Theme.spacing.sm,
    paddingVertical: Theme.spacing.xs,
    borderRadius: Theme.borderRadius.lg,
    ...Theme.shadows.sm,
  },
  indicator: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Theme.colors.white,
    marginRight: Theme.spacing.xs,
  },
  text: {
    fontSize: Theme.fonts.size.sm,
    fontWeight: Theme.fonts.weight.medium,
    fontFamily: Theme.fonts.family.regular,
  },
});