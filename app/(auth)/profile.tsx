import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Alert,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { uploadCoverPhoto } from '@/lib/cloudinary-upload';
import { useAuthStore } from '@/store/auth';
import { colors, textStyles, spacing, radii, shadow } from '@/theme';
import { Button } from '@/components/ui/Button';
import { TextInput } from '@/components/ui/TextInput';
import { Toast } from '@/components/ui/Toast';
import { useToast } from '@/hooks/useToast';
import { IconButton } from '@/components/ui/IconButton';
import { Ionicons } from '@expo/vector-icons';

const CLOUD = process.env.EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME;
const AVATAR_SIZE = 100;

export default function ProfileScreen() {
  const { user, signOut } = useAuthStore();
  const qc = useQueryClient();
  const { toast, success: toastSuccess, error: toastError } = useToast();

  const { data: profile, isLoading } = useQuery({
    queryKey: ['profile', user?.id],
    queryFn: async () => {
      const { data } = await supabase
        .from('profiles')
        .select('display_name, avatar_public_id')
        .eq('id', user!.id)
        .single();
      return data;
    },
    enabled: !!user,
    staleTime: 5 * 60_000,
  });

  const [displayName, setDisplayName] = useState('');
  const [avatarPublicId, setAvatarPublicId] = useState<string | null>(null);
  const [avatarUri, setAvatarUri] = useState<string | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.display_name ?? '');
      setAvatarPublicId(profile.avatar_public_id ?? null);
    }
  }, [profile]);

  const avatarUrl = useMemo(
    () => avatarPublicId
      ? `https://res.cloudinary.com/${CLOUD}/image/upload/c_fill,w_200,h_200,g_face,f_auto/${avatarPublicId}`
      : null,
    [avatarPublicId]
  );

  const isDirty =
    displayName.trim() !== (profile?.display_name ?? '') ||
    avatarPublicId !== (profile?.avatar_public_id ?? null);

  const pickAvatar = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Photos access needed', 'Allow Mosaic to access your photos to change your avatar.');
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
      setAvatarPublicId(profile?.avatar_public_id ?? null);
      toastError(err?.message ?? 'Avatar upload failed');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const { mutate: saveProfile, isPending: isSaving } = useMutation({
    mutationFn: async () => {
      if (!displayName.trim()) throw new Error('Name cannot be empty');
      if (!user) throw new Error('Not signed in');
      const { error } = await supabase
        .from('profiles')
        .update({
          display_name: displayName.trim(),
          ...(avatarPublicId ? { avatar_public_id: avatarPublicId } : {}),
        })
        .eq('id', user.id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['profile', user?.id] });
      toastSuccess('Profile saved');
    },
    onError: (err: Error) => toastError(err.message),
  });

  const handleLogout = () => {
    Alert.alert('Sign out', 'Sign out of Mosaic?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out',
        style: 'destructive',
        onPress: async () => {
          await signOut();
          router.replace('/(auth)/welcome');
        },
      },
    ]);
  };

  const { mutate: deleteAccount, isPending: isDeleting } = useMutation({
    mutationFn: async () => {
      const { data: { session } } = await supabase.auth.getSession();
      const { error } = await supabase.functions.invoke('delete-account', {
        headers: { Authorization: `Bearer ${session?.access_token}` },
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      await signOut();
      router.replace('/(auth)/welcome');
    },
    onError: (err: Error) => toastError(err.message),
  });

  const handleDeleteAccount = () => {
    Alert.alert(
      'Delete account',
      'This permanently deletes your account and all your data. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => deleteAccount(),
        },
      ]
    );
  };

  if (isLoading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingCenter}>
          <ActivityIndicator color={colors.iris} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        {/* Top bar */}
        <View style={styles.topBar}>
          <IconButton onPress={() => router.back()} size={40}>
            <Ionicons name="chevron-back" size={20} color={colors.ink} />
          </IconButton>
          <Text style={styles.title}>Profile</Text>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Avatar */}
          <Pressable style={styles.avatarWrap} onPress={pickAvatar} disabled={uploadingAvatar}>
            {avatarUri || avatarUrl ? (
              <Image
                source={{ uri: avatarUri ?? avatarUrl! }}
                style={styles.avatarImg}
                contentFit="cover"
              />
            ) : (
              <View style={styles.avatarPlaceholder}>
                <Text style={styles.avatarInitial}>
                  {(user?.email ?? 'U')[0].toUpperCase()}
                </Text>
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

          {/* Name input */}
          <View style={styles.card}>
            <TextInput
              label="Display name"
              value={displayName}
              onChangeText={setDisplayName}
              placeholder="Your name"
              autoCorrect={false}
            />
            <Button
              label="Save changes"
              onPress={() => saveProfile()}
              loading={isSaving || uploadingAvatar}
              disabled={!isDirty || uploadingAvatar}
              style={styles.saveBtn}
            />
          </View>

          {/* Account actions */}
          <View style={styles.actionsCard}>
            <Pressable style={styles.actionRow} onPress={handleLogout}>
              <Ionicons name="log-out-outline" size={20} color={colors.ink} />
              <Text style={styles.actionText}>Sign out</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.muted} style={styles.actionChevron} />
            </Pressable>

            <View style={styles.divider} />

            <Pressable
              style={styles.actionRow}
              onPress={handleDeleteAccount}
              disabled={isDeleting}
            >
              {isDeleting ? (
                <ActivityIndicator size="small" color={colors.critical} />
              ) : (
                <Ionicons name="trash-outline" size={20} color={colors.critical} />
              )}
              <Text style={[styles.actionText, styles.actionTextDanger]}>Delete account</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.critical} style={styles.actionChevron} />
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <Toast message={toast.message} variant={toast.variant} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.paper },
  flex: { flex: 1 },
  loadingCenter: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing[4],
    paddingTop: spacing[4],
    paddingBottom: spacing[2],
  },
  title: {
    fontFamily: 'SpaceGrotesk',
    fontWeight: '700',
    fontSize: 18,
    color: colors.ink,
    letterSpacing: -0.3,
  },
  scroll: { flex: 1 },
  scrollContent: {
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing[6],
    paddingBottom: spacing[10],
    alignItems: 'center',
  },
  avatarWrap: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: AVATAR_SIZE / 2,
    marginBottom: spacing[6],
    position: 'relative',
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
    backgroundColor: colors.irisTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: {
    fontFamily: 'SpaceGrotesk',
    fontWeight: '700',
    fontSize: 36,
    color: colors.iris,
  },
  avatarOverlay: {
    ...StyleSheet.absoluteFill,
    borderRadius: AVATAR_SIZE / 2,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarEditBadge: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.iris,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.paper,
  },
  card: {
    width: '100%',
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    padding: spacing[5],
    ...shadow.soft,
  },
  saveBtn: { marginTop: spacing[4] },
  actionsCard: {
    width: '100%',
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    marginTop: spacing[4],
    ...shadow.soft,
    overflow: 'hidden',
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing[4],
    paddingHorizontal: spacing[5],
    gap: spacing[3],
  },
  actionText: {
    flex: 1,
    fontFamily: 'HankenGrotesk-SemiBold',
    fontSize: 15,
    color: colors.ink,
  },
  actionTextDanger: { color: colors.critical },
  actionChevron: { marginLeft: 'auto' },
  divider: {
    height: 1,
    backgroundColor: colors.hairline,
    marginLeft: spacing[5],
  },
});
