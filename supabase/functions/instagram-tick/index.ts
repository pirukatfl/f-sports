// Termina as publicações que ficaram abertas (a pessoa fechou o app). O banco chama a cada minuto, só quando há
// alguma (supabase/scripts/agendar-instagram.sql).
// Publicar sem a conferência de JWT (quem chama prova com o segredo):  supabase functions deploy instagram-tick --no-verify-jwt
// Segredo: IG_TICK_SECRET.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { runPost, type Db, type Row } from '../_shared/run.ts';

const env = (name: string) => Deno.env.get(name) ?? '';

Deno.serve(async (req: Request) => {
  const secret = env('IG_TICK_SECRET');
  if (!secret || req.headers.get('x-instagram-secret') !== secret) return new Response('não autorizado', { status: 401 });
  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
  const claimed = await db.rpc('ig_claim_due', { p_limit: 10 });
  if (claimed.error) return Response.json({ error: 'banco' }, { status: 500 });
  const rows = (claimed.data ?? []) as Row[];
  // Um que falha não derruba os outros; a vez dele vence sozinha.
  const done = await Promise.allSettled(rows.map((row) => runPost(db as unknown as Db, row, fetch)));
  return Response.json({ claimed: rows.length, failed: done.filter((d) => d.status === 'rejected').length });
});
