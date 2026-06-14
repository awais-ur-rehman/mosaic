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
    onSuccess: () => router.replace('/(host)'),
    onError: (err: Error) => toastError(err.message),
  });

  const { mutate: sendMagicLink, isPending: isSending } = useMutation({
    mutationFn: async () => {
      if (!email.trim()) throw new Error('Enter your email');
      const { error } = await supabase.auth.signInWithOtp({
        email: email.trim().toLowerCase(),
        options: {
          shouldCreateUser: true,
          emailRedirectTo: 'mosaic://auth/callback',
        },
      });
      if (error) throw error;
    },
    onSuccess: () => setSent(true),
    onError: (err: Error) => {
      const msg = err.message.includes('rate limit')
        ? 'Too many emails sent. Wait a few minutes or switch to password sign-in.'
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
            {'\n\n'}Open it on this device in Gmail to sign in.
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
        <View style={styles.content}>
          <Text style={styles.wordmark}>Mosaic</Text>
          <Text style={styles.headline}>Sign in to host</Text>
          <Text style={styles.sub}>Create and manage your wedding album.</Text>

          {/* Mode toggle */}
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

            {mode === 'password' && (
              <Text style={styles.hint}>
                Create your account in Supabase dashboard → Authentication → Users → Add user.
              </Text>
            )}
            {mode === 'magic' && (
              <Text style={styles.hint}>Open the link on this device in Gmail.</Text>
            )}
          </View>

          <View style={styles.divider}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>or</Text>
            <View style={styles.dividerLine} />
          </View>

          <Button
            label="Continue as guest"
            variant="secondary"
            onPress={() => router.push('/(guest)/join')}
          />
          <Text style={styles.guestHint}>Join someone else's event without an account.</Text>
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
  wordmark: {
    fontFamily: 'SpaceGrotesk',
    fontWeight: '700',
    fontSize: 25,
    color: colors.ink,
    letterSpacing: -0.7,
    marginBottom: spacing[8],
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
    lineHeight: 18,
  },
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    marginVertical: spacing[5],
  },
  dividerLine: { flex: 1, height: 1, backgroundColor: colors.hairline },
  dividerText: { ...textStyles.caption, color: colors.muted },
  guestHint: {
    ...textStyles.caption,
    color: colors.muted,
    textAlign: 'center',
    marginTop: spacing[3],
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
