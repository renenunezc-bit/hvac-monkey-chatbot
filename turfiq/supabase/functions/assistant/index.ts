import { ACCURACY, ask } from '../_shared/claude.ts'
import { Fail, requireMember, serve } from '../_shared/web.ts'
serve(async (req) => {
  await requireMember(req, true)
  const { messages, context, units } = await req.json()
  const ok = Array.isArray(messages) && messages.length > 0 && messages.length <= 9 && messages.every((x) => ['user', 'assistant'].includes(x?.role) && typeof x.content === 'string' && x.content.length <= 6000) && messages.at(-1).role === 'user'
  const facts = JSON.stringify(context ?? {})
  if (!ok || facts.length > 200_000) throw new Fail('That question is too long.')
  const text = await ask({ effort: 'medium', max: 8000, system: `${ACCURACY}\n- Answer first in one or two sentences, then at most five short supporting lines. Plain text only, no markdown.\n- Use ${units === 'metric' ? 'metric' : 'US'} units.\n- TurfIQ already calculated todayRecommendation. Explain it; do not replace its numbers with your own.\n\n<field_data>${facts}</field_data>`, messages })
  return { text }
})
