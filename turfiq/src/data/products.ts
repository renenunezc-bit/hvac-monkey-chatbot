export interface Product {
  id: string; name: string; n: number; p: number; k: number; bagLb: number; price?: number
  slowPct?: number // % of the N that is slow release, from the label
  form: 'granular' | 'liquid'; lbPerGal?: number
  waterIn?: 'yes' | 'no' | 'label'; rainfastHours?: number; label?: string
  ammonium?: boolean; urea?: boolean; calcium?: boolean; phosphate?: boolean; sulfate?: boolean; iron?: number
  custom?: boolean
}
/** Grades from the brief. N-P-K is on the bag. Slow-release share, price and watering-in must come from the user's own label, so they are left blank. */
export const PRODUCTS: Product[] = [
  { id: '16-6-8', name: '16-6-8', n: 16, p: 6, k: 8, bagLb: 50, form: 'granular', waterIn: 'label', phosphate: true },
  { id: '21-7-14', name: '21-7-14', n: 21, p: 7, k: 14, bagLb: 50, form: 'granular', waterIn: 'label', phosphate: true },
  { id: '25-5-5', name: '25-5-5', n: 25, p: 5, k: 5, bagLb: 50, form: 'granular', waterIn: 'label', phosphate: true },
  { id: '21-0-0', name: '21-0-0 Ammonium Sulfate', n: 21, p: 0, k: 0, bagLb: 50, form: 'granular', waterIn: 'yes', ammonium: true, sulfate: true, slowPct: 0 },
  { id: '46-0-0', name: '46-0-0 Urea', n: 46, p: 0, k: 0, bagLb: 50, form: 'granular', waterIn: 'yes', urea: true, slowPct: 0 },
  { id: '18-24-12', name: '18-24-12 Starter', n: 18, p: 24, k: 12, bagLb: 50, form: 'granular', waterIn: 'label', phosphate: true },
  { id: '10-10-10', name: '10-10-10', n: 10, p: 10, k: 10, bagLb: 50, form: 'granular', waterIn: 'label', phosphate: true },
]
/** Known antagonisms between material types when tank-mixed or applied together. */
export function incompatible(a: Product, b: Product): string | null {
  const either = (f: (x: Product) => boolean | undefined, g: (x: Product) => boolean | undefined) => (f(a) && g(b)) || (f(b) && g(a))
  if (either((x) => x.calcium, (x) => x.phosphate)) return 'Calcium and phosphate form an insoluble solid. Apply them separately.'
  if (either((x) => x.calcium, (x) => x.sulfate)) return 'Calcium and sulfate can form gypsum and clog spray equipment. Apply them separately.'
  if (either((x) => x.calcium, (x) => x.ammonium)) return 'Lime or other alkaline calcium products release ammonia gas from ammonium fertilizer. Apply them separately.'
  return null
}
