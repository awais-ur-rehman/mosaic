import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Pressable,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { colors, textStyles, spacing } from '@/theme';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/auth';

const STACK_URLS: [string, string, string] = [
  'https://images.unsplash.com/photo-1511285560929-80b456fea0bc?w=420&q=70&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1465495976277-4387d4b0b4c6?w=420&q=70&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1519225421980-715cb0215aed?w=420&q=70&auto=format&fit=crop',
];

function pad(n: number) {
  return String(n).padStart(2, '0');
}

function useCountdown(target: Date | null) {
  const [parts, setParts] = useState({ h: '00', m: '00', s: '00' });
  const [expired, setExpired] = useState(false);

  useEffect(() => {
    if (!target) return;

    const tick = () => {
      const diff = target.getTime() - Date.now();
      if (diff <= 0) {
        setParts({ h: '00', m: '00', s: '00' });
        setExpired(true);
        return;
      }
      const total = Math.floor(diff / 1000);
      setParts({
        h: pad(Math.floor(total / 3600)),
        m: pad(Math.floor((total % 3600) / 60)),
        s: pad(total % 60),
      });
    };

    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [target]);

  return { parts, expired };
}

export default function WaitingScreen() {
  const { eventId } = useLocalSearchParams<{ eventId: string }>();
  const { session } = useAuthStore();
  const floatAnim = useRef(new Animated.Value(0)).current;

  const { data: event } = useQuery({
    queryKey: ['event', eventId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('events')
        .select('name, upload_close_at')
        .eq('id', eventId)
        .single();
      if (error) throw error;
      return data;
    },
    refetchInterval: 60_000,
  });

  const { data: myCount = 0 } = useQuery({
    queryKey: ['my-photo-count', eventId, session?.user.id],
    queryFn: async () => {
      const { data: guest } = await supabase
        .from('guests')
        .select('id')
        .eq('event_id', eventId)
        .eq('user_id', session!.user.id)
        .maybeSingle();
      if (!guest) return 0;
      const { count } = await supabase
        .from('photos')
        .select('*', { count: 'exact', head: true })
        .eq('event_id', eventId)
        .eq('guest_id', guest.id);
      return count ?? 0;
    },
    enabled: !!session,
  });

  const closeDate = event ? new Date(event.upload_close_at) : null;
  const { parts, expired } = useCountdown(closeDate);

  // Redirect to album on reveal
  useEffect(() => {
    if (expired) {
      router.replace({ pathname: '/(guest)/events/[eventId]/reveal' as any, params: { eventId } });
    }
  }, [expired]);

  // Floating seal animation
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, { toValue: -5, duration: 1700, useNativeDriver: true }),
        Animated.timing(floatAnim, { toValue: 0, duration: 1700, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, []);

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.wordmark}>Mosaic</Text>

      <View style={styles.content}>
        {/* Sealed stacked cover */}
        <View style={styles.stackContainer}>
          <Image
            source={{ uri: STACK_URLS[0] }}
            style={[styles.stackPhoto, { left: 2, top: 34, transform: [{ rotate: '-8deg' }] }]}
          />
          <Image
            source={{ uri: STACK_URLS[1] }}
            style={[styles.stackPhoto, { right: 2, top: 26, transform: [{ rotate: '8deg' }] }]}
          />
          <Image
            source={{ uri: STACK_URLS[2] }}
            style={[styles.stackPhoto, styles.stackPhotoTop, { left: 27, top: 12, transform: [{ rotate: '-1deg' }] }]}
          />

          {/* Gold seal — floats */}
          <Animated.View style={[styles.seal, { transform: [{ translateY: floatAnim }] }]}>
            <Text style={styles.sealStar}>✦</Text>
          </Animated.View>
        </View>

        {/* Countdown */}
        <Text style={styles.opensLabel}>Opens in</Text>
        <Text style={styles.countdown}>
          {parts.h} : {parts.m} : {parts.s}
        </Text>

        {/* Status */}
        <Text style={styles.photoCount}>
          Your {myCount} {myCount === 1 ? 'photo' : 'photos'} {myCount === 1 ? 'is' : 'are'} in.
        </Text>
        <Text style={styles.nudgeText}>
          You'll get a nudge the moment the album opens. Until then, it's a surprise.
        </Text>
      </View>

      {/* Add more photos */}
      <Pressable
        style={styles.addMoreBtn}
        onPress={() => router.push({ pathname: '/(guest)/events/[eventId]/upload', params: { eventId } })}
      >
        <Text style={styles.addMoreText}>← Add more photos</Text>
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.paper,
    alignItems: 'center',
  },
  wordmark: {
    fontFamily: 'SpaceGrotesk',
    fontWeight: '700',
    fontSize: 16,
    color: colors.ink,
    letterSpacing: -0.3,
    paddingTop: spacing[6],
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing[8],
  },
  stackContainer: {
    width: 200,
    height: 228,
    position: 'relative',
    marginBottom: spacing[4],
  },
  stackPhoto: {
    position: 'absolute',
    width: 144,
    height: 178,
    borderRadius: 18,
    borderWidth: 5,
    borderColor: '#fff',
    shadowColor: '#141318',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.16,
    shadowRadius: 32,
    elevation: 8,
  },
  stackPhotoTop: { width: 146, height: 182 },
  seal: {
    position: 'absolute',
    left: 67,
    top: 0,
    width: 66,
    height: 66,
    borderRadius: 33,
    backgroundColor: colors.champagne,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 6,
    shadowColor: colors.champagne,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.45,
    shadowRadius: 26,
    elevation: 10,
  },
  sealStar: { color: '#fff', fontSize: 24 },
  opensLabel: {
    fontFamily: 'HankenGrotesk-SemiBold',
    fontSize: 11,
    letterSpacing: 2,
    textTransform: 'uppercase',
    color: colors.champagneDark,
  },
  countdown: {
    fontFamily: 'SpaceGrotesk',
    fontWeight: '700',
    fontSize: 46,
    color: colors.champagne,
    letterSpacing: 1,
    marginTop: spacing[2],
    fontVariant: ['tabular-nums'],
  },
  photoCount: {
    fontFamily: 'HankenGrotesk-SemiBold',
    fontSize: 16,
    color: colors.ink,
    marginTop: spacing[5],
  },
  nudgeText: {
    ...textStyles.body,
    color: colors.muted,
    marginTop: spacing[2],
    textAlign: 'center',
    lineHeight: 22,
    maxWidth: 260,
  },
  addMoreBtn: {
    marginBottom: 34,
    backgroundColor: colors.surface,
    borderRadius: 999,
    paddingVertical: 13,
    paddingHorizontal: 22,
    shadowColor: '#141318',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 22,
    elevation: 4,
  },
  addMoreText: {
    fontFamily: 'HankenGrotesk-SemiBold',
    fontSize: 14.5,
    color: colors.iris,
  },
});
