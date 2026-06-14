import React from 'react';
import { View, Text, StyleSheet, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { colors, textStyles, spacing, radii, shadow } from '@/theme';
import { Button } from '@/components/ui/Button';

const COVER_URLS = [
  'https://images.unsplash.com/photo-1511285560929-80b456fea0bc?w=420&q=70&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1465495976277-4387d4b0b4c6?w=420&q=70&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1519225421980-715cb0215aed?w=420&q=70&auto=format&fit=crop',
];

function StackedCover() {
  return (
    <View style={cover.container}>
      <Image source={{ uri: COVER_URLS[0] }} style={[cover.photo, { left: 4, top: 30, transform: [{ rotate: '-8deg' }] }]} />
      <Image source={{ uri: COVER_URLS[1] }} style={[cover.photo, { right: 4, top: 22, transform: [{ rotate: '8deg' }] }]} />
      <Image source={{ uri: COVER_URLS[2] }} style={[cover.photo, cover.photoTop, { left: 29, top: 8, transform: [{ rotate: '-1deg' }] }]} />
    </View>
  );
}

const cover = StyleSheet.create({
  container: { width: 210, height: 238, position: 'relative' },
  photo: {
    position: 'absolute',
    width: 150,
    height: 186,
    borderRadius: 18,
    borderWidth: 5,
    borderColor: '#fff',
    shadowColor: '#141318',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.16,
    shadowRadius: 32,
    elevation: 8,
  },
  photoTop: { width: 152, height: 190 },
});

export default function WelcomeScreen() {
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <Text style={styles.wordmark}>Mosaic</Text>

        <StackedCover />

        <Text style={styles.headline}>Every photo,{'\n'}one album.</Text>
        <Text style={styles.sub}>
          Guests scan a code, upload their shots, and the full album reveals at your chosen moment.
        </Text>

        <View style={styles.actions}>
          <Button
            label="Create account"
            onPress={() => router.push('/(auth)/sign-up')}
            style={styles.primaryBtn}
          />
          <Button
            label="Sign in"
            variant="secondary"
            onPress={() => router.push('/(auth)/sign-in')}
            style={styles.secondaryBtn}
          />
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.paper },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.gutter,
    paddingBottom: spacing[8],
  },
  wordmark: {
    fontFamily: 'SpaceGrotesk',
    fontWeight: '700',
    fontSize: 25,
    color: colors.ink,
    letterSpacing: -0.7,
    marginBottom: spacing[10],
  },
  headline: {
    fontFamily: 'SpaceGrotesk',
    fontWeight: '700',
    fontSize: 34,
    color: colors.ink,
    letterSpacing: -1.2,
    lineHeight: 38,
    textAlign: 'center',
    marginTop: spacing[8],
  },
  sub: {
    ...textStyles.body,
    color: colors.muted,
    textAlign: 'center',
    marginTop: spacing[3],
    lineHeight: 22,
    paddingHorizontal: spacing[2],
  },
  actions: {
    width: '100%',
    marginTop: spacing[8],
    gap: spacing[3],
  },
  primaryBtn: {},
  secondaryBtn: {},
});
