import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Dimensions,
  Alert,
  FlatList,
  Modal,
  StatusBar,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, router } from 'expo-router';
import { useQuery, useInfiniteQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { colors, textStyles, spacing, radii } from '@/theme';
import { IconButton } from '@/components/ui/IconButton';
import { Toast } from '@/components/ui/Toast';
import { useToast } from '@/hooks/useToast';
import { supabase } from '@/lib/supabase';
import { getDeviceToken } from '@/lib/device-token';
import { Ionicons } from '@expo/vector-icons';

const { width: SCREEN_W } = Dimensions.get('window');
const TILE_GAP = 8;
const TILE_W = (SCREEN_W - 28 - TILE_GAP) / 2;
const CLOUD = process.env.EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME;

function thumbUrl(publicId: string) {
  return `https://res.cloudinary.com/${CLOUD}/image/upload/c_fill,w_300,h_300,g_auto,f_auto,q_auto/${publicId}`;
}

function fullUrl(publicId: string) {
  return `https://res.cloudinary.com/${CLOUD}/image/upload/w_1600,f_auto,q_auto/${publicId}`;
}

type AlbumPhoto = {
  id: string;
  public_id: string;
  guest_id: string;
  created_at: string;
};

export default function GuestAlbumScreen() {
  const { eventId } = useLocalSearchParams<{ eventId: string }>();
  const insets = useSafeAreaInsets();
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [saved, setSaved] = useState<Set<string>>(new Set());
  const { toast, success: toastSuccess, error: toastError } = useToast();

  const showToast = useCallback((msg: string) => {
    toastSuccess(msg);
  }, []);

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

  const { data, fetchNextPage, hasNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: ['album-photos', eventId],
    queryFn: async ({ pageParam }) => {
      const deviceToken = await getDeviceToken();
      const { data: rows, error } = await supabase.rpc('list_album_photos', {
        p_event_id: eventId,
        p_device_token: deviceToken,
        p_after: pageParam ?? null,
        p_limit: 50,
      });
      if (error) throw error;
      const photos = (rows ?? []) as AlbumPhoto[];
      const nextCursor = photos.length === 50 ? photos[photos.length - 1].created_at : null;
      return { photos, nextCursor };
    },
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });

  const photos = data?.pages.flatMap((p) => p.photos) ?? [];

  const handleSave = async (photo: AlbumPhoto) => {
    try {
      const MediaLibrary = await import('expo-media-library');
      const { status } = await MediaLibrary.requestPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission needed', 'Allow Mosaic to save photos to your library.');
        return;
      }
      await MediaLibrary.saveToLibraryAsync(fullUrl(photo.public_id));
      setSaved((prev) => new Set([...prev, photo.id]));
      showToast('Saved to your photos');
    } catch {
      toastError('Could not save photo');
    }
  };

  const viewer = viewerIndex !== null ? photos[viewerIndex] : null;

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />

      <SafeAreaView edges={['top']}>
        <View style={styles.header}>
          <IconButton onPress={() => router.back()} variant="dark" size={42}>
            <Ionicons name="chevron-back" size={20} color="#fff" />
          </IconButton>
          <View style={styles.headerCenter}>
            <Text style={styles.eventName} numberOfLines={1}>{event?.name}</Text>
            <Text style={styles.eventMeta}>
              {event?.photo_count ?? 0} photos · {event?.guest_count ?? 0} guests
            </Text>
          </View>
          {/* Slideshow button */}
          <IconButton
            onPress={() => router.push({
              pathname: '/(guest)/events/[eventId]/slideshow' as any,
              params: { eventId },
            })}
            variant="dark"
            size={42}
          >
            <Ionicons name="play-circle-outline" size={22} color="#fff" />
          </IconButton>
        </View>
      </SafeAreaView>

      <FlatList
        data={photos}
        numColumns={2}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[styles.grid, { paddingBottom: insets.bottom + 24 }]}
        columnWrapperStyle={styles.row}
        showsVerticalScrollIndicator={false}
        onEndReached={() => hasNextPage && !isFetchingNextPage && fetchNextPage()}
        onEndReachedThreshold={0.5}
        renderItem={({ item, index }) => (
          <Pressable onPress={() => setViewerIndex(index)} style={styles.tile}>
            <Image
              source={{ uri: thumbUrl(item.public_id) }}
              style={[styles.tileImg, { height: TILE_W * (index % 3 === 1 ? 1.3 : 0.95) }]}
              contentFit="cover"
              transition={200}
            />
          </Pressable>
        )}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Text style={styles.emptyText}>Loading album…</Text>
          </View>
        }
      />

      {/* Photo viewer modal */}
      <Modal
        visible={viewerIndex !== null}
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setViewerIndex(null)}
      >
        <View style={styles.viewerContainer}>
          <StatusBar barStyle="light-content" />

          <SafeAreaView edges={['top']}>
            <View style={styles.viewerHeader}>
              <IconButton onPress={() => setViewerIndex(null)} variant="dark" size={42}>
                <Ionicons name="chevron-back" size={20} color="#fff" />
              </IconButton>
              <IconButton variant="dark" size={42}>
                <Ionicons name="ellipsis-horizontal" size={20} color="#fff" />
              </IconButton>
            </View>
          </SafeAreaView>

          {viewer && (
            <Image
              source={{ uri: fullUrl(viewer.public_id) }}
              style={styles.viewerPhoto}
              contentFit="contain"
              transition={200}
            />
          )}

          <SafeAreaView edges={['bottom']}>
            <View style={styles.viewerFooter}>
              <View style={styles.viewerNav}>
                <IconButton
                  onPress={() => setViewerIndex((i) => Math.max(0, (i ?? 0) - 1))}
                  variant="dark"
                  size={44}
                  style={(viewerIndex ?? 0) === 0 ? styles.navDisabled : undefined}
                >
                  <Ionicons name="chevron-back" size={20} color="#fff" />
                </IconButton>

                <IconButton
                  onPress={() => viewer && handleSave(viewer)}
                  variant="dark"
                  size={48}
                  style={viewer && saved.has(viewer.id) ? styles.savedBtn : undefined}
                >
                  <Ionicons
                    name={viewer && saved.has(viewer.id) ? 'checkmark' : 'download-outline'}
                    size={22}
                    color="#fff"
                  />
                </IconButton>

                <IconButton
                  onPress={() => setViewerIndex((i) => Math.min(photos.length - 1, (i ?? 0) + 1))}
                  variant="dark"
                  size={44}
                  style={(viewerIndex ?? 0) >= photos.length - 1 ? styles.navDisabled : undefined}
                >
                  <Ionicons name="chevron-forward" size={20} color="#fff" />
                </IconButton>
              </View>
            </View>
          </SafeAreaView>
        </View>
        <Toast message={toast.message} variant={toast.variant} />
      </Modal>

      <Toast message={toast.message} variant={toast.variant} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.stage },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing[4],
    paddingTop: spacing[2],
    paddingBottom: spacing[2],
  },
  headerCenter: { flex: 1, alignItems: 'center' },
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
  grid: { paddingHorizontal: 14, paddingTop: spacing[2] },
  row: { gap: TILE_GAP, marginBottom: TILE_GAP },
  tile: {
    flex: 1,
    borderRadius: radii.photo,
    overflow: 'hidden',
    backgroundColor: colors.stageSurface,
  },
  tileImg: { width: '100%' },
  emptyState: { flex: 1, alignItems: 'center', paddingTop: 80 },
  emptyText: { ...textStyles.body, color: 'rgba(255,255,255,0.4)' },
  viewerContainer: { flex: 1, backgroundColor: colors.stage },
  viewerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[2],
  },
  viewerPhoto: { flex: 1, marginHorizontal: spacing[3], borderRadius: radii.card },
  viewerFooter: {
    paddingHorizontal: spacing[6],
    paddingVertical: spacing[4],
    alignItems: 'flex-end',
  },
  viewerNav: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  navDisabled: { opacity: 0.35 },
  savedBtn: { backgroundColor: colors.iris },
});
