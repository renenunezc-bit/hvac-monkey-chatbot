/**
 * Nozzle performance rows: [psi, radius ft, gpm].
 * ONLY rows read from an excerpt of the manufacturer's own chart are included. Nothing here is guessed.
 * Pressures between or outside rows are calculated from the square-root-of-pressure law and flagged "estimated" in the UI.
 * Where a chart row could not be read, the size is left out and the user enters GPM and radius from their own chart.
 */
export type Row = [number, number, number]
export interface Sprinkler {
  id: string; name: string; kind: 'rotor' | 'rotary' | 'spray' | 'custom'
  minPsi: number; maxPsi: number; bestPsi: number
  nozzles: Record<string, Row[]>
  /** fixed-arc nozzles: the only arc each one sprays */
  fixedArc?: Record<string, number>
  /** nozzles with a published matched precipitation rate at any arc or radius */
  matched?: { pr: number; radius: Record<string, number> }
  source: string; url: string; note?: string
}
export const SPRINKLERS: Sprinkler[] = [
  {
    id: 'rb5000', name: 'Rain Bird 5000 Series', kind: 'rotor', minPsi: 25, maxPsi: 65, bestPsi: 45,
    nozzles: {
      '1.5': [[25, 33, 1.12], [35, 34, 1.35], [45, 35, 1.54], [55, 35, 1.71], [65, 34, 1.86]],
      '2.0': [[25, 35, 1.5], [45, 37, 2.07], [55, 37, 2.3]],
      '2.5': [[25, 35, 1.81], [45, 37, 2.51]],
      '3.0': [[45, 39, 3.09]],
      '4.0': [[25, 37, 2.91], [35, 40, 3.5], [45, 42, 4.01]],
      '5.0': [[45, 43, 5.09]], '6.0': [[45, 44, 6.01]], '8.0': [[45, 44, 8.03], [65, 50, 9.63]],
    },
    source: 'Rain Bird 5000 Series nozzle chart (standard angle Rain Curtain) and tech spec D42380',
    url: 'https://www.rainbird.com/sites/default/files/media/documents/2020-09/5000-series-rotor-nozzle-performance-chart.pdf',
    note: 'Rain Bird editions differ by 1-3 ft of radius for sizes 3.0 to 8.0. The radius-reduction screw can shorten throw by up to 25%.',
  },
  {
    id: 'rb3500', name: 'Rain Bird 3500 Series', kind: 'rotor', minPsi: 25, maxPsi: 55, bestPsi: 45,
    nozzles: {
      '0.75': [[25, 15, 0.54], [35, 17, 0.67], [55, 18, 0.85]], '1.0': [[25, 20, 0.77], [35, 21, 0.92], [55, 22, 1.18]],
      '1.5': [[25, 23, 1.06], [35, 23, 1.28], [55, 24, 1.65]], '2.0': [[25, 27, 1.4], [45, 27, 1.93], [55, 28, 2.15]],
      '3.0': [[25, 29, 2.17], [55, 32, 3.25]], '4.0': [[25, 31, 2.97], [45, 35, 4.13], [55, 35, 4.6]],
    },
    source: 'Rain Bird 3500 Series nozzle chart', url: 'https://www.rainbird.com/media/4157',
  },
  {
    id: 'falcon', name: 'Rain Bird Falcon 6504', kind: 'rotor', minPsi: 30, maxPsi: 90, bestPsi: 60,
    nozzles: {
      '4': [[30, 39, 2.9], [40, 41, 3.3], [50, 41, 3.7], [60, 41, 4.0], [70, 41, 4.4]],
      '6': [[30, 43, 4.2], [40, 45, 4.9], [50, 47, 5.5], [60, 47, 6.0], [70, 49, 6.3]],
      '8': [[40, 49, 6.6], [50, 51, 7.4], [60, 51, 8.2], [70, 51, 8.9]], '10': [[40, 51, 8.1], [50, 53, 9.1], [60, 55, 10.0], [70, 57, 10.8]],
      '12': [[40, 53, 9.7], [50, 55, 11.0], [60, 57, 12.2], [70, 59, 13.2]], '14': [[40, 55, 11.3], [50, 59, 12.7], [60, 61, 14.0], [70, 61, 15.2]],
      '16': [[40, 55, 12.6], [50, 61, 14.3], [60, 63, 15.7]], '18': [[40, 59, 13.7], [50, 59, 15.4], [60, 63, 17.1]],
    },
    source: 'Rain Bird Falcon 6504 performance chart', url: 'https://www.rainbird.com/sites/default/files/media/documents/2020-09/falcon-6504-series-rotors-performance-charts.pdf',
  },
  {
    id: 'pgp', name: 'Hunter PGP (blue nozzles)', kind: 'rotor', minPsi: 25, maxPsi: 70, bestPsi: 45,
    nozzles: {
      '1.5': [[25, 29, 1.2], [35, 31, 1.4], [45, 31, 1.5], [65, 32, 1.9]], '2.0': [[25, 33, 1.4], [45, 34, 2.0], [65, 34, 2.3]],
      '2.5': [[25, 33, 1.7], [45, 35, 2.5], [65, 35, 2.9]], '3.0': [[25, 35, 2.2], [45, 38, 3.0], [65, 39, 3.7]],
      '4.0': [[25, 37, 3.0], [45, 40, 4.0], [65, 41, 4.8]], '5.0': [[25, 37, 3.7]],
    },
    source: 'Hunter PGP-ADJ blue nozzle performance data', url: 'https://www.hunterirrigation.com/irrigation-product/rotors/pgp-adj',
  },
  {
    id: 'i25', name: 'Hunter I-25', kind: 'rotor', minPsi: 40, maxPsi: 100, bestPsi: 70,
    nozzles: {
      '4': [[40, 40, 3.8], [50, 41, 4.3], [60, 42, 4.7]], '7': [[60, 48, 7.5], [70, 49, 7.9]], '8': [[60, 50, 9.2], [70, 51, 9.9]],
      '10': [[60, 52, 11.1], [70, 53, 12.1]], '13': [[60, 54, 12.3]], '15': [[60, 57, 14.3], [70, 57, 15.2]], '18': [[60, 59, 15.7]],
      '20': [[60, 62, 17.8], [70, 63, 19.2]], '25': [[60, 66, 23.5], [70, 68, 25.5]], '28': [[70, 68, 26.9]],
    },
    source: 'Hunter I-25 standard nozzle performance data', url: 'https://www.hunterirrigation.com/node/3896',
    note: 'High-speed versions throw a shorter distance than these standard-speed figures.',
  },
  {
    id: 'i40', name: 'Hunter I-40', kind: 'rotor', minPsi: 40, maxPsi: 100, bestPsi: 70,
    nozzles: {
      '8': [[40, 44, 7.6], [50, 45, 8.4], [60, 46, 9.2]], '10': [[50, 49, 10.3], [60, 50, 11.3], [70, 51, 12.2], [80, 51, 13.0]],
      '13': [[50, 50, 11.1], [70, 52, 13.3], [80, 53, 14.2]], '25': [[70, 67, 25.8], [80, 68, 27.7]], '28': [[70, 70, 27.4], [80, 72, 29.2], [100, 77, 32.9]],
    },
    source: 'Hunter I-40 standard nozzle performance data', url: 'https://www.hunterirrigation.com/node/3871',
    note: 'Hunter revised some I-40 figures in September 2025 (LIT-470 Rev J). Check your edition.',
  },
  {
    id: 'mp', name: 'Hunter MP Rotator', kind: 'rotary', minPsi: 30, maxPsi: 55, bestPsi: 40, nozzles: {},
    matched: { pr: 0.4, radius: { MP1000: 13.5, MP2000: 19, MP3000: 28.5, MP3500: 34.5 } },
    source: 'Hunter MP Rotator product pages (40 PSI radius ranges, matched rate of about 0.4 in/hr)',
    url: 'https://www.hunterirrigation.com/irrigation-product/mp-rotator/standard-mp-rotatorr-nozzle',
    note: 'Flow is calculated from the published 0.4 in/hr matched rate at mid-range radius, not read from a flow chart.',
  },
  {
    id: 'spray', name: 'Fixed spray heads (Rain Bird MPR)', kind: 'spray', minPsi: 15, maxPsi: 30, bestPsi: 30,
    nozzles: { '15F': [[30, 15, 3.7]], '15H': [[30, 15, 1.85]], '15Q': [[30, 15, 0.92]], '12F': [[30, 12, 2.6]], '12Q': [[30, 12, 0.65]], '10F': [[30, 10, 1.58]], '10H': [[30, 10, 0.79]], '10Q': [[30, 10, 0.39]], '8F': [[30, 8, 1.05]] },
    fixedArc: { '15F': 360, '15H': 180, '15Q': 90, '12F': 360, '12Q': 90, '10F': 360, '10H': 180, '10Q': 90, '8F': 360 },
    source: 'Rain Bird MPR spray nozzle chart', url: 'https://www.rainbird.com/sites/default/files/media/documents/2018-02/chart_MPRnozzles.pdf',
  },
  { id: 'custom', name: 'Custom sprinkler', kind: 'custom', minPsi: 0, maxPsi: 200, bestPsi: 45, nozzles: {}, source: 'Entered by you', url: '' },
]
export const nozzleNames = (s: Sprinkler) => (s.matched ? Object.keys(s.matched.radius) : Object.keys(s.nozzles))
export const sprinkler = (id: string) => SPRINKLERS.find((s) => s.id === id) ?? SPRINKLERS[SPRINKLERS.length - 1]
