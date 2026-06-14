import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  FlatList,
  Dimensions,
  Alert,
  Linking,
  StatusBar,
  Modal,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, router } from 'expo-router';
import { useQuery, useInfiniteQuery, useMutation } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { colors, textStyles, spacing, radii } from '@/theme';
import { IconButton } from '@/components/ui/IconButton';
import { Toast } from '@/components/ui/Toast';
import { useToast } from '@/hooks/useToast';
import { supabase } from '@/lib/supabase';
import { Ionicons } from '@expo/vector-icons';

const { width: SCREEN_W } = Dimensions.get('window');
const TILE_GAP = 8;
const TILE_W = (SCREEN_W - 28 - TILE_GAP) / 2;
const CLOUD = process.env.EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME;

type AlbumPhoto = {
  id: string;
  public_id: string;
  guest_id: string;
  created_at: string;
};

export default function HostAlbumScreen() {
  const { eventId } = useLocalSearchParams<{ eventId: string }>();
  const insets = useSafeAreaInsets();
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const { toast, show: showToast, success: toastSuccess, error: toastError } = useToast();

  

  const { data: event } = useQuery({
    queryKey: ['event', eventId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('events')
        .select('name, guest_count, photo_count, upload_close_at')
        .eq('id', eventId)
        .single();
      if (error) throw error;
      return data;
    },
  });

  const { data, fetchNextPage, hasNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: ['host-album', eventId],
    queryFn: async ({ pageParam }) => {
      const { data: rows, error } = await supabase
        .from('photos')
        .select('id, public_id, guest_id, created_at')
        .eq('event_id', eventId)
        .order('created_at', { ascending: true })
        .gt('created_at', pageParam ?? '1970-01-01')
        .limit(50);
      if (error) throw error;
      const photos = (rows ?? []) as AlbumPhoto[];
      const nextCursor = photos.length === 50 ? photos[photos.length - 1].created_at : null;
      return { photos, nextCursor };
    },
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });

  const photos = data?.pages.flatMap((p) => p.photos) ?? [];

  const { mutate: downloadAll, isPending: isDownloading } = useMutation({
    mutationFn: async () => {
      const { data: { session } } = await supabase.auth.getSession();
      const { data: result, error } = await supabase.functions.invoke('export-album', {
        body: { eventId },
        headers: { Authorization: `Bearer ${session?.access_token}` },
      });
      if (error) throw error;
      return result.downloadUrl as string;
    },
    onSuccess: (url) => Linking.openURL(url),
    onError: (err: Error) => Alert.alert('Download failed', err.message),
  });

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
          <IconButton
            onPress={() => router.push(`/(host)/events/${eventId}/moderation`)}
            variant="dark"
            size={42}
          >
            <Ionicons name="shield-outline" size={20} color="#fff" />
          </IconButton>
        </View>
      </SafeAreaView>

      <FlatList
        data={photos}
        numColumns={2}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[styles.grid, { paddingBottom: insets.bottom + 100 }]}
        columnWrapperStyle={styles.row}
        showsVerticalScrollIndicator={false}
        onEndReached={() => hasNextPage && !isFetchingNextPage && fetchNextPage()}
        onEndReachedThreshold={0.5}
        renderItem={({ item, index }) => (
          <Pressable onPress={() => setViewerIndex(index)} style={styles.tile}>
            <Image
              source={{ uri: `https://res.cloudinary.com/${CLOUD}/image/upload/c_fill,w_300,h_300,g_auto,f_auto,q_auto/${item.public_id}` }}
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

      {/* Floating download button */}
      <SafeAreaView edges={['bottom']} style={styles.downloadBar}>
        <Pressable
          style={[styles.downloadBtn, isDownloading && styles.downloadBtnDisabled]}
          onPress={() => downloadAll()}
          disabled={isDownloading}
        >
          <Ionicons name="download-outline" size={18} color={colors.ink} />
          <Text style={styles.downloadText}>
            {isDownloading ? 'Preparing zip…' : 'Download all'}
          </Text>
        </Pressable>
      </SafeAreaView>

      {/* Photo viewer */}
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
              source={{ uri: `https://res.cloudinary.com/${CLOUD}/image/upload/w_1600,f_auto,q_auto/${viewer.public_id}` }}
              style={styles.viewerPhoto}
              contentFit="contain"
              transition={200}
            />
          )}

          <SafeAreaView edges={['bottom']}>
            <View style={styles.viewerFooter}>
              <View>
                <Text style={styles.viewerTime}>
                  {viewer?.created_at
                    ? new Date(viewer.created_at).toLocaleTimeString('en-US', {
                        hour: 'numeric', minute: '2-digit',
                      })
                    : ''}
                </Text>
              </View>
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
  downloadBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    paddingBottom: 8,
  },
  downloadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#fff',
    borderRadius: radii.pill,
    paddingVertical: 14,
    paddingHorizontal: 26,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.3,
    shadowRadius: 30,
    elevation: 10,
  },
  downloadBtnDisabled: { opacity: 0.6 },
  downloadText: {
    fontFamily: 'HankenGrotesk-SemiBold',
    fontSize: 15,
    color: colors.ink,
  },
  viewerContainer: { flex: 1, backgroundColor: colors.stage },
  viewerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[2],
  },
  viewerPhoto: { flex: 1, marginHorizontal: spacing[3], borderRadius: radii.card },
  viewerFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing[6],
    paddingVertical: spacing[4],
  },
  viewerName: { fontFamily: 'HankenGrotesk-SemiBold', fontSize: 15, color: '#fff' },
  viewerTime: { ...textStyles.caption, color: 'rgba(255,255,255,0.5)', marginTop: 2 },
  viewerNav: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  navDisabled: { opacity: 0.35 },
});
