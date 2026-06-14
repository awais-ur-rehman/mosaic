import React from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import { colors, textStyles } from '@/theme';

type Status = 'collecting' | 'revealed' | 'full' | 'ended';

interface StatusPillProps {
  status: Status;
  style?: ViewStyle;
}

const config: Record<Status, { label: string; bg: string; color: string; dot: string }> = {
  collecting: { label: 'Collecting', bg: colors.irisTint, color: colors.iris, dot: colors.iris },
  revealed: { label: 'Revealed', bg: colors.positiveTint, color: colors.positive, dot: colors.positive },
  full: { label: 'Full', bg: colors.champagneTint, color: colors.champagneDark, dot: colors.champagne },
  ended: { label: 'Ended', bg: '#F0F0F2', color: colors.muted, dot: colors.muted },
};

export function StatusPill({ status, style }: StatusPillProps) {
  const { label, bg, color, dot } = config[status];

  return (
    <View style={[styles.pill, { backgroundColor: bg }, style]}>
      <View style={[styles.dot, { backgroundColor: dot }]} />
      <Text style={[styles.label, { color }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 3,
    paddingHorizontal: 10,
    borderRadius: 999,
    alignSelf: 'flex-start',
  } as ViewStyle,
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  label: {
    ...textStyles.caption,
    fontWeight: '600',
  },
});
