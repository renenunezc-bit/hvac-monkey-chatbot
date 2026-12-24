import { createRoot } from 'react-dom/client'
import App from './App'
import './index.css'
import { initCloud } from './lib/cloud'
import { applyTheme } from './lib/prefs'
import { DataProvider } from './lib/store'

applyTheme()
initCloud()
createRoot(document.getElementById('root')!).render(<DataProvider><App /></DataProvider>)
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js')
