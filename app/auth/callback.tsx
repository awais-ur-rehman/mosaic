import { useEffect } from 'react';
import { View, ActivityIndicator } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as Linking from 'expo-linking';
import { supabase } from '@/lib/supabase';
import { colors } from '@/theme';

export default function AuthCallback() {
  useEffect(() => {
    // Supabase puts tokens in the URL hash fragment — parse from the full URL
    Linking.getInitialURL().then((url) => {
      if (!url) {
        router.replace('/(host)');
        return;
      }

      // Extract hash fragment params
      const hash = url.includes('#') ? url.split('#')[1] : url.split('?')[1] ?? '';
      const params = Object.fromEntries(new URLSearchParams(hash));

      const { access_token, refresh_token, error_description } = params;

      if (error_description) {
        router.replace('/(auth)/sign-in');
        return;
      }

      if (access_token && refresh_token) {
        supabase.auth.setSession({ access_token, refresh_token }).then(() => {
          router.replace('/(host)');
        });
        return;
      }

      router.replace('/(host)');
    });
  }, []);

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.paper }}>
      <ActivityIndicator color={colors.iris} size="large" />
    </View>
  );
}
