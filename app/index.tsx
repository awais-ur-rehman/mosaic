import { useEffect, useState } from 'react';
import { Redirect } from 'expo-router';
import { View, ActivityIndicator } from 'react-native';
import { useAuthStore } from '@/store/auth';
import { supabase } from '@/lib/supabase';
import { colors } from '@/theme';

export default function Index() {
  const { initialized, session } = useAuthStore();
  const [ready, setReady] = useState(false);
  const [hasProfile, setHasProfile] = useState(false);

  useEffect(() => {
    if (!initialized) return;

    if (!session) {
      setReady(true);
      return;
    }

    supabase
      .from('profiles')
      .select('display_name')
      .eq('id', session.user.id)
      .single()
      .then(({ data }) => {
        setHasProfile(!!data?.display_name);
        setReady(true);
      });
  }, [initialized, session]);

  if (!initialized || !ready) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.paper }}>
        <ActivityIndicator color={colors.iris} />
      </View>
    );
  }

  if (!session) return <Redirect href="/(auth)/welcome" />;
  if (!hasProfile) return <Redirect href="/(auth)/profile-setup" />;
  return <Redirect href="/(host)" />;
}
