import * as ImageManipulator from 'expo-image-manipulator';
import { supabase } from './supabase';

const MAX_DIMENSION = 1600;
const COMPRESS_QUALITY = 0.75;

async function xhrUpload(uri: string, sig: Record<string, string | number>): Promise<any> {
  const form = new FormData();
  form.append('file', { uri, type: 'image/jpeg', name: 'photo.jpg' } as any);
  form.append('api_key', String(sig.apiKey));
  form.append('timestamp', String(sig.timestamp));
  form.append('signature', String(sig.signature));
  form.append('folder', String(sig.folder));
  form.append('public_id', String(sig.publicId));

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `https://api.cloudinary.com/v1_1/${sig.cloudName}/image/upload`);
    xhr.timeout = 60_000;
    xhr.onload = () => {
      try {
        const json = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300) resolve(json);
        else reject(new Error(json?.error?.message ?? `Cloudinary ${xhr.status}`));
      } catch {
        reject(new Error('Invalid Cloudinary response'));
      }
    };
    xhr.onerror = () => reject(new Error('Network error during upload'));
    xhr.ontimeout = () => reject(new Error('Upload timed out'));
    xhr.send(form);
  });
}

export async function uploadGuestPhoto(uri: string, eventId: string) {
  const compressed = await ImageManipulator.manipulateAsync(
    uri,
    [{ resize: { width: MAX_DIMENSION } }],
    { compress: COMPRESS_QUALITY, format: ImageManipulator.SaveFormat.JPEG }
  );

  const { data: sig, error } = await supabase.functions.invoke('request-upload', {
    body: { eventId },
  });

  if (error) {
    // Extract actual error code from response body (FunctionsHttpError has .context)
    let detail = error.message;
    try {
      const body = await (error as any).context?.json?.();
      if (body?.error) detail = body.error;
    } catch { /* ignore parse failure */ }
    throw new Error(detail);
  }

  if (sig?.error) throw new Error(sig.error);

  return xhrUpload(compressed.uri, sig);
}

export async function uploadCoverPhoto(uri: string) {
  const compressed = await ImageManipulator.manipulateAsync(
    uri,
    [{ resize: { width: 1200 } }],
    { compress: 0.85, format: ImageManipulator.SaveFormat.JPEG }
  );

  const { data: { session } } = await supabase.auth.getSession();
  const { data: sig, error } = await supabase.functions.invoke('request-cover-upload', {
    headers: { Authorization: `Bearer ${session?.access_token}` },
    body: {},
  });
  if (error) throw new Error(`Cover upload error: ${error.message}`);
  if (sig?.error) throw new Error(sig.error);

  return xhrUpload(compressed.uri, sig);
}
