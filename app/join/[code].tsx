import { useLocalSearchParams, router } from 'expo-router';
import { useEffect } from 'react';

// Deep link handler: mosaic://join/sd24ab → guest join screen
export default function JoinDeepLink() {
  const { code } = useLocalSearchParams<{ code: string }>();

  useEffect(() => {
    if (code) {
      router.replace({ pathname: '/(guest)/join', params: { code } });
    } else {
      router.replace('/(guest)/join');
    }
  }, [code]);

  return null;
}
