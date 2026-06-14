import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  Pressable,
} from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { FlashList } from '@shopify/flash-list';
import { Image } from 'expo-image';
import { colors, textStyles, spacing, radii } from '@/theme';
import { IconButton } from '@/components/ui/IconButton';
import { supabase } from '@/lib/supabase';
import { getDeviceToken } from '@/lib/device-token';
import { Ionicons } from '@expo/vector-icons';

export default function GuestAlbumScreen() {
  const { eventId } = useLocalSearchParams<{ eventId: string }>();

  const { data: event } = useQuery({
    queryKey: ['event', eventId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('events')
        .select('name, guest_count, photo_count')
        .eq('id', eventId)
        .single();
      if (error) throw error;
      return data;
    },
  });

  const { data: albumData, fetchNextPage, hasNextPage } = useInfiniteQuery({
    queryKey: ['album-photos', eventId],
    queryFn: async ({ pageParam }) => {
      const deviceToken = await getDeviceToken();
      const { data, error } = await supabase.functions.invoke('sign-delivery-urls', {
        body: { eventId, deviceToken, after: pageParam, limit: 50 },
      });
      if (error) throw error;
      return data as { photos: Array<{ id: string; url: string; guestName: string; createdAt: string }>; nextCursor: string | null };
    },
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });

  const photos = albumData?.pages.flatMap((p) => p.photos) ?? [];

  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <IconButton onPress={() => router.back()} variant="dark" size={42}>
          <Ionicons name="chevron-back" size={20} color="#fff" />
        </IconButton>
        <View style={styles.headerCenter}>
          <Text style={styles.eventName}>{event?.name}</Text>
          <Text style={styles.eventMeta}>
            {event?.photo_count ?? 0} photos · {event?.guest_count ?? 0} guests
          </Text>
        </View>
        <IconButton variant="dark" size={42}>
          <Ionicons name="ellipsis-horizontal" size={20} color="#fff" />
        </IconButton>
      </View>

      <FlashList
        data={photos}
        numColumns={2}
        contentContainerStyle={styles.listContent}
        onEndReached={() => hasNextPage && fetchNextPage()}
        onEndReachedThreshold={0.5}
        renderItem={({ item, index }) => (
          <Pressable style={styles.tile} onPress={() => setSelectedIndex(index)}>
            <Image
              source={{ uri: item.url }}
              style={styles.photo}
              contentFit="cover"
              transition={200}
            />
          </Pressable>
        )}
        keyExtractor={(item) => item.id}
      />

      {selectedIndex !== null && (
        <View style={styles.viewer}>
          <View style={styles.viewerHeader}>
            <IconButton onPress={() => setSelectedIndex(null)} variant="dark" size={42}>
              <Ionicons name="chevron-back" size={20} color="#fff" />
            </IconButton>
            <IconButton variant="dark" size={42}>
              <Ionicons name="ellipsis-horizontal" size={20} color="#fff" />
            </IconButton>
          </View>

          <Image
            source={{ uri: photos[selectedIndex]?.url }}
            style={styles.viewerPhoto}
            contentFit="contain"
            transition={200}
          />

          <View style={styles.viewerFooter}>
            <View>
              <Text style={styles.viewerName}>{photos[selectedIndex]?.guestName}</Text>
              <Text style={styles.viewerTime}>
                {photos[selectedIndex]?.createdAt
                  ? new Date(photos[selectedIndex].createdAt).toLocaleTimeString('en-US', {
                      hour: 'numeric',
                      minute: '2-digit',
                    })
                  : ''}
              </Text>
            </View>
            <View style={styles.navRow}>
              <IconButton
                onPress={() => setSelectedIndex((i) => Math.max(0, (i ?? 0) - 1))}
                variant="dark"
                size={44}
              >
                <Ionicons name="chevron-back" size={20} color="#fff" />
              </IconButton>
              <IconButton
                onPress={() => setSelectedIndex((i) => Math.min(photos.length - 1, (i ?? 0) + 1))}
                variant="dark"
                size={44}
              >
                <Ionicons name="chevron-forward" size={20} color="#fff" />
              </IconButton>
            </View>
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.stage,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing[4],
    paddingTop: spacing[6],
    paddingBottom: spacing[2],
  },
  headerCenter: {
    alignItems: 'center',
  },
  eventName: {
    fontFamily: 'SpaceGrotesk',
    fontWeight: '700',
    fontSize: 18,
    color: '#fff',
    letterSpacing: -0.3,
  },
  eventMeta: {
    ...textStyles.caption,
    color: 'rgba(255,255,255,0.55)',
    marginTop: 1,
  },
  listContent: {
    paddingHorizontal: spacing[3],
    paddingBottom: spacing[8],
  },
  tile: {
    flex: 1,
    margin: 4,
    borderRadius: radii.photo,
    overflow: 'hidden',
    backgroundColor: colors.stageSurface,
  },
  photo: {
    width: '100%',
    aspectRatio: 0.85,
  },
  viewer: {
    position: 'absolute',
    inset: 0,
    backgroundColor: colors.stage,
    flex: 1,
  },
  viewerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: spacing[4],
    paddingTop: spacing[6],
  },
  viewerPhoto: {
    flex: 1,
    margin: spacing[3],
    borderRadius: radii.card,
  },
  viewerFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing[6],
    paddingBottom: spacing[8],
    paddingTop: spacing[3],
  },
  viewerName: {
    fontFamily: 'HankenGrotesk',
    fontWeight: '600',
    fontSize: 15,
    color: '#fff',
  },
  viewerTime: {
    ...textStyles.caption,
    color: 'rgba(255,255,255,0.5)',
    marginTop: 2,
  },
  navRow: {
    flexDirection: 'row',
    gap: spacing[3],
  },
});
