/** Entry point bundled for the Supabase edge functions, so the server and the app use the same math. */
export { recommend } from './recommend'
export { fieldAlerts } from './alerts'
export { emptyLogs } from './types'
export { normalizeOpenMeteo, openMeteoUrl } from './openmeteo'
export { localToday } from './dates'
export { renderPlain } from './plain'
