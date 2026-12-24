import { createClient } from 'npm:@supabase/supabase-js@2'
export const cors = { 'Access-Control-Allow-Origin': Deno.env.get('APP_ORIGIN') ?? '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }
export const json = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status, headers: { ...cors, 'content-type': 'application/json' } })
export const admin = () => createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
export class Fail extends Error { constructor(msg: string, public status = 400) { super(msg) } }
/** Confirms who is calling, that they belong to an organization, and (for AI) that they are under the daily limit. */
export async function requireMember(req: Request, ai = false) {
  const db = admin(), { data } = await db.auth.getUser((req.headers.get('authorization') ?? '').replace(/^Bearer /i, ''))
  if (!data.user) throw new Fail('Sign in to use this feature.', 401)
  const { data: mem } = await db.from('members').select('role').eq('user_id', data.user.id).limit(1)
  if (!mem?.length) throw new Fail('Join or create an organization first.', 403)
  if (ai) { const { data: ok, error } = await db.rpc('count_ai', { uid: data.user.id, cap: Number(Deno.env.get('AI_DAILY_LIMIT') ?? 60) }); if (error) throw error; if (!ok) throw new Fail('You reached today’s AI limit. TurfIQ’s own answers still work.', 429) }
}
export function serve(run: (req: Request) => Promise<unknown>) {
  Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
    if (req.method !== 'POST') return json({ error: 'Use POST.' }, 405)
    try { return json(await run(req)) } catch (e) { if (e instanceof Fail) return json({ error: e.message }, e.status); console.error(e); return json({ error: 'The service had a problem. Try again in a minute.' }, 502) }
  })
}
