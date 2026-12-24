/**
 * Contracts for future hardware: smart controllers, soil sensors, weather stations and flow meters.
 * No vendor is connected yet. An adapter registers itself here and the rest of the app needs no changes.
 */
import type { ClockProgram } from '../engine/water'
export type CommandState = 'sent' | 'confirmed' | 'failed'
export interface CommandReceipt { id: string; state: CommandState; at: string; confirmedBy?: string; detail?: string }
export interface ControllerAdapter {
  id: string; vendor: string
  listStations(): Promise<{ id: string; name: string }[]>
  /** Must resolve "confirmed" only after the hardware itself reports the new schedule. */
  sendProgram(p: ClockProgram): Promise<CommandReceipt>
  readProgram(): Promise<ClockProgram | null>
}
export interface SoilSensorAdapter { id: string; vendor: string; latest(fieldId: string): Promise<{ time: string; vwcPct: number; depthIn: number } | null> }
export interface FlowMeterAdapter { id: string; vendor: string; gallonsSince(fieldId: string, iso: string): Promise<number | null> }
export interface StationAdapter { id: string; vendor: string; latest(lat: number, lon: number): Promise<{ time: string; tempF: number; rh: number; rainIn: number } | null> }
export const devices: { controllers: ControllerAdapter[]; soil: SoilSensorAdapter[]; flow: FlowMeterAdapter[]; stations: StationAdapter[] } = { controllers: [], soil: [], flow: [], stations: [] }

/** The only place that decides what the UI may say about a controller. */
export function controllerStatement(r: CommandReceipt | null): string {
  if (!r) return 'This is a recommendation only. No controller is connected and nothing has been changed.'
  if (r.state === 'confirmed' && r.confirmedBy) return 'The controller confirmed the new schedule.'
  if (r.state === 'failed') return 'The controller did not accept the change. The old schedule is still running.'
  return 'Sent, waiting for the controller to confirm. Treat the old schedule as still running.'
}
