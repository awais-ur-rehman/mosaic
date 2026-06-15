import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useMutation } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { uploadCoverPhoto } from '@/lib/cloudinary-upload';
import { useAuthStore } from '@/store/auth';
import { colors, textStyles, spacing, radii, shadow } from '@/theme';
import { Button } from '@/components/ui/Button';
import { TextInput } from '@/components/ui/TextInput';
import { Toast } from '@/components/ui/Toast';
import { useToast } from '@/hooks/useToast';
import { Ionicons } from '@expo/vector-icons';

const CLOUD = process.env.EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME;

export default function ProfileSetupScreen() {
  const { user } = useAuthStore();
  const [displayName, setDisplayName] = useState('');
  const [avatarUri, setAvatarUri] = useState<string | null>(null);
  const [avatarPublicId, setAvatarPublicId] = useState<string | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const { toast, error: toastError } = useToast();

  const canContinue = displayName.trim().length > 0 && avatarPublicId !== null;

  const pickAvatar = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Photos access needed', 'Allow Mosaic to access your photos to set an avatar.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'] as any,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.9,
    });

    if (result.canceled || !result.assets[0]) return;

    const uri = result.assets[0].uri;
    setAvatarUri(uri);
    setAvatarPublicId(null);
    setUploadingAvatar(true);

    try {
      const data = await uploadCoverPhoto(uri);
      setAvatarPublicId(data.public_id);
    } catch (err: any) {
      setAvatarUri(null);
      toastError(err?.message ?? 'Avatar upload failed');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const { mutate: saveProfile, isPending } = useMutation({
    mutationFn: async () => {
      if (!displayName.trim()) throw new Error('Enter your name');
      if (!avatarPublicId) throw new Error('Add a profile photo');
      if (!user) throw new Error('Not signed in');

      const { error } = await supabase
        .from('profiles')
        .upsert(
          { id: user.id, display_name: displayName.trim(), avatar_public_id: avatarPublicId },
          { onConflict: 'id' }
        );

      if (error) throw error;
    },
    onSuccess: () => router.replace('/'),
    onError: (err: Error) => toastError(err.message),
  });

  const avatarThumbUrl = avatarPublicId
    ? `https://res.cloudinary.com/${CLOUD}/image/upload/c_fill,w_160,h_160,g_face,f_auto/${avatarPublicId}`
    : null;

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={styles.content}>
          <Text style={styles.headline}>Set up your profile</Text>
          <Text style={styles.sub}>
            Your name and photo appear on every photo you upload.
          </Text>

          {/* Avatar picker */}
          <Pressable style={styles.avatarWrap} onPress={pickAvatar}>
            {avatarUri ? (
              <Image
                source={{ uri: avatarThumbUrl ?? avatarUri }}
                style={styles.avatarImg}
                contentFit="cover"
              />
            ) : (
              <View style={styles.avatarPlaceholder}>
                <Ionicons name="person-outline" size={36} color={colors.muted} />
              </View>
            )}

            {uploadingAvatar ? (
              <View style={styles.avatarOverlay}>
                <ActivityIndicator color="#fff" />
              </View>
            ) : (
              <View style={styles.avatarEditBadge}>
                <Ionicons name="camera" size={14} color="#fff" />
              </View>
            )}
          </Pressable>

          <Text style={styles.avatarHint}>
            {avatarPublicId ? 'Tap to change' : 'Tap to add photo (required)'}
          </Text>

          <View style={styles.card}>
            <TextInput
              label="Your name"
              value={displayName}
              onChangeText={setDisplayName}
              placeholder="e.g. Priya"
              autoCorrect={false}
            />
            <Button
              label="Continue"
              onPress={() => saveProfile()}
              loading={isPending || uploadingAvatar}
              disabled={!canContinue}
              style={styles.btn}
            />
          </View>
        </View>
      </KeyboardAvoidingView>

      <Toast message={toast.message} variant={toast.variant} />
    </SafeAreaView>
  );
}

const AVATAR_SIZE = 100;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.paper },
  flex: { flex: 1 },
  content: {
    flex: 1,
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing[10],
    alignItems: 'center',
  },
  headline: {
    fontFamily: 'SpaceGrotesk',
    fontWeight: '700',
    fontSize: 28,
    color: colors.ink,
    letterSpacing: -0.8,
    textAlign: 'center',
  },
  sub: {
    ...textStyles.body,
    color: colors.muted,
    marginTop: spacing[2],
    marginBottom: spacing[6],
    textAlign: 'center',
  },
  avatarWrap: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: AVATAR_SIZE / 2,
    position: 'relative',
    marginBottom: spacing[2],
    ...shadow.soft,
  },
  avatarImg: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: AVATAR_SIZE / 2,
  },
  avatarPlaceholder: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: AVATAR_SIZE / 2,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.hairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: AVATAR_SIZE / 2,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarEditBadge: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.iris,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.paper,
  },
  avatarHint: {
    ...textStyles.caption,
    color: colors.muted,
    marginBottom: spacing[6],
  },
  card: {
    width: '100%',
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    padding: spacing[5],
    ...shadow.soft,
  },
  btn: { marginTop: spacing[4] },
});
