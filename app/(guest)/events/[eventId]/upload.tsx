import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  FlatList,
  ActivityIndicator,
  Modal,
  TextInput as RNTextInput,
  KeyboardAvoidingView,
  Platform,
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
import { useAuthStore } from '@/store/auth';
import { uploadGuestPhoto } from '@/lib/cloudinary-upload';
import { Ionicons } from '@expo/vector-icons';

const MAX_PHOTOS = 20;
const MAX_NOTE = 280;
const CLOUD = process.env.EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME;

export default function UploadScreen() {
  const { eventId } = useLocalSearchParams<{ eventId: string }>();
  const qc = useQueryClient();
  const { toast, show: showToast } = useToast();
  const [uploading, setUploading] = useState(false);
  const { session, initialized } = useAuthStore();

  const [pendingAsset, setPendingAsset] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [pendingNote, setPendingNote] = useState('');

  // Auth guard
  useEffect(() => {
    if (initialized && !session) {
      router.replace('/(auth)/welcome');
    }
  }, [initialized, session]);

  const { data: guestId } = useQuery({
    queryKey: ['guest-id', eventId, session?.user.id],
    queryFn: async () => {
      const { data } = await supabase
        .from('guests')
        .select('id')
        .eq('event_id', eventId)
        .eq('user_id', session!.user.id)
        .maybeSingle();
      return data?.id ?? null;
    },
    enabled: !!session,
  });

  const { data: myPhotos = [] } = useQuery({
    queryKey: ['my-photos', eventId, guestId],
    queryFn: async () => {
      if (!guestId) return [];
      const { data, error } = await supabase
        .from('photos')
        .select('*')
        .eq('event_id', eventId)
        .eq('guest_id', guestId)
        .order('created_at', { ascending: true });
      if (error) throw error;
      return data;
    },
    enabled: !!guestId,
    refetchOnWindowFocus: true,
  });

  const { mutate: deletePhoto } = useMutation({
    mutationFn: async (photoId: string) => {
      const { error } = await supabase.rpc('delete_my_photo', {
        p_photo_id: photoId,
      } as any);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['my-photos', eventId] });
      showToast('Photo removed');
    },
    onError: (err: Error) => Alert.alert('Error', err.message),
  });

  const handlePickPhoto = async () => {
    if (myPhotos.length >= MAX_PHOTOS) {
      showToast("You've used all 20 — delete one to add another");
      return;
    }

    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Photos access needed', 'Mosaic needs access to your photos to upload them.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'] as any,
      allowsMultipleSelection: false,
      quality: 1,
    });

    if (result.canceled || !result.assets[0]) return;
    setPendingAsset(result.assets[0]);
    setPendingNote('');
  };

  const handleUpload = async () => {
    if (!pendingAsset) return;
    setUploading(true);
    console.log('[upload] eventId:', eventId, 'userId:', session?.user.id);
    try {
      const cloudData = await uploadGuestPhoto(pendingAsset.uri, eventId);
      console.log('[upload] cloudinary ok, public_id:', cloudData.public_id);

      const { error } = await supabase.rpc('insert_photo', {
        p_event_id:  eventId,
        p_public_id: cloudData.public_id,
        p_version:   cloudData.version,
        p_format:    cloudData.format,
        p_width:     cloudData.width,
        p_height:    cloudData.height,
        p_bytes:     cloudData.bytes,
        p_note:      pendingNote.trim() || null,
      } as any);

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

      setPendingAsset(null);
      qc.invalidateQueries({ queryKey: ['my-photos', eventId] });
      showToast('Photo added');
    } catch (err: any) {
      const msg = err?.message ?? 'Something went wrong';
      console.log('[upload] error:', msg);
      if (msg.includes('NOT_A_PARTICIPANT')) {
        showToast('Join the event first before uploading');
      } else if (msg.includes('QUOTA_EXCEEDED')) {
        showToast("You've used all 20 photos");
      } else if (msg.includes('UPLOADS_CLOSED')) {
        showToast('Uploads are closed — album revealed!');
      } else if (msg.includes('NOT_AUTHENTICATED')) {
        router.replace('/(auth)/welcome');
      } else {
        showToast(`Upload failed: ${msg}`);
      }
    } finally {
      setUploading(false);
    }
  };

  const used = myPhotos.length;
  const left = MAX_PHOTOS - used;
  const quotaColor = left <= 0 ? colors.critical : left <= 3 ? colors.champagneDark : colors.ink;
  const quotaBg = left <= 0 ? colors.criticalTint : left <= 3 ? colors.champagneTint : colors.surface;

  if (!initialized || !session) return null;

  if (guestId === null) {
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
      <View style={styles.header}>
        <IconButton onPress={() => router.canGoBack() ? router.back() : router.replace('/(host)')} size={40}>
          <Ionicons name="chevron-back" size={20} color={colors.ink} />
        </IconButton>
        <Text style={styles.title}>Add your photos</Text>
        <View style={{ width: 40 }} />
      </View>

      <View style={styles.quotaRow}>
        <View style={[styles.quotaPill, { backgroundColor: quotaBg }]}>
          <Ionicons name="camera-outline" size={15} color={quotaColor} />
          <Text style={[styles.quotaText, { color: quotaColor }]}>
            {left} of {MAX_PHOTOS} left
          </Text>
        </View>
      </View>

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
              <Pressable style={styles.addTile} onPress={handlePickPhoto}>
                <Ionicons name="add" size={26} color={colors.iris} />
                <Text style={styles.addLabel}>Add photo</Text>
              </Pressable>
            );
          }

          const thumbUrl = `https://res.cloudinary.com/${CLOUD}/image/upload/c_fill,w_300,h_300,g_auto,f_auto,q_auto/${item.public_id}`;
          return (
            <View style={styles.photoTile}>
              <Image source={{ uri: thumbUrl }} style={styles.photoImg} contentFit="cover" transition={200} />
              <Pressable style={styles.deleteBtn} onPress={() => deletePhoto(item.id)} hitSlop={8}>
                <Ionicons name="close" size={14} color="#fff" />
              </Pressable>
            </View>
          );
        }}
      />

      <View style={styles.bottomBar}>
        <View style={styles.bottomInner}>
          <IconButton
            onPress={() => router.push('/(guest)/scan' as any)}
            size={38}
            style={styles.barAction}
          >
            <Ionicons name="qr-code-outline" size={20} color="#fff" />
          </IconButton>
          <Pressable style={styles.shutter} onPress={handlePickPhoto}>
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

      {/* Preview + note modal */}
      <Modal
        visible={!!pendingAsset}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => { if (!uploading) setPendingAsset(null); }}
      >
        <SafeAreaView style={preview.container}>
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          >
            {/* Header */}
            <View style={preview.header}>
              <Pressable
                onPress={() => { if (!uploading) { setPendingAsset(null); } }}
                style={preview.cancelBtn}
              >
                <Text style={preview.cancelText}>Cancel</Text>
              </Pressable>
              <Text style={preview.headerTitle}>Your photo</Text>
              <View style={{ width: 70 }} />
            </View>

            {/* Photo preview */}
            {pendingAsset && (
              <Image
                source={{ uri: pendingAsset.uri }}
                style={preview.image}
                contentFit="contain"
              />
            )}

            {/* Note section */}
            <View style={preview.noteSection}>
              <RNTextInput
                style={preview.noteInput}
                value={pendingNote}
                onChangeText={(t) => setPendingNote(t.slice(0, MAX_NOTE))}
                placeholder="Add a note… (optional)"
                placeholderTextColor={colors.muted}
                multiline
                maxLength={MAX_NOTE}
              />
              <Text style={preview.charCount}>
                {pendingNote.length}/{MAX_NOTE}
              </Text>
            </View>

            <View style={preview.actions}>
              <Button
                label="Upload photo"
                onPress={handleUpload}
                loading={uploading}
                style={preview.uploadBtn}
              />
            </View>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>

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
  quotaRow: { alignItems: 'center', paddingVertical: spacing[2] },
  quotaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 7,
    paddingHorizontal: 16,
    borderRadius: radii.pill,
    ...shadow.soft,
  },
  quotaText: { fontFamily: 'HankenGrotesk-SemiBold', fontSize: 14 },
  grid: { paddingHorizontal: spacing[4], paddingBottom: 130, paddingTop: spacing[2] },
  row: { gap: TILE_GAP, marginBottom: TILE_GAP },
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
  addLabel: { fontFamily: 'HankenGrotesk-SemiBold', fontSize: 13, color: colors.iris },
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
  bottomBar: { position: 'absolute', left: 0, right: 0, bottom: 26, alignItems: 'center' },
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
  shutterInner: { width: 50, height: 50, borderRadius: 25, backgroundColor: '#fff' },
});

const preview = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.paper },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[4],
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
  },
  cancelBtn: { paddingVertical: 4, paddingHorizontal: 2 },
  cancelText: {
    fontFamily: 'HankenGrotesk-SemiBold',
    fontSize: 16,
    color: colors.muted,
  },
  headerTitle: {
    fontFamily: 'SpaceGrotesk',
    fontWeight: '600',
    fontSize: 16,
    color: colors.ink,
  },
  image: {
    flex: 1,
    marginHorizontal: spacing[4],
    marginVertical: spacing[3],
    borderRadius: radii.card,
    backgroundColor: colors.hairline,
  },
  noteSection: {
    marginHorizontal: spacing.gutter,
    marginTop: spacing[2],
  },
  noteInput: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radii.input,
    paddingVertical: spacing[3],
    paddingHorizontal: spacing[4],
    fontSize: 16,
    color: colors.ink,
    fontFamily: 'HankenGrotesk',
    minHeight: 72,
    maxHeight: 120,
    textAlignVertical: 'top',
  },
  charCount: {
    ...textStyles.caption,
    color: colors.muted,
    textAlign: 'right',
    marginTop: 2,
    marginRight: 4,
  },
  actions: {
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing[3],
    paddingBottom: spacing[6],
  },
  uploadBtn: {},
});
