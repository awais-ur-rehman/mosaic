import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  Pressable,
  Alert,
  ScrollView,
} from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { Image } from 'expo-image';
import { colors, textStyles, spacing, radii, shadow } from '@/theme';
import { IconButton } from '@/components/ui/IconButton';
import { QuotaCounter } from '@/components/QuotaCounter';
import { Toast } from '@/components/ui/Toast';
import { supabase } from '@/lib/supabase';
import { getDeviceToken } from '@/lib/device-token';
import * as SecureStore from 'expo-secure-store';
import { Ionicons } from '@expo/vector-icons';

const MAX_PHOTOS = 20;
const MAX_DIMENSION = 1600;
const COMPRESS_QUALITY = 0.75;

export default function UploadScreen() {
  const { eventId } = useLocalSearchParams<{ eventId: string }>();
  const qc = useQueryClient();
  const [toast, setToast] = useState<string | null>(null);
  const [uploadingIds, setUploadingIds] = useState<Set<string>>(new Set());

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 1800);
  };

  const { data: guestData } = useQuery({
    queryKey: ['guest-session', eventId],
    queryFn: async () => {
      const deviceToken = await getDeviceToken();
      const guestId = await SecureStore.getItemAsync(`guest_id_${eventId}`);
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
  });

  const { data: event } = useQuery({
    queryKey: ['event', eventId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('events')
        .select('upload_close_at')
        .eq('id', eventId)
        .single();
      if (error) throw error;
      return data;
    },
  });

  const { mutate: deleteMyPhoto } = useMutation({
    mutationFn: async (photoId: string) => {
      const deviceToken = await getDeviceToken();
      const { error } = await supabase.rpc('delete_my_photo', {
        p_photo_id: photoId,
        p_device_token: deviceToken,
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

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsMultipleSelection: false,
      quality: 1,
    });

    if (result.canceled || !result.assets[0]) return;

    const asset = result.assets[0];
    const tempId = Date.now().toString();

    setUploadingIds((prev) => new Set([...prev, tempId]));

    try {
      const compressed = await ImageManipulator.manipulateAsync(
        asset.uri,
        [{ resize: { width: MAX_DIMENSION } }],
        { compress: COMPRESS_QUALITY, format: ImageManipulator.SaveFormat.JPEG }
      );

      const deviceToken = await getDeviceToken();

      const { data: uploadConfig, error: uploadError } = await supabase.functions.invoke(
        'request-upload',
        { body: { eventId, deviceToken } }
      );

      if (uploadError) throw uploadError;

      const formData = new FormData();
      formData.append('file', { uri: compressed.uri, type: 'image/jpeg', name: 'photo.jpg' } as any);
      formData.append('api_key', uploadConfig.apiKey);
      formData.append('timestamp', uploadConfig.timestamp);
      formData.append('signature', uploadConfig.signature);
      formData.append('folder', uploadConfig.folder);
      formData.append('public_id', uploadConfig.publicId);
      formData.append('upload_preset', uploadConfig.uploadPreset);

      const cloudinaryRes = await fetch(
        `https://api.cloudinary.com/v1_1/${uploadConfig.cloudName}/image/upload`,
        { method: 'POST', body: formData }
      );

      if (!cloudinaryRes.ok) throw new Error('Upload failed');
      const cloudinaryData = await cloudinaryRes.json();

      const guestId = await SecureStore.getItemAsync(`guest_id_${eventId}`);
      const { error: dbError } = await supabase.from('photos').insert({
        event_id: eventId,
        guest_id: guestId!,
        public_id: cloudinaryData.public_id,
        version: cloudinaryData.version,
        format: cloudinaryData.format,
        width: cloudinaryData.width,
        height: cloudinaryData.height,
        bytes: cloudinaryData.bytes,
      });

      if (dbError) throw dbError;

      qc.invalidateQueries({ queryKey: ['my-photos', eventId] });
      showToast('Photo added');
    } catch (err: any) {
      const msg = err?.message ?? 'Upload failed';
      if (msg.includes('QUOTA_EXCEEDED')) {
        showToast("You've used all 20 photos");
      } else {
        Alert.alert('Upload failed', msg);
      }
    } finally {
      setUploadingIds((prev) => {
        const next = new Set(prev);
        next.delete(tempId);
        return next;
      });
    }
  };

  const used = myPhotos.length;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <IconButton onPress={() => router.back()} size={40}>
          <Ionicons name="chevron-back" size={20} color={colors.ink} />
        </IconButton>
        <Text style={styles.headerTitle}>Add your photos</Text>
        <View style={{ width: 40 }} />
      </View>

      <View style={styles.quotaRow}>
        <QuotaCounter used={used} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.grid}
        showsVerticalScrollIndicator={false}
      >
        <Pressable style={styles.addTile} onPress={handleAddPhoto}>
          <Ionicons name="add" size={26} color={colors.iris} />
          <Text style={styles.addLabel}>Add photo</Text>
        </Pressable>

        {myPhotos.map((photo, index) => (
          <View key={photo.id} style={styles.photoTile}>
            <Image
              source={{ uri: `https://res.cloudinary.com/demo/image/upload/c_fill,w_300,h_300,f_auto,q_auto/${photo.public_id}` }}
              style={styles.photoImg}
              contentFit="cover"
              transition={200}
            />
            <Pressable
              style={styles.deleteBtn}
              onPress={() => deleteMyPhoto(photo.id)}
              hitSlop={8}
            >
              <Ionicons name="close" size={14} color="#fff" />
            </Pressable>
          </View>
        ))}
      </ScrollView>

      <View style={styles.captureBar}>
        <IconButton variant="dark" size={38} style={styles.captureAction}>
          <Ionicons name="flash-outline" size={22} color="#fff" />
        </IconButton>
        <Pressable style={styles.shutterBtn} onPress={handleAddPhoto}>
          <View style={styles.shutterInner} />
        </Pressable>
        <Pressable
          style={styles.waitingBtn}
          onPress={() => router.push(`/(guest)/events/${eventId}/waiting`)}
        >
          <Text style={styles.waitingText}>Waiting →</Text>
        </Pressable>
      </View>

      <Toast message={toast} />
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
    justifyContent: 'space-between',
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
  quotaRow: {
    alignItems: 'center',
    paddingVertical: spacing[2],
  },
  scroll: {
    flex: 1,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: spacing[4],
    paddingBottom: 150,
    gap: 8,
  },
  addTile: {
    width: '48%',
    aspectRatio: 0.85,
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
    fontFamily: 'HankenGrotesk',
    fontWeight: '600',
    fontSize: 13,
    color: colors.iris,
  },
  photoTile: {
    width: '48%',
    aspectRatio: 0.85,
    borderRadius: radii.photo,
    overflow: 'hidden',
    position: 'relative',
  },
  photoImg: {
    width: '100%',
    height: '100%',
  },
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
  captureBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 26,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 30,
  },
  captureBarInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 30,
    backgroundColor: 'rgba(20,19,24,0.82)',
    borderRadius: 999,
    paddingVertical: 13,
    paddingHorizontal: 26,
    ...shadow.medium,
  },
  captureAction: {
    backgroundColor: 'transparent',
    shadowOpacity: 0,
    elevation: 0,
  },
  shutterBtn: {
    width: 62,
    height: 62,
    borderRadius: 31,
    borderWidth: 4,
    borderColor: 'rgba(255,255,255,0.35)',
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.soft,
  },
  shutterInner: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: colors.surface,
  },
  waitingBtn: {
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  waitingText: {
    ...textStyles.caption,
    fontWeight: '600',
    color: colors.iris,
  },
});
