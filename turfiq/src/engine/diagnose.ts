/** Guided symptom check used without an AI key, and as follow-up questions after a photo check. */
export type Cause = 'nitrogen' | 'iron' | 'drought' | 'overwater' | 'drainage' | 'compaction' | 'fungus' | 'insects' | 'weeds' | 'burn' | 'dormancy' | 'uneven' | 'coverage'
export const CAUSES: Record<Cause, { name: string; inspect: string; fix: string; recovery: string; prevent: string }> = {
  nitrogen: { name: 'Nitrogen deficiency', inspect: 'Older, lower leaves yellow first and growth is slow. Compare with a test strip fed 0.5 lb N per 1,000 sq ft.', fix: 'Feed 0.5 to 0.75 lb N per 1,000 sq ft if grass is growing and soil is warm enough.', recovery: '1 to 2 weeks', prevent: 'Follow a yearly nitrogen plan and leave clippings.' },
  iron: { name: 'Iron deficiency', inspect: 'Newest leaves are yellow with green veins while growth is normal. Check soil pH.', fix: 'Apply chelated iron at the label rate. Test pH before adding nitrogen.', recovery: '2 to 7 days for color', prevent: 'Watch pH above 7.5 and avoid waterlogged soil.' },
  drought: { name: 'Drought stress', inspect: 'Grass looks blue-gray, footprints stay visible, and a screwdriver will not push in.', fix: 'Water deeply in short repeated cycles. Raise mowing height.', recovery: '3 to 10 days if crowns are alive', prevent: 'Water by evapotranspiration and check coverage yearly.' },
  overwater: { name: 'Overwatering', inspect: 'Soil is soggy at 3 inches, roots are short, and algae or moss may show.', fix: 'Turn irrigation off until the top 2 inches dry, then stretch the interval.', recovery: '1 to 3 weeks', prevent: 'Use deeper, less frequent watering and rain delays.' },
  drainage: { name: 'Poor drainage', inspect: 'Water stands more than a few hours. Dig a 6 inch hole and look for gray or sour-smelling soil.', fix: 'Keep traffic off, aerate when firm, topdress low spots and consider drains.', recovery: 'Weeks, or until the grade is fixed', prevent: 'Regrade low areas and keep drains clear.' },
  compaction: { name: 'Soil compaction', inspect: 'Thin turf follows traffic patterns. A probe stops in the top 3 inches.', fix: 'Core aerate with 2 to 3 passes in active growth, then topdress.', recovery: '3 to 6 weeks', prevent: 'Rotate play and aerate more often in wear areas.' },
  fungus: { name: 'Fungal disease', inspect: 'Look for rings, spots with borders, or threads at dawn. Send a sample from the patch edge to a plant lab.', fix: 'Water only before dawn, improve airflow and correct nitrogen. Have the lab confirm before using a fungicide.', recovery: '2 to 6 weeks', prevent: 'Avoid evening watering and excess nitrogen in warm, humid weather.' },
  insects: { name: 'Insect damage', inspect: 'Turf lifts like carpet or birds are digging. Cut a 1 sq ft flap 3 inches deep and count grubs, or do a soap flush.', fix: 'Treat only if counts pass the UC IPM threshold for that pest. Water to support recovery.', recovery: '3 to 6 weeks, reseed bare spots', prevent: 'Scout monthly from June to September.' },
  weeds: { name: 'Weed infestation', inspect: 'Leaf shape, color or texture differs from the turf. Identify the species first.', fix: 'Hand-remove small patches, thicken the turf, and match any herbicide to the weed and grass label.', recovery: 'One growing season', prevent: 'Keep turf dense and mow at the right height.' },
  burn: { name: 'Fertilizer burn', inspect: 'Stripes or spots match spreader passes and showed up 1 to 3 days after feeding.', fix: 'Water heavily to flush salts where drainage allows.', recovery: '2 to 4 weeks, reseed dead spots', prevent: 'Stay under 1 lb quick-release N, apply to dry leaves and water in.' },
  dormancy: { name: 'Winter dormancy', inspect: 'Tan color is even, crowns are white and firm, and nights have been cold.', fix: 'Nothing is wrong. Wait for spring, or overseed in fall for color.', recovery: 'Green-up when soil stays above 65°F', prevent: 'Plan fall overseeding if winter color matters.' },
  uneven: { name: 'Uneven germination', inspect: 'Compare thin spots with sprinkler coverage, seed depth and spreader overlap.', fix: 'Spot-seed thin areas at half rate and keep the surface damp.', recovery: '2 to 4 weeks', prevent: 'Seed in two directions and check coverage before seeding.' },
  coverage: { name: 'Irrigation coverage problem', inspect: 'Dry arcs or rings line up with heads. Run a catch-can test.', fix: 'Level heads, clean nozzles, match nozzles and correct pressure.', recovery: '1 to 3 weeks', prevent: 'Inspect every station three times a year.' },
}
export const QUESTIONS: { id: string; q: string; w: Partial<Record<Cause, number>> }[] = [
  { id: 'evenYellow', q: 'Even yellowing, oldest leaves first', w: { nitrogen: 4 } },
  { id: 'newYellow', q: 'Newest leaves yellow with green veins', w: { iron: 5 } },
  { id: 'footprints', q: 'Footprints stay visible or color is blue-gray', w: { drought: 4, coverage: 2 } },
  { id: 'soggy', q: 'Soil is soggy or spongy', w: { overwater: 4, drainage: 3 } },
  { id: 'puddles', q: 'Water stands for hours', w: { drainage: 5, overwater: 2, compaction: 1 } },
  { id: 'traffic', q: 'Thin or bare where people walk or play', w: { compaction: 5 } },
  { id: 'rings', q: 'Rings, spots or threads on leaves', w: { fungus: 5 } },
  { id: 'lifts', q: 'Turf lifts up easily, or birds are digging', w: { insects: 5 } },
  { id: 'odd', q: 'Patches of a different plant', w: { weeds: 5 } },
  { id: 'stripes', q: 'Stripes or spots a few days after fertilizing', w: { burn: 6 } },
  { id: 'evenTan', q: 'Even tan color after cold nights', w: { dormancy: 6 } },
  { id: 'patchySeed', q: 'New seed came up in patches', w: { uneven: 5, coverage: 2 } },
  { id: 'arcs', q: 'Dry arcs or circles between sprinklers', w: { coverage: 6, drought: 2 } },
]
export function scoreCauses(yes: string[]) {
  const s: Partial<Record<Cause, number>> = {}
  for (const x of QUESTIONS) if (yes.includes(x.id)) for (const [c, w] of Object.entries(x.w)) s[c as Cause] = (s[c as Cause] ?? 0) + w!
  const tot = Object.values(s).reduce((a, b) => a + b, 0)
  return (Object.entries(s) as [Cause, number][]).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([cause, w]) => ({ cause, share: w / tot, confidence: (w >= 5 && w / tot >= 0.5 ? 'medium' : 'low') as 'medium' | 'low' }))
}
/** Share of green, yellow and brown pixels, plus DGCI (dark green color index, Karcher & Richardson). */
export function colorIndex(px: Uint8ClampedArray) {
  let g = 0, y = 0, b = 0, n = 0, dg = 0
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i] / 255, gr = px[i + 1] / 255, bl = px[i + 2] / 255, mx = Math.max(r, gr, bl), mn = Math.min(r, gr, bl), d = mx - mn
    let h = 0; if (d) h = mx === r ? ((gr - bl) / d + 6) % 6 : mx === gr ? (bl - r) / d + 2 : (r - gr) / d + 4
    h *= 60; const s = mx ? d / mx : 0; n++
    if (h >= 65 && h <= 170 && s > 0.1) { g++; dg += ((h - 60) / 60 + (1 - s) + (1 - mx)) / 3 }
    else if (h >= 42 && h < 65 && s > 0.15) y++
    else if (h >= 10 && h < 42 && s > 0.12) b++
  }
  return { green: (g / n) * 100, yellow: (y / n) * 100, brown: (b / n) * 100, dgci: g ? dg / g : null }
}
