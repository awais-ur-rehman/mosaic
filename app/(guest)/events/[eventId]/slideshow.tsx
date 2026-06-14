import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Dimensions,
  StatusBar,
  Animated,
} from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, textStyles, spacing, radii } from '@/theme';
import { IconButton } from '@/components/ui/IconButton';
import { supabase } from '@/lib/supabase';
import { getDeviceToken } from '@/lib/device-token';
import { Ionicons } from '@expo/vector-icons';

const { width: W, height: H } = Dimensions.get('window');
const CLOUD = process.env.EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME;
const SLIDE_DURATION = 3000;

function slideshowUrl(publicId: string) {
  return `https://res.cloudinary.com/${CLOUD}/image/upload/w_${Math.round(W)},h_${Math.round(H)},c_fill,g_auto,f_auto,q_auto/${publicId}`;
}

export default function SlideshowScreen() {
  const { eventId } = useLocalSearchParams<{ eventId: string }>();
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const fadeAnim = useRef(new Animated.Value(1)).current;
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const { data: photos = [] } = useQuery({
    queryKey: ['album-photos-all', eventId],
    queryFn: async () => {
      const deviceToken = await getDeviceToken();
      const { data, error } = await supabase.rpc('list_album_photos', {
        p_event_id: eventId,
        p_device_token: deviceToken,
        p_after: null,
        p_limit: 100,
      });
      if (error) throw error;
      return (data ?? []) as { id: string; public_id: string; created_at: string }[];
    },
  });

  const advance = useCallback((dir: 1 | -1 = 1) => {
    Animated.timing(fadeAnim, { toValue: 0, duration: 300, useNativeDriver: true }).start(() => {
      setIndex((i) => {
        const next = (i + dir + photos.length) % photos.length;
        return next;
      });
      Animated.timing(fadeAnim, { toValue: 1, duration: 400, useNativeDriver: true }).start();
    });
  }, [photos.length, fadeAnim]);

  useEffect(() => {
    if (!playing || photos.length === 0) return;
    intervalRef.current = setInterval(() => advance(1), SLIDE_DURATION);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [playing, photos.length, advance]);

  const togglePlay = () => {
    setPlaying((p) => !p);
  };

  const current = photos[index];

  if (photos.length === 0) {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="light-content" />
        <View style={styles.loading}>
          <Text style={styles.loadingText}>Loading slideshow…</Text>
        </View>
        <SafeAreaView edges={['top']} style={styles.topBar}>
          <IconButton onPress={() => router.back()} variant="dark" size={42}>
            <Ionicons name="close" size={22} color="#fff" />
          </IconButton>
        </SafeAreaView>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />

      {/* Full-bleed photo */}
      {current && (
        <Animated.View style={[styles.photoWrapper, { opacity: fadeAnim }]}>
          <Image
            source={{ uri: slideshowUrl(current.public_id) }}
            style={styles.photo}
            contentFit="cover"
            transition={0}
          />
        </Animated.View>
      )}

      {/* Dim overlay */}
      <View style={styles.overlay} />

      {/* Top bar */}
      <SafeAreaView edges={['top']} style={styles.topBar}>
        <IconButton onPress={() => router.back()} variant="dark" size={42}>
          <Ionicons name="close" size={22} color="#fff" />
        </IconButton>
        <Text style={styles.counter}>{index + 1} / {photos.length}</Text>
        <View style={{ width: 42 }} />
      </SafeAreaView>

      {/* Progress bar */}
      <View style={styles.progressTrack}>
        {photos.map((_, i) => (
          <View
            key={i}
            style={[
              styles.progressSegment,
              i < index && styles.progressDone,
              i === index && styles.progressActive,
            ]}
          />
        ))}
      </View>

      {/* Tap zones — left/right to navigate */}
      <Pressable style={styles.tapLeft} onPress={() => advance(-1)} />
      <Pressable style={styles.tapRight} onPress={() => advance(1)} />

      {/* Bottom controls */}
      <SafeAreaView edges={['bottom']} style={styles.bottomBar}>
        <IconButton onPress={() => advance(-1)} variant="dark" size={44}>
          <Ionicons name="play-skip-back" size={20} color="#fff" />
        </IconButton>

        <Pressable style={styles.playBtn} onPress={togglePlay}>
          <Ionicons
            name={playing ? 'pause' : 'play'}
            size={26}
            color={colors.ink}
          />
        </Pressable>

        <IconButton onPress={() => advance(1)} variant="dark" size={44}>
          <Ionicons name="play-skip-forward" size={20} color="#fff" />
        </IconButton>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.stage },
  photoWrapper: { ...StyleSheet.absoluteFill },
  photo: { width: '100%', height: '100%' },
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.18)',
  },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: { ...textStyles.body, color: 'rgba(255,255,255,0.5)' },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing[4],
    paddingTop: spacing[2],
  },
  counter: {
    fontFamily: 'HankenGrotesk-SemiBold',
    fontSize: 14,
    color: 'rgba(255,255,255,0.8)',
  },
  progressTrack: {
    position: 'absolute',
    top: 100,
    left: spacing[4],
    right: spacing[4],
    flexDirection: 'row',
    gap: 3,
  },
  progressSegment: {
    flex: 1,
    height: 2,
    borderRadius: 1,
    backgroundColor: 'rgba(255,255,255,0.3)',
  },
  progressDone: { backgroundColor: 'rgba(255,255,255,0.8)' },
  progressActive: { backgroundColor: '#fff' },
  tapLeft: {
    position: 'absolute',
    left: 0,
    top: '20%',
    width: '35%',
    height: '60%',
  },
  tapRight: {
    position: 'absolute',
    right: 0,
    top: '20%',
    width: '35%',
    height: '60%',
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing[5],
    paddingBottom: spacing[6],
  },
  playBtn: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 8,
  },
});
