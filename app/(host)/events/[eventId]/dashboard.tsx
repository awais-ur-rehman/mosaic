import React from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  SafeAreaView,
  Share,
  Alert,
} from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import QRCode from 'react-native-qrcode-svg';
import { colors, textStyles, spacing, shadow, radii } from '@/theme';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { supabase } from '@/lib/supabase';
import { Ionicons } from '@expo/vector-icons';

export default function DashboardScreen() {
  const { eventId } = useLocalSearchParams<{ eventId: string }>();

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

  if (isLoading || !event) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loading} />
      </SafeAreaView>
    );
  }

  const isRevealed = new Date() >= new Date(event.upload_close_at);
  const shareUrl = `https://mosaic.app/join/${event.join_code}`;

  const closeDate = new Date(event.upload_close_at);
  const closeDateStr = closeDate.toLocaleDateString('en-US', {
    weekday: 'short', day: 'numeric', month: 'short',
  });
  const closeTimeStr = closeDate.toLocaleTimeString('en-US', {
    hour: 'numeric', minute: '2-digit',
  });

  const handleShare = async () => {
    try {
      await Share.share({ message: shareUrl, url: shareUrl });
    } catch {
      Alert.alert('Error', 'Could not open share sheet');
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <IconButton onPress={() => router.back()} size={40}>
          <Ionicons name="chevron-back" size={20} color={colors.ink} />
        </IconButton>
        <Text style={styles.wordmark}>Mosaic</Text>
        <IconButton size={40}>
          <Ionicons name="ellipsis-horizontal" size={20} color={colors.ink} />
        </IconButton>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.eventName}>{event.name}</Text>
        <Text style={styles.eventMeta}>
          {closeDateStr} · closes {closeTimeStr}
        </Text>

        <View style={styles.qrCard}>
          <View style={styles.qrWrapper}>
            <QRCode
              value={shareUrl}
              size={200}
              color={colors.ink}
              backgroundColor={colors.surface}
            />
          </View>
          <View style={styles.linkRow}>
            <Ionicons name="link" size={15} color={colors.iris} />
            <Text style={styles.linkText}>mosaic.app/join/{event.join_code}</Text>
          </View>
          <Text style={styles.qrHint}>Scan to join the album</Text>
        </View>

        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statNumber}>
              {event.guest_count}
              {event.max_guests ? (
                <Text style={styles.statLimit}>/{event.max_guests}</Text>
              ) : null}
            </Text>
            <Text style={styles.statLabel}>guests joined</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statNumber}>{event.photo_count}</Text>
            <Text style={styles.statLabel}>photos collected</Text>
          </View>
        </View>

        {!isRevealed && (
          <View style={styles.revealBadge}>
            <Ionicons name="time-outline" size={14} color={colors.champagneDark} />
            <Text style={styles.revealText}>
              Reveals {closeDateStr} at {closeTimeStr}
            </Text>
          </View>
        )}

        <Button
          label="Share invite"
          onPress={handleShare}
          style={styles.shareBtn}
        />

        <View style={styles.secondaryRow}>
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
            style={styles.halfBtn}
            disabled={!isRevealed}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.paper,
  },
  loading: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing[4],
    paddingTop: spacing[6],
    paddingBottom: spacing[2],
  },
  wordmark: {
    fontFamily: 'SpaceGrotesk',
    fontWeight: '700',
    fontSize: 16,
    color: colors.ink,
    letterSpacing: -0.3,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: spacing.gutter,
    paddingBottom: spacing[6],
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
  qrWrapper: {
    width: 200,
    height: 200,
    borderRadius: radii.card,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  linkRow: {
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
    fontFamily: 'HankenGrotesk',
    fontWeight: '600',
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
  shareBtn: {
    marginTop: spacing[4],
  },
  secondaryRow: {
    flexDirection: 'row',
    gap: spacing[3],
    width: '100%',
    marginTop: spacing[3],
  },
  halfBtn: {
    flex: 1,
  },
});
