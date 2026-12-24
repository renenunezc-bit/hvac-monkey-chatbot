// Renders the PNG app icons from public/icon.svg. Run with: node scripts/icons.mjs (needs Playwright)
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
const { chromium } = createRequire(import.meta.url)('playwright')
const b = await chromium.launch(), svg = readFileSync('public/icon.svg', 'utf8')
for (const [name, size, sq] of [['icon-192', 192, 0], ['icon-512', 512, 0], ['icon-maskable', 512, 1]]) {
  const p = await b.newPage({ viewport: { width: size, height: size } })
  await p.setContent(`<style>*{margin:0}svg{width:${size}px;height:${size}px;display:block}</style>${sq ? svg.replace('rx="112"', 'rx="0"') : svg}`)
  await p.screenshot({ path: `public/${name}.png`, omitBackground: true }); await p.close()
}
await b.close()
