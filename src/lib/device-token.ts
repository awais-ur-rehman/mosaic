import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';

const KEY = 'mosaic_device_token';

export async function getDeviceToken(): Promise<string> {
  const existing = await SecureStore.getItemAsync(KEY);
  if (existing) return existing;

  const token = Crypto.randomUUID();
  await SecureStore.setItemAsync(KEY, token);
  return token;
}
