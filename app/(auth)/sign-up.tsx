import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  Pressable,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useMutation } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { colors, textStyles, spacing, radii, shadow } from '@/theme';
import { Button } from '@/components/ui/Button';
import { TextInput } from '@/components/ui/TextInput';
import { Toast } from '@/components/ui/Toast';
import { useToast } from '@/hooks/useToast';
import { Ionicons } from '@expo/vector-icons';
import { IconButton } from '@/components/ui/IconButton';

export default function SignUpScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { toast, error: toastError } = useToast();

  const { mutate: signUp, isPending } = useMutation({
    mutationFn: async () => {
      if (!email.trim()) throw new Error('Enter your email');
      if (password.length < 6) throw new Error('Password must be at least 6 characters');

      const { data, error } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
      });
      if (error) throw error;
      // Email confirmation is ON — session will be null until confirmed
      if (!data.session) throw new Error('Check your inbox to confirm your email, then sign in.');
    },
    onSuccess: () => router.replace('/(auth)/profile-setup'),
    onError: (err: Error) => toastError(err.message),
  });

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={styles.topBar}>
          <IconButton onPress={() => router.back()} size={40}>
            <Ionicons name="chevron-back" size={20} color={colors.ink} />
          </IconButton>
        </View>

        <View style={styles.content}>
          <Text style={styles.headline}>Create account</Text>
          <Text style={styles.sub}>Host events or join as a guest — one account for both.</Text>

          <View style={styles.card}>
            <TextInput
              label="Email"
              value={email}
              onChangeText={setEmail}
              placeholder="you@example.com"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoFocus
            />
            <TextInput
              label="Password"
              value={password}
              onChangeText={setPassword}
              placeholder="At least 6 characters"
              secureTextEntry
              style={styles.fieldGap}
            />
            <Button
              label="Create account"
              onPress={() => signUp()}
              loading={isPending}
              style={styles.btn}
            />
          </View>

          <View style={styles.footer}>
            <Text style={styles.footerText}>Already have an account?</Text>
            <Pressable onPress={() => router.replace('/(auth)/sign-in')}>
              <Text style={styles.footerLink}> Sign in</Text>
            </Pressable>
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
  topBar: {
    paddingHorizontal: spacing[4],
    paddingTop: spacing[4],
    paddingBottom: spacing[2],
  },
  content: {
    flex: 1,
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing[6],
  },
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
  fieldGap: { marginTop: spacing[4] },
  btn: { marginTop: spacing[4] },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: spacing[5],
  },
  footerText: { ...textStyles.body, color: colors.muted },
  footerLink: {
    ...textStyles.body,
    color: colors.iris,
    fontFamily: 'HankenGrotesk-SemiBold',
  },
});
