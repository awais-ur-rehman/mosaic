import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Alert,
  FlatList,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, router } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import { colors, textStyles, spacing, radii, shadow } from '@/theme';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { Toast } from '@/components/ui/Toast';
import { useToast } from '@/hooks/useToast';
import { supabase } from '@/lib/supabase';
import { getDeviceToken } from '@/lib/device-token';
import { registerGuestPushToken } from '@/lib/push';
import { uploadGuestPhoto } from '@/lib/cloudinary-upload';
import * as SecureStore from 'expo-secure-store';
import { Ionicons } from '@expo/vector-icons';

const MAX_PHOTOS = 20;

export default function UploadScreen() {
  const { eventId } = useLocalSearchParams<{ eventId: string }>();
  const qc = useQueryClient();
  const { toast, show: showToast, success: toastSuccess, error: toastError } = useToast();
  const [uploading, setUploading] = useState(false);
  const [pushRegistered, setPushRegistered] = useState(false);

  

  const { data: guestData } = useQuery({
    queryKey: ['guest-session', eventId],
    queryFn: async () => {
      const deviceToken = await getDeviceToken();

      // Try SecureStore first (fastest)
      let guestId = await SecureStore.getItemAsync(`guest_id_${eventId}`);

      // Fallback: call get_guest_by_token RPC (guests table has no direct anon policy)
      if (!guestId) {
        const { data } = await supabase
          .rpc('get_guest_by_token' as any, {
            p_event_id: eventId,
            p_device_token: deviceToken,
          });

        const row = Array.isArray(data) ? data[0] : data;
        if (row?.id) {
          guestId = row.id;
          await SecureStore.setItemAsync(`guest_id_${eventId}`, row.id);
        }
      }

      return { deviceToken, guestId };
    },
  });

  const { data: myPhotos = [] } = useQuery({
    queryKey: ['my-photos', eventId, guestData?.guestId],
    queryFn: async () => {
      if (!guestData?.guestId) return [];
      const { data, error } = await supabase
        .from('photos')
        .select('*')
        .eq('event_id', eventId)
        .eq('guest_id', guestData.guestId)
        .order('created_at', { ascending: true });
      if (error) throw error;
      return data;
    },
    enabled: !!guestData?.guestId,
    refetchOnWindowFocus: true,
  });

  const { mutate: deletePhoto } = useMutation({
    mutationFn: async (photoId: string) => {
      const deviceToken = await getDeviceToken();
      const { data, error } = await supabase.functions.invoke('delete-photo', {
        body: { photoId, deviceToken },
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['my-photos', eventId] });
      showToast('Photo removed');
    },
    onError: (err: Error) => Alert.alert('Error', err.message),
  });

  const handleAddPhoto = async () => {
    if (myPhotos.length >= MAX_PHOTOS) {
      showToast("You've used all 20 — delete one to add another");
      return;
    }

    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert(
        'Photos access needed',
        'Mosaic needs access to your photos to upload them.',
        [{ text: 'OK' }]
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'] as any,
      allowsMultipleSelection: false,
      quality: 1,
    });

    if (result.canceled || !result.assets[0] || !guestData) return;

    setUploading(true);
    try {
      const cloudData = await uploadGuestPhoto(
        result.assets[0].uri,
        eventId,
        guestData.deviceToken
      );

      const { error } = await supabase.rpc('insert_photo', {
        p_event_id:     eventId,
        p_device_token: guestData.deviceToken,
        p_public_id:    cloudData.public_id,
        p_version:      cloudData.version,
        p_format:       cloudData.format,
        p_width:        cloudData.width,
        p_height:       cloudData.height,
        p_bytes:        cloudData.bytes,
      });

      if (error) {
        if (error.message.includes('QUOTA_EXCEEDED')) {
          showToast("You've used all 20 photos");
        } else if (error.message.includes('UPLOADS_CLOSED')) {
          showToast('Uploads are closed — album revealed!');
        } else if (error.message.includes('NOT_A_PARTICIPANT')) {
          showToast('Join the event first before uploading');
        } else {
          throw error;
        }
        return;
      }

      qc.invalidateQueries({ queryKey: ['my-photos', eventId] });
      showToast('Photo added');

      // Register push token after first successful upload
      if (!pushRegistered) {
        setPushRegistered(true);
        registerGuestPushToken(eventId, guestData.deviceToken);
      }
    } catch (err: any) {
      const msg = err?.message ?? 'Something went wrong';
      console.error('[Upload]', msg);
      Alert.alert('Upload failed', msg);
    } finally {
      setUploading(false);
    }
  };

  const used = myPhotos.length;
  const left = MAX_PHOTOS - used;
  const quotaColor = left <= 0 ? colors.critical : left <= 3 ? colors.champagneDark : colors.ink;
  const quotaBg = left <= 0 ? colors.criticalTint : left <= 3 ? colors.champagneTint : colors.surface;

  // Guard — no guest record means they haven't joined this event
  if (guestData && !guestData.guestId) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 }}>
          <Text style={{ fontFamily: 'SpaceGrotesk', fontWeight: '700', fontSize: 22, color: colors.ink, textAlign: 'center', marginBottom: 12 }}>
            Join the event first
          </Text>
          <Text style={{ fontFamily: 'HankenGrotesk', fontSize: 15, color: colors.muted, textAlign: 'center', lineHeight: 22 }}>
            Scan the QR code or enter the event code to join before uploading photos.
          </Text>
          <View style={{ height: 24 }} />
          <Button label="Join an event" onPress={() => router.replace('/(guest)/join')} />
        </View>
      </SafeAreaView>
    );
  }

  type GridItem = { type: 'add' } | { type: 'photo'; id: string; public_id: string };
  const gridData: GridItem[] = [
    { type: 'add' },
    ...myPhotos.map((p) => ({ type: 'photo' as const, id: p.id, public_id: p.public_id })),
  ];

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <IconButton onPress={() => router.back()} size={40}>
          <Ionicons name="chevron-back" size={20} color={colors.ink} />
        </IconButton>
        <Text style={styles.title}>Add your photos</Text>
        <View style={{ width: 40 }} />
      </View>

      {/* Quota pill */}
      <View style={styles.quotaRow}>
        <View style={[styles.quotaPill, { backgroundColor: quotaBg }]}>
          <Ionicons name="camera-outline" size={15} color={quotaColor} />
          <Text style={[styles.quotaText, { color: quotaColor }]}>
            {left} of {MAX_PHOTOS} left
          </Text>
        </View>
      </View>

      {/* Photo grid */}
      <FlatList
        data={gridData}
        numColumns={2}
        keyExtractor={(item) => (item.type === 'add' ? 'add' : item.id)}
        contentContainerStyle={styles.grid}
        columnWrapperStyle={styles.row}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => {
          if (item.type === 'add') {
            return (
              <Pressable style={styles.addTile} onPress={handleAddPhoto} disabled={uploading}>
                {uploading ? (
                  <ActivityIndicator color={colors.iris} />
                ) : (
                  <>
                    <Ionicons name="add" size={26} color={colors.iris} />
                    <Text style={styles.addLabel}>Add photo</Text>
                  </>
                )}
              </Pressable>
            );
          }

          const cloudName = process.env.EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME;
          const thumbUrl = `https://res.cloudinary.com/${cloudName}/image/upload/c_fill,w_300,h_300,g_auto,f_auto,q_auto/${item.public_id}`;

          return (
            <View style={styles.photoTile}>
              <Image source={{ uri: thumbUrl }} style={styles.photoImg} contentFit="cover" transition={200} />
              <Pressable
                style={styles.deleteBtn}
                onPress={() => deletePhoto(item.id)}
                hitSlop={8}
              >
                <Ionicons name="close" size={14} color="#fff" />
              </Pressable>
            </View>
          );
        }}
      />

      {/* Bottom bar */}
      <View style={styles.bottomBar}>
        <View style={styles.bottomInner}>
          <IconButton
            onPress={() => router.push('/(guest)/scan' as any)}
            size={38}
            style={styles.barAction}
          >
            <Ionicons name="qr-code-outline" size={20} color="#fff" />
          </IconButton>

          <Pressable style={styles.shutter} onPress={handleAddPhoto} disabled={uploading}>
            <View style={styles.shutterInner} />
          </Pressable>

          <Pressable
            style={styles.barAction}
            onPress={() => router.push({ pathname: '/(guest)/events/[eventId]/waiting', params: { eventId } })}
          >
            <Ionicons name="time-outline" size={22} color="#fff" />
          </Pressable>
        </View>
      </View>

      <Toast message={toast.message} variant={toast.variant} />
    </SafeAreaView>
  );
}

const TILE_GAP = 8;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.paper },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing[4],
    paddingTop: spacing[4],
    paddingBottom: spacing[2],
  },
  title: {
    fontFamily: 'SpaceGrotesk',
    fontWeight: '600',
    fontSize: 18,
    color: colors.ink,
  },
  quotaRow: {
    alignItems: 'center',
    paddingVertical: spacing[2],
  },
  quotaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 7,
    paddingHorizontal: 16,
    borderRadius: radii.pill,
    ...shadow.soft,
  },
  quotaText: {
    fontFamily: 'HankenGrotesk-SemiBold',
    fontSize: 14,
  },
  grid: {
    paddingHorizontal: spacing[4],
    paddingBottom: 130,
    paddingTop: spacing[2],
  },
  row: {
    gap: TILE_GAP,
    marginBottom: TILE_GAP,
  },
  addTile: {
    flex: 1,
    aspectRatio: 1 / 1.15,
    borderRadius: radii.photo,
    borderWidth: 1.6,
    borderStyle: 'dashed',
    borderColor: '#C9C7D0',
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
  },
  addLabel: {
    fontFamily: 'HankenGrotesk-SemiBold',
    fontSize: 13,
    color: colors.iris,
  },
  photoTile: {
    flex: 1,
    aspectRatio: 1 / 1.15,
    borderRadius: radii.photo,
    overflow: 'hidden',
    position: 'relative',
  },
  photoImg: { width: '100%', height: '100%' },
  deleteBtn: {
    position: 'absolute',
    top: 7,
    right: 7,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(24,23,28,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 26,
    alignItems: 'center',
  },
  bottomInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 30,
    backgroundColor: 'rgba(20,19,24,0.82)',
    borderRadius: radii.pill,
    paddingVertical: 13,
    paddingHorizontal: 26,
    ...shadow.medium,
  },
  barAction: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
    shadowOpacity: 0,
    elevation: 0,
  },
  shutter: {
    width: 62,
    height: 62,
    borderRadius: 31,
    borderWidth: 4,
    borderColor: 'rgba(255,255,255,0.35)',
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#fff',
  },
});
