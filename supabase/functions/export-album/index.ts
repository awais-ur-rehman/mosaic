import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { createHmac } from 'https://deno.land/std@0.177.0/node/crypto.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: CORS });

    const { eventId } = await req.json();

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    const { data: { user } } = await supabase.auth.getUser(authHeader.replace('Bearer ', ''));
    if (!user) return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: CORS });

    const { data: event } = await supabase
      .from('events')
      .select('id, host_id, name, upload_close_at')
      .eq('id', eventId)
      .single();

    if (!event || event.host_id !== user.id) {
      return new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403, headers: CORS });
    }

    if (new Date() < new Date(event.upload_close_at)) {
      return new Response(JSON.stringify({ error: 'Album not yet revealed' }), { status: 403, headers: CORS });
    }

    const cloudName = Deno.env.get('CLOUDINARY_CLOUD_NAME')!;
    const apiKey = Deno.env.get('CLOUDINARY_API_KEY')!;
    const apiSecret = Deno.env.get('CLOUDINARY_API_SECRET')!;

    const timestamp = Math.floor(Date.now() / 1000);
    const prefix = `mosaic/events/${eventId}/`;
    const paramsToSign = `mode=create&prefixes=${prefix}&timestamp=${timestamp}&type=authenticated`;
    const signature = createHmac('sha256', apiSecret).update(paramsToSign).digest('hex');

    const formData = new FormData();
    formData.append('api_key', apiKey);
    formData.append('timestamp', String(timestamp));
    formData.append('signature', signature);
    formData.append('prefixes', prefix);
    formData.append('mode', 'create');
    formData.append('type', 'authenticated');
    formData.append('target_format', 'zip');
    formData.append('target_public_id', `mosaic-${eventId}`);

    const cloudinaryRes = await fetch(
      `https://api.cloudinary.com/v1_1/${cloudName}/image/generate_archive`,
      { method: 'POST', body: formData }
    );

    if (!cloudinaryRes.ok) throw new Error('Cloudinary archive generation failed');
    const archiveData = await cloudinaryRes.json();

    return new Response(
      JSON.stringify({ downloadUrl: archiveData.secure_url }),
      { headers: { ...CORS, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...CORS, 'Content-Type': 'application/json' },
    });
  }
});
