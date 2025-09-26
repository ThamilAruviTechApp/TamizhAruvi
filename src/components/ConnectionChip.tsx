import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Theme } from '../utils/theme';

type ConnectionStatus = 'connected' | 'disconnected' | 'connecting' | 'error';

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
          indicatorColor: Theme.colors.white,
          text: 'Connected',
          textColor: Theme.colors.white,
        };
      case 'connecting':
        return {
          backgroundColor: Theme.colors.connecting,
          indicatorColor: Theme.colors.white,
          text: 'Connecting...',
          textColor: Theme.colors.white,
        };
      case 'disconnected':
        return {
          backgroundColor: Theme.colors.textSecondary,
          indicatorColor: Theme.colors.white,
          text: 'Disconnected',
          textColor: Theme.colors.white,
        };
      case 'error':
        return {
          backgroundColor: Theme.colors.error,
          indicatorColor: Theme.colors.white,
          text: 'Error',
          textColor: Theme.colors.white,
        };
      default:
        return {
          backgroundColor: Theme.colors.textSecondary,
          indicatorColor: Theme.colors.white,
          text: 'Unknown',
          textColor: Theme.colors.white,
        };
    }
  };

  const config = getStatusConfig();

  return (
    <View style={[styles.container, { backgroundColor: config.backgroundColor }, style]}>
      <View style={[styles.indicator, { backgroundColor: config.indicatorColor }]} />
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
    borderRadius: Theme.borderRadius.full,
    ...Theme.shadows.sm,
  },
  indicator: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: Theme.spacing.sm,
  },
  text: {
    fontSize: Theme.fonts.size.sm,
    fontWeight: Theme.fonts.weight.medium,
    fontFamily: Theme.fonts.family.regular,
  },
});