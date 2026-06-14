import React from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  SafeAreaView,
  Image,
  Pressable,
} from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { colors, textStyles, spacing, shadow, radii } from '@/theme';
import { Button } from '@/components/ui/Button';
import { EventCard } from '@/components/EventCard';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/auth';

const PLACEHOLDER_COVERS: [string, string, string][] = [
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

export default function HomeScreen() {
  const { user } = useAuthStore();

  const { data: events = [] } = useQuery({
    queryKey: ['events', user?.id],
    queryFn: async () => {
      if (!user) return [];
      const { data, error } = await supabase
        .from('events')
        .select('*')
        .eq('host_id', user.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.wordmark}>Mosaic</Text>
        <Pressable>
          <Image
            source={{ uri: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=120&q=70&auto=format&fit=crop' }}
            style={styles.avatar}
          />
        </Pressable>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.sectionTitle}>Your albums</Text>

        {events.map((event, index) => (
          <EventCard
            key={event.id}
            event={event}
            coverUrls={PLACEHOLDER_COVERS[index % PLACEHOLDER_COVERS.length]}
            onPress={() => router.push(`/(host)/events/${event.id}/dashboard`)}
          />
        ))}

        {events.length === 0 && (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>No albums yet</Text>
            <Text style={styles.emptyBody}>Create your first event to get started.</Text>
          </View>
        )}
      </ScrollView>

      <View style={styles.footer}>
        <Button label="Create event" onPress={() => router.push('/(host)/create')} />
        <Button
          label="Join an event"
          variant="secondary"
          onPress={() => router.push('/(guest)/join')}
          style={styles.joinBtn}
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
    ...shadow.soft,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing[3],
    paddingBottom: spacing[4],
  },
  sectionTitle: {
    fontFamily: 'SpaceGrotesk',
    fontWeight: '600',
    fontSize: 14,
    color: colors.ink,
    marginBottom: spacing[3],
    marginLeft: 4,
  },
  empty: {
    alignItems: 'center',
    paddingTop: spacing[14],
  },
  emptyTitle: {
    ...textStyles.title,
    color: colors.ink,
    marginBottom: spacing[2],
  },
  emptyBody: {
    ...textStyles.body,
    color: colors.muted,
    textAlign: 'center',
  },
  footer: {
    paddingHorizontal: spacing.gutter,
    paddingBottom: spacing[8],
    paddingTop: spacing[3],
    gap: spacing[3],
  },
  joinBtn: {
    marginTop: 0,
  },
});
