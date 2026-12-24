/** Monthly turf crop coefficients, UC ANR "Turfgrass Crop Coefficients (Kc)", Table 1. */
export const KC_WARM = [0.55, 0.54, 0.76, 0.72, 0.79, 0.68, 0.71, 0.71, 0.62, 0.54, 0.58, 0.55]
export const KC_COOL = [0.61, 0.64, 0.75, 1.04, 0.95, 0.88, 0.94, 0.86, 0.74, 0.75, 0.69, 0.6]
/** CIMIS ETo Zone 12 (east side of the Sacramento-San Joaquin Valley, includes Modesto), long-term average in/month. */
export const ZONE12_ETO = [1.24, 1.96, 3.41, 5.1, 6.82, 7.8, 8.06, 7.13, 5.4, 3.72, 1.8, 0.93]
/** Rough box around CIMIS zone 12 territory. Outside it no long-term average is offered. */
export const inCentralValley = (lat?: number, lon?: number) =>
  lat != null && lon != null && lat > 35 && lat < 40.6 && lon > -122.6 && lon < -118.7
