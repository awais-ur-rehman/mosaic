import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Cloudinary signature = SHA1(sorted_params_string + api_secret)
// NOT an HMAC — just a plain hash of the concatenated string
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
    const { eventId, deviceToken } = await req.json();
    if (!eventId || !deviceToken) {
      return new Response(JSON.stringify({ error: 'Missing eventId or deviceToken' }), {
        status: 400,
        headers: { ...CORS, 'Content-Type': 'application/json' },
      });
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    const { data: guest } = await supabase
      .from('guests')
      .select('id, photo_count, event_id')
      .eq('event_id', eventId)
      .eq('device_token', deviceToken)
      .single();

    if (!guest) {
      return new Response(JSON.stringify({ error: 'NOT_A_PARTICIPANT' }), {
        status: 403,
        headers: { ...CORS, 'Content-Type': 'application/json' },
      });
    }

    if (guest.photo_count >= 20) {
      return new Response(JSON.stringify({ error: 'QUOTA_EXCEEDED' }), {
        status: 403,
        headers: { ...CORS, 'Content-Type': 'application/json' },
      });
    }

    const { data: event } = await supabase
      .from('events')
      .select('upload_close_at')
      .eq('id', eventId)
      .single();

    if (!event || new Date() >= new Date(event.upload_close_at)) {
      return new Response(JSON.stringify({ error: 'UPLOADS_CLOSED' }), {
        status: 403,
        headers: { ...CORS, 'Content-Type': 'application/json' },
      });
    }

    const cloudName = Deno.env.get('CLOUDINARY_CLOUD_NAME')!;
    const apiKey = Deno.env.get('CLOUDINARY_API_KEY')!;
    const apiSecret = Deno.env.get('CLOUDINARY_API_SECRET')!;

    const timestamp = Math.floor(Date.now() / 1000);
    const publicId = crypto.randomUUID();
    const folder = `mosaic/events/${eventId}/${guest.id}`;

    // Params alphabetically sorted: folder < public_id < timestamp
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
