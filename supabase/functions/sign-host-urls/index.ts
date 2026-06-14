import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { createHmac } from 'https://deno.land/std@0.177.0/node/crypto.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function signUrl(publicId: string, apiSecret: string, cloudName: string, transforms: string): string {
  const expiry = Math.floor(Date.now() / 1000) + 3600;
  const toSign = `${transforms}/${publicId}${expiry}${apiSecret}`;
  const sig = createHmac('sha256', apiSecret).update(toSign).digest('hex').slice(0, 8);
  return `https://res.cloudinary.com/${cloudName}/image/authenticated/s--${sig}--/e_${expiry}/${transforms}/${publicId}`;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: CORS });

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    const { data: { user } } = await supabase.auth.getUser(authHeader.replace('Bearer ', ''));
    if (!user) return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: CORS });

    const { eventId, after, limit = 50 } = await req.json();

    // Verify host owns event
    const { data: event } = await supabase
      .from('events')
      .select('id, host_id')
      .eq('id', eventId)
      .eq('host_id', user.id)
      .single();

    if (!event) return new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403, headers: CORS });

    const { data: photos } = await supabase
      .from('photos')
      .select('id, public_id, guest_id, created_at')
      .eq('event_id', eventId)
      .order('created_at', { ascending: true })
      .gt('created_at', after ?? '1970-01-01')
      .limit(Math.min(limit, 100));

    const guestIds = [...new Set((photos ?? []).map((p: any) => p.guest_id))];
    const { data: guests } = await supabase
      .from('guests')
      .select('id, display_name')
      .in('id', guestIds);

    const guestMap = Object.fromEntries((guests ?? []).map((g: any) => [g.id, g.display_name]));

    const cloudName = Deno.env.get('CLOUDINARY_CLOUD_NAME')!;
    const apiSecret = Deno.env.get('CLOUDINARY_API_SECRET')!;

    const result = (photos ?? []).map((p: any) => ({
      id: p.id,
      url: signUrl(p.public_id, apiSecret, cloudName, 'c_fill,w_300,h_300,g_auto,f_auto,q_auto'),
      fullUrl: signUrl(p.public_id, apiSecret, cloudName, 'w_1600,f_auto,q_auto'),
      guestName: guestMap[p.guest_id] ?? 'Guest',
      createdAt: p.created_at,
    }));

    const nextCursor = result.length === limit ? result[result.length - 1].createdAt : null;

    return new Response(JSON.stringify({ photos: result, nextCursor }), {
      headers: { ...CORS, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), { status: 500, headers: CORS });
  }
});
