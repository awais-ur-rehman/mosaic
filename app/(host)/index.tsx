import React, { useCallback, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Pressable,
  Image as RNImage,
} from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { colors, spacing, shadow, radii, textStyles } from '@/theme';
import { Button } from '@/components/ui/Button';
import { StatusPill } from '@/components/ui/StatusPill';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/auth';

type HostedEvent = {
  id: string;
  name: string;
  event_date: string | null;
  upload_close_at: string;
  guest_count: number;
  photo_count: number;
};

type JoinedEvent = {
  event_id: string;
  events: {
    id: string;
    name: string;
    event_date: string | null;
    upload_close_at: string;
    photo_count: number;
  };
};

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

const CLOUD = process.env.EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME;

const StackedThumbnail = React.memo(function StackedThumbnail({ index }: { index: number }) {
  const urls = FALLBACK_COVERS[index % FALLBACK_COVERS.length];
  return (
    <View style={thumb.container}>
      <RNImage source={{ uri: urls[0] }} style={[thumb.photo, { left: 1, top: 7, transform: [{ rotate: '-9deg' }] }]} />
      <RNImage source={{ uri: urls[1] }} style={[thumb.photo, { right: 1, top: 5, transform: [{ rotate: '8deg' }] }]} />
      <RNImage source={{ uri: urls[2] }} style={[thumb.photo, { left: 13, top: 2, transform: [{ rotate: '-1deg' }] }]} />
    </View>
  );
});

const HostedEventCard = React.memo(function HostedEventCard({ event, index }: { event: HostedEvent; index: number }) {
  const isRevealed = new Date() >= new Date(event.upload_close_at);
  const dateStr = event.event_date
    ? new Date(event.event_date).toLocaleDateString('en-US', { day: 'numeric', month: 'short' })
    : null;

  return (
    <Pressable
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
      onPress={() => router.push(`/(host)/events/${event.id}/dashboard`)}
      accessibilityRole="button"
    >
      <StackedThumbnail index={index} />
      <View style={styles.cardInfo}>
        <Text style={styles.cardName} numberOfLines={1}>{event.name}</Text>
        <Text style={styles.cardMeta}>
          {dateStr ? `${dateStr} · ` : ''}{event.guest_count} joined · {event.photo_count} photos
        </Text>
        <StatusPill status={isRevealed ? 'revealed' : 'collecting'} style={styles.cardPill} />
      </View>
    </Pressable>
  );
});

const JoinedEventCard = React.memo(function JoinedEventCard({ item, index }: { item: JoinedEvent; index: number }) {
  const event = item.events;
  const isRevealed = new Date() >= new Date(event.upload_close_at);
  const dateStr = event.event_date
    ? new Date(event.event_date).toLocaleDateString('en-US', { day: 'numeric', month: 'short' })
    : null;

  const dest = isRevealed
    ? { pathname: '/(guest)/events/[eventId]/album' as any, params: { eventId: event.id } }
    : { pathname: '/(guest)/events/[eventId]/upload' as any, params: { eventId: event.id } };

  return (
    <Pressable
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
      onPress={() => router.push(dest)}
      accessibilityRole="button"
    >
      <StackedThumbnail index={index} />
      <View style={styles.cardInfo}>
        <Text style={styles.cardName} numberOfLines={1}>{event.name}</Text>
        <Text style={styles.cardMeta}>
          {dateStr ? `${dateStr} · ` : ''}{event.photo_count} photos
        </Text>
        <View style={styles.guestBadgeRow}>
          <StatusPill status={isRevealed ? 'revealed' : 'collecting'} style={styles.cardPill} />
          <View style={styles.guestBadge}>
            <Text style={styles.guestBadgeText}>Guest</Text>
          </View>
        </View>
      </View>
    </Pressable>
  );
});

export default function HomeScreen() {
  const { user, session } = useAuthStore();
  const qc = useQueryClient();

  useFocusEffect(
    useCallback(() => {
      qc.invalidateQueries({ queryKey: ['hosted-events'] });
      qc.invalidateQueries({ queryKey: ['joined-events'] });
    }, [qc])
  );

  const { data: hostedEvents = [], isLoading: loadingHosted } = useQuery({
    queryKey: ['hosted-events', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('events')
        .select('id, name, event_date, upload_close_at, guest_count, photo_count')
        .eq('host_id', user!.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as HostedEvent[];
    },
    enabled: !!user,
    staleTime: 30_000,
  });

  const { data: joinedEvents = [], isLoading: loadingJoined } = useQuery({
    queryKey: ['joined-events', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('guests')
        .select('event_id, events!inner(id, name, event_date, upload_close_at, photo_count)')
        .eq('user_id', user!.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as JoinedEvent[];
    },
    enabled: !!user,
    staleTime: 30_000,
  });

  const { data: profile } = useQuery({
    queryKey: ['profile', user?.id],
    queryFn: async () => {
      const { data } = await supabase
        .from('profiles')
        .select('display_name, avatar_public_id')
        .eq('id', user!.id)
        .single();
      return data;
    },
    enabled: !!user,
    staleTime: 5 * 60_000,
  });

  const avatarUrl = useMemo(
    () => profile?.avatar_public_id
      ? `https://res.cloudinary.com/${CLOUD}/image/upload/c_fill,w_80,h_80,g_face,f_auto/${profile.avatar_public_id}`
      : null,
    [profile?.avatar_public_id]
  );

  const isLoading = loadingHosted || loadingJoined;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.wordmark}>Mosaic</Text>
        {user && (
          <Pressable onPress={() => router.push('/(auth)/sign-in')}>
            {avatarUrl ? (
              <Image source={{ uri: avatarUrl }} style={styles.avatarImg} contentFit="cover" />
            ) : (
              <View style={styles.avatar}>
                <Text style={styles.avatarInitial}>
                  {(user.email ?? 'H')[0].toUpperCase()}
                </Text>
              </View>
            )}
          </Pressable>
        )}
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Hosted events */}
        {hostedEvents.length > 0 && (
          <>
            <Text style={styles.sectionLabel}>Your albums</Text>
            {hostedEvents.map((event, i) => (
              <HostedEventCard key={event.id} event={event} index={i} />
            ))}
          </>
        )}

        {/* Joined events */}
        {joinedEvents.length > 0 && (
          <>
            <Text style={[styles.sectionLabel, hostedEvents.length > 0 && styles.sectionLabelGap]}>
              Events you've joined
            </Text>
            {joinedEvents.map((item, i) => (
              <JoinedEventCard key={item.event_id} item={item} index={i} />
            ))}
          </>
        )}

        {!isLoading && hostedEvents.length === 0 && joinedEvents.length === 0 && (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>Nothing here yet</Text>
            <Text style={styles.emptyBody}>
              Create an event or join one with a code from a friend.
            </Text>
          </View>
        )}
      </ScrollView>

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

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.paper },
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
  avatarImg: {
    width: 38,
    height: 38,
    borderRadius: 19,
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
  sectionLabelGap: { marginTop: spacing[5] },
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
  guestBadgeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 9 },
  guestBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.pill,
    backgroundColor: colors.champagneTint,
  },
  guestBadgeText: {
    fontFamily: 'HankenGrotesk-SemiBold',
    fontSize: 11,
    color: colors.champagneDark,
  },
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
