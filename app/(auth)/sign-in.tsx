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
import { IconButton } from '@/components/ui/IconButton';
import { Ionicons } from '@expo/vector-icons';

type Mode = 'password' | 'magic';

export default function SignInScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<Mode>('password');
  const [sent, setSent] = useState(false);
  const { toast, success: toastSuccess, error: toastError } = useToast();

  const { mutate: signInWithPassword, isPending: isSigningIn } = useMutation({
    mutationFn: async () => {
      if (!email.trim()) throw new Error('Enter your email');
      if (!password.trim()) throw new Error('Enter your password');
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (error) throw error;
    },
    onSuccess: () => router.replace('/'),
    onError: (err: Error) => toastError(err.message),
  });

  const { mutate: sendMagicLink, isPending: isSending } = useMutation({
    mutationFn: async () => {
      if (!email.trim()) throw new Error('Enter your email');
      const { error } = await supabase.auth.signInWithOtp({
        email: email.trim().toLowerCase(),
        options: {
          shouldCreateUser: false,
          emailRedirectTo: 'mosaic://auth/callback',
        },
      });
      if (error) throw error;
    },
    onSuccess: () => setSent(true),
    onError: (err: Error) => {
      const msg = err.message.includes('rate limit')
        ? 'Too many emails sent. Wait a few minutes or switch to password.'
        : err.message;
      toastError(msg);
    },
  });

  if (sent) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.center}>
          <View style={styles.sentIcon}>
            <Text style={styles.sentEmoji}>✉</Text>
          </View>
          <Text style={styles.headline}>Check your email</Text>
          <Text style={styles.body}>
            We sent a magic link to{'\n'}
            <Text style={styles.emailHighlight}>{email}</Text>
            {'\n\n'}Open it on this device to sign in.
          </Text>
          <Button
            label="Use a different email"
            variant="secondary"
            onPress={() => setSent(false)}
            style={styles.backBtn}
          />
        </View>
        <Toast message={toast.message} variant={toast.variant} />
      </SafeAreaView>
    );
  }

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
          <Text style={styles.headline}>Welcome back</Text>
          <Text style={styles.sub}>Sign in to your Mosaic account.</Text>

          <View style={styles.modeRow}>
            <Pressable
              style={[styles.modeBtn, mode === 'password' && styles.modeBtnActive]}
              onPress={() => setMode('password')}
            >
              <Text style={[styles.modeBtnText, mode === 'password' && styles.modeBtnTextActive]}>
                Password
              </Text>
            </Pressable>
            <Pressable
              style={[styles.modeBtn, mode === 'magic' && styles.modeBtnActive]}
              onPress={() => setMode('magic')}
            >
              <Text style={[styles.modeBtnText, mode === 'magic' && styles.modeBtnTextActive]}>
                Magic link
              </Text>
            </Pressable>
          </View>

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

            {mode === 'password' && (
              <TextInput
                label="Password"
                value={password}
                onChangeText={setPassword}
                placeholder="••••••••"
                secureTextEntry
                style={styles.fieldGap}
              />
            )}

            <Button
              label={mode === 'password' ? 'Sign in' : 'Send magic link'}
              onPress={() => mode === 'password' ? signInWithPassword() : sendMagicLink()}
              loading={isSigningIn || isSending}
              style={styles.btn}
            />

            {mode === 'magic' && (
              <Text style={styles.hint}>Open the link on this device.</Text>
            )}
          </View>

          <View style={styles.footer}>
            <Text style={styles.footerText}>No account yet?</Text>
            <Pressable onPress={() => router.replace('/(auth)/sign-up')}>
              <Text style={styles.footerLink}> Create one</Text>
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
    paddingBottom: spacing[8],
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.gutter,
  },
  sentIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.irisTint,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing[5],
  },
  sentEmoji: { fontSize: 28 },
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
  modeRow: {
    flexDirection: 'row',
    backgroundColor: colors.hairline,
    borderRadius: radii.pill,
    padding: 3,
    marginBottom: spacing[4],
  },
  modeBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: radii.pill,
    alignItems: 'center',
  },
  modeBtnActive: { backgroundColor: colors.surface },
  modeBtnText: {
    fontFamily: 'HankenGrotesk-SemiBold',
    fontSize: 14,
    color: colors.muted,
  },
  modeBtnTextActive: { color: colors.ink },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    padding: spacing[5],
    ...shadow.soft,
  },
  fieldGap: { marginTop: spacing[4] },
  btn: { marginTop: spacing[4] },
  hint: {
    ...textStyles.caption,
    color: colors.muted,
    textAlign: 'center',
    marginTop: spacing[3],
  },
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
  backBtn: { marginTop: spacing[6], width: '100%' },
  body: {
    ...textStyles.body,
    color: colors.muted,
    textAlign: 'center',
    marginTop: spacing[3],
    lineHeight: 24,
  },
  emailHighlight: {
    fontFamily: 'HankenGrotesk-SemiBold',
    color: colors.ink,
  },
});
