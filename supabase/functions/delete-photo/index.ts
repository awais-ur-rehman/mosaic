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
  const paramsToSign = `public_id=${publicId}&timestamp=${timestamp}&type=authenticated`;
  const signature = await cloudinarySign(paramsToSign, apiSecret);

  const form = new FormData();
  form.append('public_id', publicId);
  form.append('timestamp', String(timestamp));
  form.append('api_key', apiKey);
  form.append('signature', signature);
  form.append('type', 'authenticated');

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

    const body = await req.json();
    const { photoId } = body;

    if (!photoId) {
      return new Response(JSON.stringify({ error: 'Missing photoId' }), { status: 400, headers: CORS });
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    const cloudName = Deno.env.get('CLOUDINARY_CLOUD_NAME')!;
    const apiKey = Deno.env.get('CLOUDINARY_API_KEY')!;
    const apiSecret = Deno.env.get('CLOUDINARY_API_SECRET')!;

    // Verify JWT
    const { data: { user }, error: authError } = await supabase.auth.getUser(
      authHeader.replace('Bearer ', '')
    );
    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'NOT_AUTHENTICATED' }), { status: 401, headers: CORS });
    }

    // Fetch photo
    const { data: photo, error: photoErr } = await supabase
      .from('photos')
      .select('id, public_id, guest_id, event_id')
      .eq('id', photoId)
      .single();

    if (photoErr || !photo) {
      return new Response(JSON.stringify({ error: 'Photo not found' }), { status: 404, headers: CORS });
    }

    let authorized = false;

    // Host path: user owns the event
    const { data: event } = await supabase
      .from('events')
      .select('host_id, upload_close_at')
      .eq('id', photo.event_id)
      .single();

    if (event?.host_id === user.id) {
      authorized = true;
    } else {
      // Guest path: user owns the guest record that uploaded this photo
      const { data: guest } = await supabase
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

    await destroyCloudinaryAsset(photo.public_id, cloudName, apiKey, apiSecret);

    const { error: delErr } = await supabase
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
