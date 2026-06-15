import { useEffect } from 'react';
import { LogBox } from 'react-native';
import { Stack } from 'expo-router';

// Known expo-router SDK 56 + React 19 race — dev-only warning, no prod impact
LogBox.ignoreLogs([
  "Can't perform a React state update on a component that hasn't mounted yet",
]);
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { QueryClientProvider } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as Linking from 'expo-linking';
import { queryClient } from '@/lib/query-client';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/auth';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const { setSession, setInitialized } = useAuthStore();

  const [fontsLoaded] = useFonts({
    SpaceGrotesk: require('../assets/fonts/SpaceGrotesk-Bold.ttf'),
    'SpaceGrotesk-SemiBold': require('../assets/fonts/SpaceGrotesk-SemiBold.ttf'),
    'SpaceGrotesk-Medium': require('../assets/fonts/SpaceGrotesk-Medium.ttf'),
    HankenGrotesk: require('../assets/fonts/HankenGrotesk-Regular.ttf'),
    'HankenGrotesk-Medium': require('../assets/fonts/HankenGrotesk-Medium.ttf'),
    'HankenGrotesk-SemiBold': require('../assets/fonts/HankenGrotesk-SemiBold.ttf'),
    'HankenGrotesk-Bold': require('../assets/fonts/HankenGrotesk-Bold.ttf'),
  });

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setInitialized();
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
    });

    const linkSub = Linking.addEventListener('url', ({ url }) => {
      const parsed = Linking.parse(url);
      const params = parsed.queryParams ?? {};
      const access_token = params['access_token'] as string | undefined;
      const refresh_token = params['refresh_token'] as string | undefined;
      if (access_token && refresh_token) {
        supabase.auth.setSession({ access_token, refresh_token });
      }
    });

    return () => {
      subscription.unsubscribe();
      linkSub.remove();
    };
  }, []);

  useEffect(() => {
    if (fontsLoaded) SplashScreen.hideAsync();
  }, [fontsLoaded]);

  // Always render Stack so expo-router navigator mounts immediately.
  // Splash screen (preventAutoHideAsync) covers UI until fonts + auth are ready.
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <StatusBar style="auto" />
        <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }} />
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
