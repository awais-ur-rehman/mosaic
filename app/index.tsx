import { Redirect } from 'expo-router';
import { useAuthStore } from '@/store/auth';
import { View, ActivityIndicator } from 'react-native';
import { colors } from '@/theme';

export default function Index() {
  const { initialized, session } = useAuthStore();

  if (!initialized) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.paper }}>
        <ActivityIndicator color={colors.iris} />
      </View>
    );
  }

  if (session) {
    return <Redirect href="/(host)" />;
  }

  return <Redirect href="/(host)" />;
}
