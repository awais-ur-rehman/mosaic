import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Pressable,
  Dimensions,
  Image,
} from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { colors } from '@/theme';

const { width: SCREEN_W } = Dimensions.get('window');
const COL = (SCREEN_W - 44 - 10) / 2;

// Photos that cascade in — pairs with slight rotations matching the design
const CASCADE_PHOTOS = [
  { uri: 'https://images.unsplash.com/photo-1519225421980-715cb0215aed?w=420&q=70&auto=format&fit=crop', h: 150, rotate: '-5deg' },
  { uri: 'https://images.unsplash.com/photo-1606800052052-a08af7148866?w=420&q=70&auto=format&fit=crop', h: 182, rotate: '4deg' },
  { uri: 'https://images.unsplash.com/photo-1530103862676-de8c9debad1d?w=420&q=70&auto=format&fit=crop', h: 176, rotate: '3deg' },
  { uri: 'https://images.unsplash.com/photo-1469371670807-013ccf25f16a?w=420&q=70&auto=format&fit=crop', h: 150, rotate: '-4deg' },
  { uri: 'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?w=420&q=70&auto=format&fit=crop', h: 170, rotate: '-3deg' },
  { uri: 'https://images.unsplash.com/photo-1465495976277-4387d4b0b4c6?w=420&q=70&auto=format&fit=crop', h: 158, rotate: '5deg' },
];

// Seal stacked cover
const SEAL_URLS = [
  'https://images.unsplash.com/photo-1511285560929-80b456fea0bc?w=420&q=70&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1465495976277-4387d4b0b4c6?w=420&q=70&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1519225421980-715cb0215aed?w=420&q=70&auto=format&fit=crop',
];

function CascadePhoto({
  uri, h, rotate, delay,
}: { uri: string; h: number; rotate: string; delay: number }) {
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(anim, {
      toValue: 1,
      duration: 700,
      delay,
      useNativeDriver: true,
    }).start();
  }, []);

  const opacity = anim;
  const translateY = anim.interpolate({ inputRange: [0, 1], outputRange: [-50, 0] });
  const deg = parseFloat(rotate);

  return (
    <Animated.View style={{ opacity, transform: [{ translateY }, { rotate }] }}>
      <Image
        source={{ uri }}
        style={{ width: COL, height: h, borderRadius: 16 }}
        resizeMode="cover"
      />
    </Animated.View>
  );
}

export default function RevealScreen() {
  const { eventId } = useLocalSearchParams<{ eventId: string }>();

  // Animation values
  const bgDarken = useRef(new Animated.Value(0)).current;
  const sealScale = useRef(new Animated.Value(1)).current;
  const sealOpacity = useRef(new Animated.Value(1)).current;
  const headlineAnim = useRef(new Animated.Value(0)).current;
  const headlineTranslate = useRef(new Animated.Value(16)).current;
  const shimmer = useRef(new Animated.Value(0)).current;
  const [showCascade, setShowCascade] = useState(false);
  const [showHeadline, setShowHeadline] = useState(false);
  const [showEnter, setShowEnter] = useState(false);

  useEffect(() => {
    // Shimmer loop on seal
    Animated.loop(
      Animated.sequence([
        Animated.timing(shimmer, { toValue: 1, duration: 550, useNativeDriver: true }),
        Animated.timing(shimmer, { toValue: 0, duration: 550, useNativeDriver: true }),
      ])
    ).start();

    // t=250ms: seal scale up slightly
    // t=250+1150ms: seal shrinks + disappears, bg darkens, cascade starts
    setTimeout(() => {
      Animated.parallel([
        // Seal: scale up to 1.05 at 15% then shrink/fade
        Animated.sequence([
          Animated.timing(sealScale, { toValue: 1.05, duration: 170, useNativeDriver: true }),
          Animated.timing(sealScale, { toValue: 1.0, duration: 345, useNativeDriver: true }),
          Animated.timing(sealScale, { toValue: 0.5, duration: 635, useNativeDriver: true }),
        ]),
        Animated.sequence([
          Animated.delay(690),
          Animated.timing(sealOpacity, { toValue: 0, duration: 460, useNativeDriver: true }),
        ]),
        // Background darkens at 1.2s total
        Animated.sequence([
          Animated.delay(950),
          Animated.timing(bgDarken, { toValue: 1, duration: 850, useNativeDriver: true }),
        ]),
      ]).start();

      // Show cascade photos at t=1.5s
      setTimeout(() => setShowCascade(true), 1250);

      // Haptic at reveal
      setTimeout(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success), 1400);

      // Headline at t=2.4s
      setTimeout(() => {
        setShowHeadline(true);
        Animated.parallel([
          Animated.timing(headlineAnim, { toValue: 1, duration: 700, useNativeDriver: true }),
          Animated.timing(headlineTranslate, { toValue: 0, duration: 700, useNativeDriver: true }),
        ]).start();
      }, 2150);

      // Enter button at t=2.7s
      setTimeout(() => setShowEnter(true), 2450);
    }, 250);
  }, []);

  const shimmerOpacity = shimmer.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0.95] });

  return (
    <View style={styles.container}>
      {/* Stage background — fades from paper to dark */}
      <Animated.View style={[styles.stageBg, { opacity: bgDarken }]} />

      {/* Cascade grid — appears behind seal */}
      {showCascade && (
        <View style={styles.cascadeGrid}>
          <View style={styles.cascadeCol}>
            <CascadePhoto {...CASCADE_PHOTOS[0]} delay={0} />
            <CascadePhoto {...CASCADE_PHOTOS[2]} delay={200} />
            <CascadePhoto {...CASCADE_PHOTOS[4]} delay={400} />
          </View>
          <View style={styles.cascadeCol}>
            <CascadePhoto {...CASCADE_PHOTOS[1]} delay={100} />
            <CascadePhoto {...CASCADE_PHOTOS[3]} delay={300} />
            <CascadePhoto {...CASCADE_PHOTOS[5]} delay={500} />
          </View>
        </View>
      )}

      {/* Sealed stacked cover — animates out */}
      <Animated.View
        style={[
          styles.sealWrapper,
          { transform: [{ scale: sealScale }], opacity: sealOpacity },
        ]}
      >
        <Image source={{ uri: SEAL_URLS[0] }} style={[styles.sealPhoto, { left: 2, top: 34, transform: [{ rotate: '-8deg' }] }]} />
        <Image source={{ uri: SEAL_URLS[1] }} style={[styles.sealPhoto, { right: 2, top: 26, transform: [{ rotate: '8deg' }] }]} />
        <Image source={{ uri: SEAL_URLS[2] }} style={[styles.sealPhoto, styles.sealPhotoTop, { left: 27, top: 12 }]} />

        {/* Gold seal badge with shimmer */}
        <View style={styles.seal}>
          <Text style={styles.sealStar}>✦</Text>
          <Animated.View style={[styles.shimmerOverlay, { opacity: shimmerOpacity }]} />
        </View>
      </Animated.View>

      {/* Headline */}
      {showHeadline && (
        <Animated.View
          style={[
            styles.headline,
            { opacity: headlineAnim, transform: [{ translateY: headlineTranslate }] },
          ]}
        >
          <Text style={styles.headlineText}>The album is open</Text>
          <Text style={styles.headlineSub}>142 photos · 38 guests</Text>
        </Animated.View>
      )}

      {/* Enter album button */}
      {showEnter && (
        <Pressable
          style={styles.enterBtn}
          onPress={() =>
            router.replace({ pathname: '/(guest)/events/[eventId]/album', params: { eventId } })
          }
        >
          <Text style={styles.enterText}>Enter album</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stageBg: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.stage,
  },
  cascadeGrid: {
    position: 'absolute',
    top: 64,
    left: 22,
    right: 22,
    bottom: 150,
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
  },
  cascadeCol: {
    flex: 1,
    gap: 10,
  },
  sealWrapper: {
    width: 200,
    height: 230,
    position: 'relative',
    zIndex: 3,
  },
  sealPhoto: {
    position: 'absolute',
    width: 144,
    height: 178,
    borderRadius: 18,
    borderWidth: 5,
    borderColor: '#fff',
    shadowColor: '#141318',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.18,
    shadowRadius: 32,
    elevation: 8,
  },
  sealPhotoTop: { width: 146, height: 182, transform: [{ rotate: '-1deg' }] },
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
    shadowOpacity: 0.5,
    shadowRadius: 26,
    elevation: 12,
    overflow: 'hidden',
  },
  sealStar: { color: '#fff', fontSize: 24, zIndex: 1 },
  shimmerOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#fff',
    borderRadius: 33,
  },
  headline: {
    position: 'absolute',
    bottom: 140,
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 4,
  },
  headlineText: {
    fontFamily: 'SpaceGrotesk',
    fontWeight: '700',
    fontSize: 30,
    color: '#E7CF8E',
    letterSpacing: -1,
  },
  headlineSub: {
    fontFamily: 'HankenGrotesk',
    fontSize: 14,
    color: 'rgba(255,255,255,0.62)',
    marginTop: 7,
  },
  enterBtn: {
    position: 'absolute',
    bottom: 50,
    backgroundColor: '#fff',
    borderRadius: 999,
    paddingVertical: 15,
    paddingHorizontal: 32,
    zIndex: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.35,
    shadowRadius: 32,
    elevation: 10,
  },
  enterText: {
    fontFamily: 'HankenGrotesk-SemiBold',
    fontSize: 15,
    color: colors.ink,
  },
});
