import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  Pressable,
  Animated,
} from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { colors, textStyles, spacing } from '@/theme';
import { supabase } from '@/lib/supabase';

const STACKED_URLS: [string, string, string] = [
  'https://images.unsplash.com/photo-1511285560929-80b456fea0bc?w=420&q=70&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1465495976277-4387d4b0b4c6?w=420&q=70&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1519225421980-715cb0215aed?w=420&q=70&auto=format&fit=crop',
];

function useLiveCountdown(targetDate: Date | null) {
  const [remaining, setRemaining] = useState({ h: '00', m: '00', s: '00' });
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    if (!targetDate) return;

    const tick = () => {
      const diff = Math.max(0, targetDate.getTime() - Date.now());
      if (diff === 0) {
        setRevealed(true);
        return;
      }
      const totalSeconds = Math.floor(diff / 1000);
      const pad = (n: number) => String(n).padStart(2, '0');
      setRemaining({
        h: pad(Math.floor(totalSeconds / 3600)),
        m: pad(Math.floor((totalSeconds % 3600) / 60)),
        s: pad(totalSeconds % 60),
      });
    };

    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [targetDate]);

  return { remaining, revealed };
}

export default function WaitingScreen() {
  const { eventId } = useLocalSearchParams<{ eventId: string }>();
  const floatAnim = React.useRef(new Animated.Value(0)).current;

  const { data: event } = useQuery({
    queryKey: ['event', eventId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('events')
        .select('name, upload_close_at, photo_count')
        .eq('id', eventId)
        .single();
      if (error) throw error;
      return data;
    },
    refetchInterval: 60_000,
  });

  const { data: myCount = 0 } = useQuery({
    queryKey: ['my-photo-count', eventId],
    queryFn: async () => {
      const { count } = await supabase
        .from('photos')
        .select('*', { count: 'exact', head: true })
        .eq('event_id', eventId);
      return count ?? 0;
    },
  });

  const closeDate = event ? new Date(event.upload_close_at) : null;
  const { remaining, revealed } = useLiveCountdown(closeDate);

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, { toValue: -5, duration: 1700, useNativeDriver: true }),
        Animated.timing(floatAnim, { toValue: 0, duration: 1700, useNativeDriver: true }),
      ])
    ).start();
  }, []);

  useEffect(() => {
    if (revealed) {
      router.replace(`/(guest)/events/${eventId}/album`);
    }
  }, [revealed]);

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.wordmark}>Mosaic</Text>

      <View style={styles.content}>
        <View style={styles.stackContainer}>
          <Image
            source={{ uri: STACKED_URLS[0] }}
            style={[styles.stackPhoto, { left: 2, top: 34, transform: [{ rotate: '-8deg' }] }]}
            contentFit="cover"
          />
          <Image
            source={{ uri: STACKED_URLS[1] }}
            style={[styles.stackPhoto, { right: 2, top: 26, transform: [{ rotate: '8deg' }] }]}
            contentFit="cover"
          />
          <Image
            source={{ uri: STACKED_URLS[2] }}
            style={[styles.stackPhoto, { left: 27, top: 12, width: 146, height: 182, transform: [{ rotate: '-1deg' }] }]}
            contentFit="cover"
          />
          <Animated.View style={[styles.seal, { transform: [{ translateY: floatAnim }] }]}>
            <Text style={styles.sealStar}>✦</Text>
          </Animated.View>
        </View>

        <Text style={styles.opensLabel}>Opens in</Text>
        <Text style={styles.countdown}>
          {remaining.h} : {remaining.m} : {remaining.s}
        </Text>

        <Text style={styles.photoCount}>Your {myCount} photos are in.</Text>
        <Text style={styles.nudgeText}>
          You'll get a nudge the moment the album opens. Until then, it's a surprise.
        </Text>
      </View>

      <Pressable
        style={styles.uploadBtn}
        onPress={() => router.push(`/(guest)/events/${eventId}/upload`)}
      >
        <Text style={styles.uploadBtnText}>← Add more photos</Text>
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
    paddingTop: 60,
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
  },
  seal: {
    position: 'absolute',
    left: '50%',
    top: 0,
    marginLeft: -33,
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
  sealStar: {
    color: '#fff',
    fontSize: 24,
  },
  opensLabel: {
    fontFamily: 'HankenGrotesk',
    fontWeight: '600',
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
  },
  photoCount: {
    fontFamily: 'HankenGrotesk',
    fontWeight: '600',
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
  },
  uploadBtn: {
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
  uploadBtnText: {
    fontFamily: 'HankenGrotesk',
    fontWeight: '600',
    fontSize: 14.5,
    color: colors.iris,
  },
});
