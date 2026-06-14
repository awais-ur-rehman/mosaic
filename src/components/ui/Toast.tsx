import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, textStyles } from '@/theme';

type ToastVariant = 'default' | 'success' | 'error' | 'info';

interface ToastProps {
  message: string | null;
  variant?: ToastVariant;
}

const config: Record<ToastVariant, { bg: string; icon: keyof typeof Ionicons.glyphMap | null; iconColor: string }> = {
  default: { bg: 'rgba(24,23,28,0.94)', icon: null, iconColor: '#fff' },
  success: { bg: '#1A3D2B', icon: 'checkmark-circle', iconColor: colors.positive },
  error:   { bg: '#3D1A1A', icon: 'alert-circle', iconColor: colors.critical },
  info:    { bg: 'rgba(24,23,28,0.94)', icon: 'information-circle', iconColor: 'rgba(255,255,255,0.7)' },
};

export function Toast({ message, variant = 'default' }: ToastProps) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(10)).current;
  const shown = useRef(false);

  useEffect(() => {
    if (message) {
      shown.current = true;
      Animated.parallel([
        Animated.spring(opacity, { toValue: 1, useNativeDriver: true, tension: 120, friction: 10 }),
        Animated.spring(translateY, { toValue: 0, useNativeDriver: true, tension: 120, friction: 10 }),
      ]).start();
    } else if (shown.current) {
      Animated.parallel([
        Animated.timing(opacity, { toValue: 0, duration: 180, useNativeDriver: true }),
        Animated.timing(translateY, { toValue: 8, duration: 180, useNativeDriver: true }),
      ]).start();
    }
  }, [message]);

  if (!message && !shown.current) return null;

  const { bg, icon, iconColor } = config[variant];

  return (
    <Animated.View
      style={[styles.container, { backgroundColor: bg, opacity, transform: [{ translateY }] }]}
      pointerEvents="none"
    >
      {icon && <Ionicons name={icon} size={17} color={iconColor} style={styles.icon} />}
      <Text style={styles.text} numberOfLines={2}>{message}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    bottom: 40,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    paddingHorizontal: 20,
    borderRadius: 999,
    zIndex: 999,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.3,
    shadowRadius: 34,
    elevation: 12,
    maxWidth: 320,
  },
  icon: { marginRight: 8 },
  text: {
    ...textStyles.body,
    fontWeight: '600',
    color: '#fff',
    flexShrink: 1,
  },
});
