import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

serve(async (req) => {
  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    const { data: events } = await supabase
      .from('events')
      .select('id, name')
      .lte('upload_close_at', new Date().toISOString())
      .is('reveal_notified_at', null);

    if (!events?.length) {
      return new Response(JSON.stringify({ notified: 0 }), { status: 200 });
    }

    let totalNotified = 0;

    for (const event of events) {
      const { data: tokens } = await supabase
        .from('push_tokens')
        .select('expo_token')
        .or(`guest_id.in.(select id from guests where event_id.eq.${event.id}),host_id.in.(select host_id from events where id.eq.${event.id})`);

      const expoTokens = (tokens ?? []).map((t: any) => t.expo_token);

      if (expoTokens.length > 0) {
        const messages = expoTokens.map((token: string) => ({
          to: token,
          title: 'Your Mosaic album is ready 🎉',
          body: `${event.name}'s album is open.`,
          data: { eventId: event.id },
        }));

        const chunks: typeof messages[] = [];
        for (let i = 0; i < messages.length; i += 100) {
          chunks.push(messages.slice(i, i + 100));
        }

        for (const chunk of chunks) {
          await fetch(EXPO_PUSH_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify(chunk),
          });
        }
      }

      await supabase
        .from('events')
        .update({ reveal_notified_at: new Date().toISOString() })
        .eq('id', event.id);

      totalNotified++;
    }

    return new Response(JSON.stringify({ notified: totalNotified }), { status: 200 });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), { status: 500 });
  }
});
