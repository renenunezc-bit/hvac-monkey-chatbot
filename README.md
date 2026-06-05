# Cap'n Chill — HVAC Monkey Chatbot

YCCD crew chatbot. Knows every tech on the team, gives HVAC diagnostic help, roasts the crew, tells you who to actually call.

## Run Locally

```bash
npm install
npm run dev
```

Open http://localhost:5173

## Deploy to Vercel (Shareable Link)

1. Push this folder to a GitHub repo
2. Go to vercel.com → Add New Project → Import your repo
3. Vercel auto-detects Vite/React — just click Deploy
4. Done. You get a live URL to share with your crew.

## File Structure

```
hvac-monkey/
├── index.html
├── package.json
├── vite.config.js
├── README.md
└── src/
    ├── main.jsx
    └── App.jsx   ← all the magic is here
```
