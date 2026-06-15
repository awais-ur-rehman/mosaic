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

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'NOT_AUTHENTICATED' }), { status: 401, headers: CORS });
    }

    const { eventId } = await req.json();
    if (!eventId) {
      return new Response(JSON.stringify({ error: 'Missing eventId' }), { status: 400, headers: CORS });
    }

    // Single user-context client — JWT forwarded directly, auth.uid() correct in RLS
    const client = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } }
    );

    // Verify user from JWT
    const { data: { user }, error: authError } = await client.auth.getUser();
    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'NOT_AUTHENTICATED' }), { status: 401, headers: CORS });
    }

    // Guest lookup — guests_self_read RLS filters to current user automatically
    const { data: guest } = await client
      .from('guests')
      .select('id, photo_count')
      .eq('event_id', eventId)
      .maybeSingle();

    if (!guest) {
      return new Response(JSON.stringify({ error: 'NOT_A_PARTICIPANT' }), { status: 403, headers: CORS });
    }

    if (guest.photo_count >= 20) {
      return new Response(JSON.stringify({ error: 'QUOTA_EXCEEDED' }), { status: 403, headers: CORS });
    }

    // Event lookup — events_guest_read RLS allows guests to read their events
    const { data: event } = await client
      .from('events')
      .select('upload_close_at')
      .eq('id', eventId)
      .maybeSingle();

    if (!event) {
      return new Response(JSON.stringify({ error: 'EVENT_NOT_FOUND' }), { status: 404, headers: CORS });
    }

    if (new Date() >= new Date(event.upload_close_at)) {
      return new Response(JSON.stringify({ error: 'UPLOADS_CLOSED' }), { status: 403, headers: CORS });
    }

    const cloudName = Deno.env.get('CLOUDINARY_CLOUD_NAME')!;
    const apiKey = Deno.env.get('CLOUDINARY_API_KEY')!;
    const apiSecret = Deno.env.get('CLOUDINARY_API_SECRET')!;

    const timestamp = Math.floor(Date.now() / 1000);
    const publicId = crypto.randomUUID();
    const folder = `mosaic/events/${eventId}/${guest.id}`;

    const paramsToSign = `folder=${folder}&public_id=${publicId}&timestamp=${timestamp}`;
    const signature = await cloudinarySign(paramsToSign, apiSecret);

    return new Response(
      JSON.stringify({ cloudName, apiKey, timestamp, signature, folder, publicId }),
      { headers: { ...CORS, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...CORS, 'Content-Type': 'application/json' },
    });
  }
});
