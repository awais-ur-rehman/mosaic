import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, router } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { FlashList } from '@shopify/flash-list';
import { Image } from 'expo-image';
import { colors, textStyles, spacing, radii } from '@/theme';
import { IconButton } from '@/components/ui/IconButton';
import { supabase } from '@/lib/supabase';
import { Ionicons } from '@expo/vector-icons';

const CLOUD = process.env.EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME;

type ModerationPhoto = {
  id: string;
  public_id: string;
  guest_id: string;
  display_name: string;
  created_at: string;
};

export default function ModerationScreen() {
  const { eventId } = useLocalSearchParams<{ eventId: string }>();
  const qc = useQueryClient();

  const { data: photos = [] } = useQuery({
    queryKey: ['moderation-photos', eventId],
    queryFn: async (): Promise<ModerationPhoto[]> => {
      const { data: rawPhotos, error } = await supabase
        .from('photos')
        .select('*')
        .eq('event_id', eventId)
        .order('created_at', { ascending: true });
      if (error) throw error;

      const guestIds = [...new Set(rawPhotos.map((p) => p.guest_id))];
      if (guestIds.length === 0) return [];

      const { data: guests } = await supabase
        .from('guests')
        .select('id, display_name')
        .in('id', guestIds);

      const guestMap = Object.fromEntries(
        (guests ?? []).map((g) => [g.id, g.display_name])
      );

      return rawPhotos.map((p) => ({
        id: p.id,
        public_id: p.public_id,
        guest_id: p.guest_id,
        display_name: guestMap[p.guest_id] ?? 'Guest',
        created_at: p.created_at,
      }));
    },
  });

  const { mutate: deletePhoto } = useMutation({
    mutationFn: async (photoId: string) => {
      const { data: { session } } = await supabase.auth.getSession();
      const { data, error } = await supabase.functions.invoke('delete-photo', {
        body: { photoId },
        headers: { Authorization: `Bearer ${session?.access_token}` },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['moderation-photos', eventId] });
      qc.invalidateQueries({ queryKey: ['event', eventId] });
    },
    onError: (err: Error) => Alert.alert('Error', err.message),
  });

  const confirmDelete = (photoId: string) => {
    Alert.alert('Remove photo', 'Remove this photo from the album?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => deletePhoto(photoId) },
    ]);
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <IconButton onPress={() => router.back()} size={40}>
          <Ionicons name="chevron-back" size={20} color={colors.ink} />
        </IconButton>
        <View>
          <Text style={styles.headerTitle}>All photos</Text>
          <Text style={styles.headerSub}>Tap × to remove · only you see this</Text>
        </View>
      </View>

      <FlashList
        data={photos}
        numColumns={2}
        estimatedItemSize={200}
        contentContainerStyle={styles.listContent}
        renderItem={({ item }) => (
          <View style={styles.tile}>
            <Image
              source={{ uri: `https://res.cloudinary.com/${CLOUD}/image/upload/c_fill,w_300,h_300,g_auto,f_auto,q_auto/${item.public_id}` }}
              style={styles.photo}
              contentFit="cover"
              transition={200}
            />
            {/* Uploader name chip */}
            <View style={styles.nameChip}>
              <Text style={styles.nameChipText} numberOfLines={1}>{item.display_name}</Text>
            </View>
            <Pressable
              style={styles.deleteBtn}
              onPress={() => confirmDelete(item.id)}
              hitSlop={8}
            >
              <Ionicons name="close" size={15} color="#fff" />
            </Pressable>
          </View>
        )}
        keyExtractor={(item) => item.id}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.paper,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: spacing[4],
    paddingTop: spacing[6],
    paddingBottom: spacing[2],
  },
  headerTitle: {
    fontFamily: 'SpaceGrotesk',
    fontWeight: '600',
    fontSize: 18,
    color: colors.ink,
  },
  headerSub: {
    ...textStyles.caption,
    color: colors.muted,
  },
  listContent: {
    paddingHorizontal: spacing[4],
    paddingBottom: spacing[8],
  },
  tile: {
    flex: 1,
    margin: 4,
    borderRadius: radii.photo,
    overflow: 'hidden',
    position: 'relative',
  },
  photo: {
    width: '100%',
    aspectRatio: 0.85,
  },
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
  deleteBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(24,23,28,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
