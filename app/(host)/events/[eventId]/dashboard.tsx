import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Share,
  Alert,
  Pressable,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import QRCode from 'react-native-qrcode-svg';
import { colors, textStyles, spacing, shadow, radii } from '@/theme';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { supabase } from '@/lib/supabase';
import { registerHostPushToken } from '@/lib/push';
import { Ionicons } from '@expo/vector-icons';

export default function DashboardScreen() {
  const { eventId } = useLocalSearchParams<{ eventId: string }>();
  const pushRegistered = useRef(false);

  const { data: event, isLoading } = useQuery({
    queryKey: ['event', eventId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('events')
        .select('*')
        .eq('id', eventId)
        .single();
      if (error) throw error;
      return data;
    },
    refetchInterval: 30_000,
  });

  useEffect(() => {
    if (event && !pushRegistered.current) {
      pushRegistered.current = true;
      registerHostPushToken(eventId);
    }
  }, [event]);

  if (isLoading || !event) {
    return <SafeAreaView style={styles.container} />;
  }

  const isRevealed = new Date() >= new Date(event.upload_close_at);
  const shareUrl = `https://mosaic.app/join/${event.join_code}`;

  const closeAt = new Date(event.upload_close_at);
  const closeDateStr = closeAt.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' });
  const closeTimeStr = closeAt.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

  const now = new Date();
  const diffMs = closeAt.getTime() - now.getTime();
  const hoursLeft = Math.floor(diffMs / 3600000);
  const minsLeft = Math.floor((diffMs % 3600000) / 60000);
  const revealLabel = diffMs > 0
    ? `Reveals in ${hoursLeft > 0 ? `${hoursLeft}h ` : ''}${minsLeft}m`
    : 'Album revealed';

  const handleShare = async () => {
    try {
      await Share.share({ message: shareUrl, url: shareUrl });
    } catch {
      Alert.alert('Error', 'Could not open share sheet');
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Top bar */}
      <View style={styles.topBar}>
        <IconButton onPress={() => router.back()} size={40}>
          <Ionicons name="chevron-back" size={20} color={colors.ink} />
        </IconButton>
        <Text style={styles.wordmark}>Mosaic</Text>
        <IconButton size={40} onPress={() => router.push(`/(host)/events/${eventId}/manage`)}>
          <Ionicons name="ellipsis-horizontal" size={20} color={colors.ink} />
        </IconButton>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Event title */}
        <Text style={styles.eventName}>{event.name}</Text>
        <Text style={styles.eventMeta}>
          {closeDateStr} · closes {closeTimeStr}
        </Text>

        {/* QR keepsake card */}
        <View style={styles.qrCard}>
          <View style={styles.qrBox}>
            <QRCode
              value={shareUrl}
              size={200}
              color={colors.ink}
              backgroundColor={colors.surface}
            />
          </View>
          <Pressable
            style={styles.linkPill}
            onPress={handleShare}
            accessibilityLabel="Copy share link"
          >
            <Ionicons name="link" size={15} color={colors.iris} />
            <Text style={styles.linkText}>mosaic.app/join/{event.join_code}</Text>
          </Pressable>
          <Text style={styles.qrHint}>Scan to join the album</Text>
        </View>

        {/* Stats row */}
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statNumber}>
              {event.guest_count}
              {event.max_guests != null
                ? <Text style={styles.statLimit}>/{event.max_guests}</Text>
                : null}
            </Text>
            <Text style={styles.statLabel}>guests joined</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statNumber}>{event.photo_count}</Text>
            <Text style={styles.statLabel}>photos collected</Text>
          </View>
        </View>

        {/* Reveal countdown badge */}
        {!isRevealed && (
          <View style={styles.revealBadge}>
            <Ionicons name="time-outline" size={14} color={colors.champagneDark} />
            <Text style={styles.revealText}>{revealLabel}</Text>
          </View>
        )}

        {/* Actions */}
        <Button
          label="Share invite"
          onPress={handleShare}
          style={styles.shareBtn}
        />

        <View style={styles.secondRow}>
          <Button
            label="Manage"
            variant="secondary"
            onPress={() => router.push(`/(host)/events/${eventId}/manage`)}
            style={styles.halfBtn}
          />
          <Button
            label="Album ›"
            variant="secondary"
            onPress={() => router.push(`/(host)/events/${eventId}/album`)}
            style={isRevealed ? styles.halfBtn : [styles.halfBtn, styles.disabledBtn] as any}
            disabled={!isRevealed}
          />
        </View>

        {/* Moderation always accessible — host can view + remove photos any time */}
        <Button
          label={isRevealed ? 'Moderation' : 'View uploaded photos'}
          variant="ghost"
          onPress={() => router.push(`/(host)/events/${eventId}/moderation`)}
          style={styles.modBtn}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.paper },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing[4],
    paddingTop: spacing[4],
    paddingBottom: spacing[2],
  },
  wordmark: {
    fontFamily: 'SpaceGrotesk',
    fontWeight: '700',
    fontSize: 16,
    color: colors.ink,
    letterSpacing: -0.3,
  },
  scroll: { flex: 1 },
  scrollContent: {
    paddingHorizontal: spacing.gutter,
    paddingBottom: spacing[8],
    alignItems: 'center',
  },
  eventName: {
    fontFamily: 'SpaceGrotesk',
    fontWeight: '700',
    fontSize: 34,
    color: colors.ink,
    letterSpacing: -1.2,
    lineHeight: 36,
    textAlign: 'center',
    marginTop: spacing[2],
  },
  eventMeta: {
    ...textStyles.body,
    color: colors.muted,
    marginTop: spacing[2],
    textAlign: 'center',
    fontSize: 13.5,
  },
  qrCard: {
    width: '100%',
    backgroundColor: colors.surface,
    borderRadius: radii.sheet,
    padding: spacing[6],
    marginTop: spacing[5],
    alignItems: 'center',
    ...shadow.medium,
  },
  qrBox: {
    width: 200,
    height: 200,
    borderRadius: radii.card,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  linkPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: spacing[4],
    paddingVertical: 7,
    paddingHorizontal: 15,
    borderRadius: radii.pill,
    backgroundColor: colors.paper,
  },
  linkText: {
    fontFamily: 'HankenGrotesk-SemiBold',
    fontSize: 14,
    color: colors.ink,
  },
  qrHint: {
    ...textStyles.caption,
    color: '#9A98A2',
    marginTop: spacing[3],
  },
  statsRow: {
    flexDirection: 'row',
    gap: spacing[3],
    width: '100%',
    marginTop: spacing[4],
  },
  statCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    padding: spacing[3],
    ...shadow.soft,
  },
  statNumber: {
    fontFamily: 'SpaceGrotesk',
    fontWeight: '700',
    fontSize: 24,
    color: colors.ink,
  },
  statLimit: {
    fontSize: 14,
    color: '#C7C5CE',
    fontFamily: 'SpaceGrotesk',
    fontWeight: '400',
  },
  statLabel: {
    ...textStyles.caption,
    color: colors.muted,
    marginTop: 2,
  },
  revealBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: spacing[3],
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: radii.pill,
    backgroundColor: colors.champagneTint,
  },
  revealText: {
    ...textStyles.caption,
    fontWeight: '600',
    color: colors.champagneDark,
  },
  shareBtn: { marginTop: spacing[4], width: '100%' },
  secondRow: {
    flexDirection: 'row',
    gap: spacing[3],
    width: '100%',
    marginTop: spacing[3],
  },
  halfBtn: { flex: 1 },
  disabledBtn: { opacity: 0.5 },
  modBtn: { marginTop: spacing[2], width: '100%' },
});
