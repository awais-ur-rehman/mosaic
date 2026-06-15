import { useLocalSearchParams, Redirect } from 'expo-router';

// Deep link handler: mosaic://join/sd24ab → guest join screen
export default function JoinDeepLink() {
  const { code } = useLocalSearchParams<{ code: string }>();

  if (code) {
    return <Redirect href={{ pathname: '/(guest)/join', params: { code } }} />;
  }
  return <Redirect href="/(guest)/join" />;
}
