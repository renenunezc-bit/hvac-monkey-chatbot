# TurfIQ - Smart Irrigation & Turf Management

A phone-friendly web app that tells grounds staff each day whether to water, for how long, and what else each field needs. It installs to the home screen and keeps working without signal.

## What works right away, with no accounts or keys

Fields, maps, live weather, watering advice, run times, overseeding plans, seed and fertilizer calculators, calendar, away mode, water costs, PDF and Excel reports, symptom check, and the built-in question answering. Data is saved on the device. Use **Settings > Data and sources > Download backup** now and then.

## What needs set-up

| Feature | Needs |
|---|---|
| Sign-in, team roles, sync between phones | Supabase |
| AI chat and AI photo review | Supabase and an Anthropic API key |
| Alerts and the 5:00 AM briefing with the app closed | Supabase and VAPID keys |
| Measured ET from CIMIS | Supabase and a free CIMIS app key |

## Step 1. Put it online

1. Create a Vercel account and choose **Add New > Project**, then pick this repository.
2. Set **Root Directory** to `turfiq`. Vercel detects the rest (build `npm run build`, output `dist`).
3. Deploy, then open the link on your phone.
4. Android: browser menu > **Install app**. iPhone: Safari > Share > **Add to Home Screen**.

## Step 2. Turn on the cloud features (optional)

This part uses a command line. Someone comfortable with one should do it, or ask Claude Code to walk through it.

1. Create a project at supabase.com. Under **Authentication > URL Configuration**, set the Site URL to your app's address and add it, plus the same address ending in `?recover=1`, to the redirect list.
2. From this folder, link and load the database and functions:
   ```
   npx supabase login
   npx supabase link --project-ref YOUR_PROJECT_REF
   npx supabase db push
   npm run build:functions
   npx supabase functions deploy
   ```
3. Make notification keys with `npx web-push generate-vapid-keys`.
4. In Supabase, open **Edge Functions > Secrets** and add:

   | Name | Value |
   |---|---|
   | `ANTHROPIC_API_KEY` | From the Anthropic Console. The model used requires standard 30-day data retention. |
   | `CIMIS_APP_KEY` | From a free account at cimis.water.ca.gov |
   | `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | From step 3 |
   | `VAPID_SUBJECT` | `mailto:` followed by a contact address you choose |
   | `CRON_SECRET` | Any long random password |
   | `APP_ORIGIN` | Your app's address, no trailing slash |
   | `AI_DAILY_LIMIT` | Optional. AI requests per person per day, 60 by default |

5. Open `supabase/cron.sql`, fill in the two values in capitals, and run it in the Supabase SQL editor.
6. In Vercel, add the three values listed in `.env.example`, then redeploy.
7. In the app: **Settings > Account and team**. Create an account and an organization, copy in your offline fields, and make invite codes for your crew.

Keys never belong in this repository, in chat, or in the Vercel variables starting with `VITE_`.

## Roles

Owners do everything. Managers edit fields and plans. Crew log work and photos. Viewers only look. The database enforces this, as well as the screens.

## How the numbers are made

- **Turf water use** = reference ET x turf coefficient (UC monthly values). **Gallons** = inches x square feet x 0.623. **Minutes** = applied inches / precipitation rate x 60.
- Losses are counted once: catch-can uniformity if a station has a test, otherwise irrigation efficiency (75% assumed until you enter yours).
- Run times stay marked *Provisional* until pressure, flow, arcs and precipitation rate are confirmed.
- Weather labels show whether a value is measured, modeled or estimated. If weather fails to load, no weather numbers are shown.

### Check these before relying on them

Manufacturer and UC websites could not be opened directly while this was built. Values came from published excerpts found through search or from standard references.

- **Sprinkler charts:** only confirmed rows are included. Other nozzles ask you for the flow. Compare your nozzle with the current manufacturer chart.
- **Soil water values, species ratings, seeding rates and germination ranges:** general reference ranges. Local extension advice and your soil test come first.
- **CIMIS zone 12 monthly averages:** used only for the monthly water estimate. Confirm your zone on the CIMIS map.
- **Fertilizer:** the product label always wins.

## Not included yet

No irrigation controller, soil sensor, weather station or flow meter is connected. `src/integrations/devices.ts` defines how they plug in. The app only says a controller changed after the hardware confirms it.

Open-Meteo's free service is for non-commercial use. Check its terms, and Esri's for satellite images, before using TurfIQ commercially.

## For developers

`npm install`, `npm run dev`, `npm test`, `npm run build`. Calculations are in `src/engine` with no UI code. React, TypeScript, Tailwind, Dexie, Supabase.
