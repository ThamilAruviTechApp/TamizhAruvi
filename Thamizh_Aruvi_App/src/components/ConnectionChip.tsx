import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Theme } from '../utils/theme';

type ConnectionStatus = 'connected' | 'disconnected' | 'connecting' | 'error';

interface ConnectionChipProps {
  status: ConnectionStatus;
  label?: string;
  dotOnly?: boolean;
  style?: any;
}

export const ConnectionChip: React.FC<ConnectionChipProps> = ({
  status,
  label,
  dotOnly = false,
  style,
}) => {
  const getStatusConfig = () => {
    switch (status) {
      case 'connected':
        return {
          color: Theme.colors.connected,
          text: 'Connected',
        };
      case 'connecting':
        return {
          color: Theme.colors.connecting,
          text: 'Connecting...',
        };
      case 'disconnected':
        return {
          color: Theme.colors.textSecondary,
          text: 'Disconnected',
        };
      case 'error':
        return {
          color: Theme.colors.error,
          text: 'Error',
        };
      default:
        return {
          color: Theme.colors.textSecondary,
          text: 'Unknown',
        };
    }
  };

  const config = getStatusConfig();
  const displayText = label ? `${label}: ${config.text}` : config.text;

  if (dotOnly) {
    return (
      <View
        style={[
          styles.dotOuter,
          { backgroundColor: config.color + '22', borderColor: config.color + '55' },
          style,
        ]}
        accessibilityLabel={displayText}
      >
        <View style={[styles.dotInner, { backgroundColor: config.color }]} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: config.color }, style]}>
      <View style={[styles.indicator, { backgroundColor: Theme.colors.white }]} />
      <Text style={[styles.text, { color: Theme.colors.white }]}>{displayText}</Text>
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
  dotOuter: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dotInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
});