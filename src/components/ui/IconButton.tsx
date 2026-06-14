import React from 'react';
import { Pressable, StyleSheet, ViewStyle } from 'react-native';
import { colors } from '@/theme';

interface IconButtonProps {
  onPress?: () => void;
  children: React.ReactNode;
  variant?: 'light' | 'dark';
  size?: number;
  style?: ViewStyle;
}

export function IconButton({
  onPress,
  children,
  variant = 'light',
  size = 44,
  style,
}: IconButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        variant === 'dark' ? styles.dark : styles.light,
        { width: size, height: size, borderRadius: size / 2 },
        pressed && styles.pressed,
        style,
      ]}
      accessibilityRole="button"
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#141318',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 14,
    elevation: 2,
  } as ViewStyle,
  light: {
    backgroundColor: colors.surface,
    borderWidth: 0,
  } as ViewStyle,
  dark: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  } as ViewStyle,
  pressed: {
    opacity: 0.8,
    transform: [{ scale: 0.95 }],
  } as ViewStyle,
});
