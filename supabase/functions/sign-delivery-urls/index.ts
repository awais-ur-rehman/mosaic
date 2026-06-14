import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { createHmac } from 'https://deno.land/std@0.177.0/node/crypto.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function signCloudinaryUrl(publicId: string, apiSecret: string, cloudName: string, transforms: string): string {
  const expiry = Math.floor(Date.now() / 1000) + 3600;
  const toSign = `${transforms}/${publicId}${expiry}${apiSecret}`;
  const sig = createHmac('sha256', apiSecret).update(toSign).digest('hex').slice(0, 8);
  return `https://res.cloudinary.com/${cloudName}/image/authenticated/s--${sig}--/e_${expiry}/${transforms}/${publicId}`;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'NOT_AUTHENTICATED' }), { status: 401, headers: CORS });
    }

    const { eventId, after, limit = 50 } = await req.json();

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    // Verify JWT
    const { data: { user }, error: authError } = await supabase.auth.getUser(
      authHeader.replace('Bearer ', '')
    );
    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'NOT_AUTHENTICATED' }), { status: 401, headers: CORS });
    }

    const { data: rows, error } = await supabase.rpc('list_album_photos', {
      p_event_id: eventId,
      p_after: after ?? null,
      p_limit: Math.min(limit, 100),
    });

    if (error) throw error;

    const cloudName = Deno.env.get('CLOUDINARY_CLOUD_NAME')!;
    const apiSecret = Deno.env.get('CLOUDINARY_API_SECRET')!;

    const guestIds = [...new Set((rows as any[]).map((r: any) => r.guest_id))];
    const { data: guests } = await supabase
      .from('guests')
      .select('id, display_name')
      .in('id', guestIds);

    const guestMap = Object.fromEntries((guests ?? []).map((g: any) => [g.id, g.display_name]));

    const photos = (rows as any[]).map((row: any) => ({
      id: row.id,
      url: signCloudinaryUrl(row.public_id, apiSecret, cloudName, 'c_fill,w_300,h_300,g_auto,f_auto,q_auto'),
      guestName: guestMap[row.guest_id] ?? 'Guest',
      createdAt: row.created_at,
    }));

    const nextCursor = rows.length === limit ? (rows as any[])[rows.length - 1].created_at : null;

    return new Response(
      JSON.stringify({ photos, nextCursor }),
      { headers: { ...CORS, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...CORS, 'Content-Type': 'application/json' },
    });
  }
});
