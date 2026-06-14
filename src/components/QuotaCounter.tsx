import React from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, textStyles, shadow } from '@/theme';

interface QuotaCounterProps {
  used: number;
  total?: number;
}

export function QuotaCounter({ used, total = 20 }: QuotaCounterProps) {
  const left = total - used;
  const isNearCap = left <= 3;
  const isAtCap = left <= 0;

  const bg = isAtCap ? colors.criticalTint : isNearCap ? colors.champagneTint : colors.surface;
  const textColor = isAtCap ? colors.critical : isNearCap ? colors.champagneDark : colors.ink;

  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      <Ionicons name="camera-outline" size={15} color={textColor} />
      <Text style={[styles.label, { color: textColor }]}>
        {left} of {total} left
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 7,
    paddingHorizontal: 16,
    borderRadius: 999,
    ...shadow.soft,
  } as ViewStyle,
  label: {
    ...textStyles.body,
    fontWeight: '600',
  },
});
