import React from 'react';
import { Pressable, View, Text, StyleSheet, ViewStyle } from 'react-native';
import { StackedCover } from './StackedCover';
import { StatusPill } from './ui/StatusPill';
import { colors, textStyles, shadow, radii, spacing } from '@/theme';
import { Event } from '@/types/database';

interface EventCardProps {
  event: Event;
  coverUrls: [string, string, string];
  onPress: () => void;
}

export function EventCard({ event, coverUrls, onPress }: EventCardProps) {
  const isRevealed = new Date() >= new Date(event.upload_close_at);
  const status = isRevealed ? 'revealed' : 'collecting';

  const eventDate = event.event_date
    ? new Date(event.event_date).toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' })
    : null;

  return (
    <Pressable
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${event.name} event`}
    >
      <StackedCover urls={coverUrls} size={84} />
      <View style={styles.info}>
        <Text style={styles.name} numberOfLines={1}>{event.name}</Text>
        <Text style={styles.meta}>
          {eventDate ? `${eventDate} · ` : ''}{event.guest_count} joined · {event.photo_count} photos
        </Text>
        <StatusPill status={status} style={styles.pill} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 15,
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    padding: 13,
    marginBottom: 13,
    ...shadow.soft,
  } as ViewStyle,
  pressed: {
    opacity: 0.92,
    transform: [{ scale: 0.98 }],
  } as ViewStyle,
  info: {
    flex: 1,
    minWidth: 0,
  },
  name: {
    ...textStyles.displayL,
    fontSize: 19,
    lineHeight: 24,
    color: colors.ink,
  },
  meta: {
    ...textStyles.caption,
    color: colors.muted,
    marginTop: 3,
  },
  pill: {
    marginTop: 9,
  },
});
