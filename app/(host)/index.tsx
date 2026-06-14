import React from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Pressable,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { colors, spacing, shadow, radii, textStyles } from '@/theme';
import { Button } from '@/components/ui/Button';
import { StatusPill } from '@/components/ui/StatusPill';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/auth';
import { Event } from '@/types/database';

// Stacked-prints thumbnail — 3 photos layered with slight rotation
function StackedThumbnail({ urls }: { urls: [string, string, string] }) {
  return (
    <View style={thumb.container}>
      <Image source={{ uri: urls[0] }} style={[thumb.photo, { left: 1, top: 7, transform: [{ rotate: '-9deg' }] }]} />
      <Image source={{ uri: urls[1] }} style={[thumb.photo, { right: 1, top: 5, transform: [{ rotate: '8deg' }] }]} />
      <Image source={{ uri: urls[2] }} style={[thumb.photo, { left: 13, top: 2, transform: [{ rotate: '-1deg' }] }]} />
    </View>
  );
}

const thumb = StyleSheet.create({
  container: { width: 84, height: 84, flexShrink: 0 },
  photo: {
    position: 'absolute',
    width: 58,
    height: 72,
    borderRadius: 11,
    borderWidth: 3,
    borderColor: '#fff',
    shadowColor: '#141318',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.16,
    shadowRadius: 13,
    elevation: 4,
  },
});

const FALLBACK_COVERS: [string, string, string][] = [
  [
    'https://images.unsplash.com/photo-1511285560929-80b456fea0bc?w=300&q=70&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1465495976277-4387d4b0b4c6?w=300&q=70&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1519225421980-715cb0215aed?w=300&q=70&auto=format&fit=crop',
  ],
  [
    'https://images.unsplash.com/photo-1469371670807-013ccf25f16a?w=300&q=70&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1530103862676-de8c9debad1d?w=300&q=70&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1606800052052-a08af7148866?w=300&q=70&auto=format&fit=crop',
  ],
];

function EventCard({ event, index }: { event: Event; index: number }) {
  const isRevealed = new Date() >= new Date(event.upload_close_at);
  const covers = FALLBACK_COVERS[index % FALLBACK_COVERS.length];

  const dateStr = event.event_date
    ? new Date(event.event_date).toLocaleDateString('en-US', { day: 'numeric', month: 'short' })
    : null;

  return (
    <Pressable
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
      onPress={() => router.push(`/(host)/events/${event.id}/dashboard`)}
      accessibilityRole="button"
    >
      <StackedThumbnail urls={covers} />
      <View style={styles.cardInfo}>
        <Text style={styles.cardName} numberOfLines={1}>{event.name}</Text>
        <Text style={styles.cardMeta}>
          {dateStr ? `${dateStr} · ` : ''}{event.guest_count} joined · {event.photo_count} photos
        </Text>
        <StatusPill status={isRevealed ? 'revealed' : 'collecting'} style={styles.cardPill} />
      </View>
    </Pressable>
  );
}

export default function HomeScreen() {
  const { user, session } = useAuthStore();

  const { data: events = [], isLoading } = useQuery({
    queryKey: ['events', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('events')
        .select('*')
        .eq('host_id', user!.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.wordmark}>Mosaic</Text>
        {user && (
          <Pressable onPress={() => router.push('/(auth)/sign-in')}>
            <View style={styles.avatar}>
              <Text style={styles.avatarInitial}>
                {(user.email ?? 'H')[0].toUpperCase()}
              </Text>
            </View>
          </Pressable>
        )}
      </View>

      {/* Event list */}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.sectionLabel}>Your albums</Text>

        {events.map((event, i) => (
          <EventCard key={event.id} event={event} index={i} />
        ))}

        {!isLoading && events.length === 0 && (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>No albums yet</Text>
            <Text style={styles.emptyBody}>
              Create your first event and share the QR code with your guests.
            </Text>
          </View>
        )}
      </ScrollView>

      {/* Bottom actions */}
      <View style={styles.footer}>
        <Button
          label="Create event"
          onPress={() => session ? router.push('/(host)/create') : router.push('/(auth)/sign-in')}
        />
        <Button
          label="Join an event"
          variant="secondary"
          onPress={() => router.push('/(guest)/join')}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.paper,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing[4],
    paddingBottom: spacing[2],
  },
  wordmark: {
    fontFamily: 'SpaceGrotesk',
    fontWeight: '700',
    fontSize: 25,
    color: colors.ink,
    letterSpacing: -0.7,
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.irisTint,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.soft,
  },
  avatarInitial: {
    fontFamily: 'HankenGrotesk-SemiBold',
    fontSize: 16,
    color: colors.iris,
  },
  scroll: { flex: 1 },
  scrollContent: {
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing[3],
    paddingBottom: spacing[4],
  },
  sectionLabel: {
    fontFamily: 'SpaceGrotesk',
    fontWeight: '600',
    fontSize: 14,
    letterSpacing: 0.2,
    color: colors.ink,
    marginBottom: spacing[3],
    marginLeft: 4,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 15,
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    padding: 13,
    marginBottom: 13,
    ...shadow.soft,
  },
  cardPressed: {
    opacity: 0.92,
    transform: [{ scale: 0.98 }],
  },
  cardInfo: { flex: 1, minWidth: 0 },
  cardName: {
    fontFamily: 'SpaceGrotesk',
    fontWeight: '600',
    fontSize: 19,
    color: colors.ink,
    letterSpacing: -0.3,
  },
  cardMeta: {
    ...textStyles.caption,
    color: colors.muted,
    marginTop: 3,
  },
  cardPill: { marginTop: 9 },
  empty: {
    alignItems: 'center',
    paddingTop: spacing[14],
    paddingHorizontal: spacing[4],
  },
  emptyTitle: {
    fontFamily: 'SpaceGrotesk',
    fontWeight: '600',
    fontSize: 22,
    color: colors.ink,
    marginBottom: spacing[2],
  },
  emptyBody: {
    ...textStyles.body,
    color: colors.muted,
    textAlign: 'center',
    lineHeight: 22,
  },
  footer: {
    paddingHorizontal: spacing.gutter,
    paddingBottom: spacing[8],
    paddingTop: spacing[3],
    gap: spacing[3],
  },
});
