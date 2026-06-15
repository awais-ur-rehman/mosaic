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
import { Ionicons } from '@expo/vector-icons';
import * as MediaLibrary from 'expo-media-library';
import * as FileSystem from 'expo-file-system';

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
  note: string | null;
  display_name: string;
  created_at: string;
};

export default function GuestAlbumScreen() {
  const { eventId } = useLocalSearchParams<{ eventId: string }>();
  const insets = useSafeAreaInsets();
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [saved, setSaved] = useState<Set<string>>(new Set());
  const [downloadingAll, setDownloadingAll] = useState(false);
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

  const { data, fetchNextPage, hasNextPage, isFetchingNextPage, isError, error: queryError, isLoading } = useInfiniteQuery({
    queryKey: ['album-photos', eventId],
    queryFn: async ({ pageParam }) => {
      const { data: rows, error } = await supabase.rpc('list_album_photos', {
        p_event_id: eventId,
        p_after: pageParam ?? null,
        p_limit: 50,
      } as any);
      if (error) {
        console.log('[album] rpc error:', error.message);
        throw error;
      }
      const photos = (rows ?? []) as AlbumPhoto[];
      console.log('[album] photos fetched:', photos.length);
      const nextCursor = photos.length === 50 ? photos[photos.length - 1].created_at : null;
      return { photos, nextCursor };
    },
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });

  const photos = data?.pages.flatMap((p) => p.photos) ?? [];

  const downloadToLibrary = async (publicId: string) => {
    const url = fullUrl(publicId);
    const tempUri = `${FileSystem.cacheDirectory}mosaic_${Date.now()}.jpg`;
    const { uri } = await FileSystem.downloadAsync(url, tempUri);
    await MediaLibrary.saveToLibraryAsync(uri);
    await FileSystem.deleteAsync(uri, { idempotent: true });
  };

  const handleSave = async (photo: AlbumPhoto) => {
    try {
      const { status } = await MediaLibrary.requestPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission needed', 'Allow Mosaic to save photos to your library.');
        return;
      }
      await downloadToLibrary(photo.public_id);
      setSaved((prev) => new Set([...prev, photo.id]));
      showToast('Saved to your photos');
    } catch (e: any) {
      console.log('[album] save error:', e?.message);
      toastError('Could not save photo');
    }
  };

  const handleSaveAll = async () => {
    if (photos.length === 0 || downloadingAll) return;
    try {
      const { status } = await MediaLibrary.requestPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission needed', 'Allow Mosaic to save photos to your library.');
        return;
      }
      setDownloadingAll(true);
      showToast(`Saving ${photos.length} photos…`);
      for (const photo of photos) {
        await downloadToLibrary(photo.public_id);
        setSaved((prev) => new Set([...prev, photo.id]));
      }
      showToast(`All ${photos.length} photos saved!`);
    } catch (e: any) {
      console.log('[album] save-all error:', e?.message);
      toastError('Could not save all photos');
    } finally {
      setDownloadingAll(false);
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
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <IconButton
              onPress={handleSaveAll}
              variant="dark"
              size={42}
            >
              <Ionicons name={downloadingAll ? 'hourglass-outline' : 'download-outline'} size={20} color="#fff" />
            </IconButton>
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
            <View style={styles.nameChip}>
              <Text style={styles.nameChipText} numberOfLines={1}>{item.display_name}</Text>
            </View>
          </Pressable>
        )}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Text style={styles.emptyText}>
              {isLoading ? 'Loading…' : isError ? (queryError as any)?.message ?? 'Error loading photos' : 'No photos yet'}
            </Text>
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
              {/* Uploader + note */}
              {viewer && (
                <View style={styles.photoMeta}>
                  <View style={styles.metaRow}>
                    <Text style={styles.uploaderName}>{viewer.display_name}</Text>
                    <Text style={styles.metaDot}>·</Text>
                    <Text style={styles.photoTime}>
                      {new Date(viewer.created_at).toLocaleDateString('en-US', { day: 'numeric', month: 'short' })}
                    </Text>
                  </View>
                  {viewer.note ? (
                    <Text style={styles.noteText}>{viewer.note}</Text>
                  ) : null}
                </View>
              )}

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
    position: 'relative',
  },
  tileImg: { width: '100%' },
  nameChip: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: 'rgba(20,19,24,0.52)',
  },
  nameChipText: {
    fontFamily: 'HankenGrotesk-SemiBold',
    fontSize: 11.5,
    color: '#fff',
  },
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
    paddingTop: spacing[3],
    paddingBottom: spacing[4],
    alignItems: 'center',
    gap: spacing[3],
  },
  photoMeta: {
    width: '100%',
    alignItems: 'flex-start',
    gap: 4,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  uploaderName: {
    fontFamily: 'HankenGrotesk-SemiBold',
    fontSize: 14,
    color: '#fff',
  },
  metaDot: {
    fontFamily: 'HankenGrotesk',
    fontSize: 14,
    color: 'rgba(255,255,255,0.4)',
  },
  photoTime: {
    fontFamily: 'HankenGrotesk',
    fontSize: 13,
    color: 'rgba(255,255,255,0.5)',
  },
  noteText: {
    fontFamily: 'HankenGrotesk',
    fontSize: 14,
    color: 'rgba(255,255,255,0.75)',
    lineHeight: 20,
  },
  viewerNav: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  navDisabled: { opacity: 0.35 },
  savedBtn: { backgroundColor: colors.iris },
});
