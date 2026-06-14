import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useMutation } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/auth';
import { colors, textStyles, spacing, radii, shadow } from '@/theme';
import { Button } from '@/components/ui/Button';
import { TextInput } from '@/components/ui/TextInput';
import { Toast } from '@/components/ui/Toast';
import { useToast } from '@/hooks/useToast';

export default function ProfileSetupScreen() {
  const { user } = useAuthStore();
  const [displayName, setDisplayName] = useState('');
  const { toast, error: toastError } = useToast();

  const { mutate: saveProfile, isPending } = useMutation({
    mutationFn: async () => {
      if (!displayName.trim()) throw new Error('Enter your name');
      if (!user) throw new Error('Not signed in');

      const { error } = await supabase
        .from('profiles')
        .update({ display_name: displayName.trim() })
        .eq('id', user.id);

      if (error) throw error;
    },
    onSuccess: () => router.replace('/(host)'),
    onError: (err: Error) => toastError(err.message),
  });

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={styles.content}>
          <View style={styles.iconWrap}>
            <Text style={styles.icon}>👋</Text>
          </View>

          <Text style={styles.headline}>What's your name?</Text>
          <Text style={styles.sub}>
            Guests and hosts will see this name on your photos.
          </Text>

          <View style={styles.card}>
            <TextInput
              label="Your name"
              value={displayName}
              onChangeText={setDisplayName}
              placeholder="e.g. Priya"
              autoFocus
              autoCorrect={false}
            />
            <Button
              label="Continue"
              onPress={() => saveProfile()}
              loading={isPending}
              style={styles.btn}
            />
          </View>
        </View>
      </KeyboardAvoidingView>

      <Toast message={toast.message} variant={toast.variant} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.paper },
  flex: { flex: 1 },
  content: {
    flex: 1,
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing[14],
  },
  iconWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.irisTint,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing[5],
  },
  icon: { fontSize: 28 },
  headline: {
    fontFamily: 'SpaceGrotesk',
    fontWeight: '700',
    fontSize: 30,
    color: colors.ink,
    letterSpacing: -1,
    lineHeight: 34,
  },
  sub: {
    ...textStyles.body,
    color: colors.muted,
    marginTop: spacing[2],
    marginBottom: spacing[5],
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    padding: spacing[5],
    ...shadow.soft,
  },
  btn: { marginTop: spacing[4] },
});
