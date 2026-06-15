import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

async function cloudinarySign(paramsToSign: string, apiSecret: string): Promise<string> {
  const data = new TextEncoder().encode(paramsToSign + apiSecret);
  const hashBuffer = await crypto.subtle.digest('SHA-1', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function destroyCloudinaryAsset(publicId: string, cloudName: string, apiKey: string, apiSecret: string) {
  const timestamp = Math.floor(Date.now() / 1000);
  const paramsToSign = `public_id=${publicId}&timestamp=${timestamp}`;
  const signature = await cloudinarySign(paramsToSign, apiSecret);

  const form = new FormData();
  form.append('public_id', publicId);
  form.append('timestamp', String(timestamp));
  form.append('api_key', apiKey);
  form.append('signature', signature);

  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${cloudName}/image/destroy`,
    { method: 'POST', body: form }
  );
  return res.json();
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'NOT_AUTHENTICATED' }), { status: 401, headers: CORS });
    }

    const { photoId } = await req.json();
    if (!photoId) {
      return new Response(JSON.stringify({ error: 'Missing photoId' }), { status: 400, headers: CORS });
    }

    // User-context client for auth check
    const userClient = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } }
    );

    // Admin client for writes + reads that bypass RLS
    const adminClient = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'NOT_AUTHENTICATED' }), { status: 401, headers: CORS });
    }

    // Fetch photo via admin (always readable)
    const { data: photo } = await adminClient
      .from('photos')
      .select('id, public_id, guest_id, event_id')
      .eq('id', photoId)
      .single();

    if (!photo) {
      return new Response(JSON.stringify({ error: 'Photo not found' }), { status: 404, headers: CORS });
    }

    const { data: event } = await adminClient
      .from('events')
      .select('host_id, upload_close_at')
      .eq('id', photo.event_id)
      .single();

    let authorized = false;

    if (event?.host_id === user.id) {
      // Host can delete any photo from their event
      authorized = true;
    } else {
      // Guest can only delete own photo while window is open
      const { data: guest } = await adminClient
        .from('guests')
        .select('id')
        .eq('id', photo.guest_id)
        .eq('user_id', user.id)
        .single();

      authorized = !!guest && !!event && new Date() < new Date(event.upload_close_at);
    }

    if (!authorized) {
      return new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403, headers: CORS });
    }

    const cloudName = Deno.env.get('CLOUDINARY_CLOUD_NAME')!;
    const apiKey = Deno.env.get('CLOUDINARY_API_KEY')!;
    const apiSecret = Deno.env.get('CLOUDINARY_API_SECRET')!;

    await destroyCloudinaryAsset(photo.public_id, cloudName, apiKey, apiSecret);

    const { error: delErr } = await adminClient
      .from('photos')
      .delete()
      .eq('id', photoId);

    if (delErr) throw delErr;

    return new Response(JSON.stringify({ ok: true }), {
      headers: { ...CORS, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...CORS, 'Content-Type': 'application/json' },
    });
  }
});
