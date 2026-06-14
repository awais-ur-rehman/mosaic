import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  Alert,
  Share,
} from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { FlashList } from '@shopify/flash-list';
import { Image } from 'expo-image';
import { colors, textStyles, spacing, radii } from '@/theme';
import { IconButton } from '@/components/ui/IconButton';
import { Button } from '@/components/ui/Button';
import { supabase } from '@/lib/supabase';
import { Ionicons } from '@expo/vector-icons';

export default function HostAlbumScreen() {
  const { eventId } = useLocalSearchParams<{ eventId: string }>();

  const { data: event } = useQuery({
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
  });

  const { data: photos = [] } = useQuery({
    queryKey: ['host-album', eventId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('photos')
        .select('*')
        .eq('event_id', eventId)
        .order('created_at', { ascending: true });
      if (error) throw error;
      return data;
    },
  });

  const handleDownloadAll = async () => {
    Alert.alert(
      'Download album',
      'A zip of all photos will be prepared. This may take a moment.',
      [{ text: 'OK' }]
    );
  };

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
        ListFooterComponent={
          <Button
            label="Download all"
            onPress={handleDownloadAll}
            style={styles.downloadBtn}
          />
        }
        renderItem={({ item }) => (
          <View style={styles.tile}>
            <Image
              source={{ uri: `https://res.cloudinary.com/demo/image/upload/c_fill,w_300,h_300,g_auto,f_auto,q_auto/${item.public_id}` }}
              style={styles.photo}
              contentFit="cover"
              transition={200}
            />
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
    backgroundColor: colors.stage,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: spacing[4],
    paddingTop: spacing[6],
    paddingBottom: spacing[2],
  },
  headerCenter: {
    flex: 1,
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
  downloadBtn: {
    marginHorizontal: spacing[4],
    marginTop: spacing[4],
    marginBottom: spacing[6],
  },
});
