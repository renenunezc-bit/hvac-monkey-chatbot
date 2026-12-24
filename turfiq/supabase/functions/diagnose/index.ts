import { ACCURACY, ask } from '../_shared/claude.ts'
import { Fail, requireMember, serve } from '../_shared/web.ts'
const list = { type: 'array', items: { type: 'string' } }, obj = (properties: Record<string, unknown>) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false })
const schema = obj({
  image_quality: { type: 'string', description: 'One sentence: is the photo clear enough, and what is visible?' },
  causes: { type: 'array', description: 'Up to four possible causes, most likely first. Empty if the photo does not show turf.', items: obj({ name: { type: 'string' }, confidence: { type: 'string', enum: ['low', 'medium', 'high'] }, evidence: { type: 'string', description: 'What in the photo or field data points to this' }, corrective_actions: list, recovery_time: { type: 'string' } }) },
  questions: list, inspection_steps: list, prevention: list, needs_testing: { type: 'boolean' },
})
serve(async (req) => {
  await requireMember(req, true)
  const { image, note, symptoms, context } = await req.json()
  if (typeof image !== 'string' || image.length < 100 || image.length > 6_000_000) throw new Fail('Send one photo under 4 MB.')
  const text = await ask({ effort: 'medium', max: 10000, schema, system: `${ACCURACY}\n- Review the turf photo for nutrient, water, drainage, compaction, disease, insect, weed, fertilizer burn, dormancy, germination and sprinkler coverage problems.\n- Use "high" confidence only when the photo and the field data both clearly support it. Many causes look alike in a photo.\n- Do not name a pesticide product.`,
    messages: [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: image } }, { type: 'text', text: `Staff note: ${String(note ?? '').slice(0, 1000) || 'none'}\nSymptoms ticked: ${(Array.isArray(symptoms) ? symptoms : []).join('; ').slice(0, 2000) || 'none'}\n<field_data>${JSON.stringify(context ?? {}).slice(0, 60_000)}</field_data>` }] }] })
  return JSON.parse(text)
})
