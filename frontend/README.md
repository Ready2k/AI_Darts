# Big Stage Darts frontend

React 19 + Vite + Tailwind CSS web UI. It expects the backend on
`http://localhost:8000`; see the [main README](../README.md) to run both together.

```bash
npm ci
npm run dev       # development server on :5173
npm run build     # optimised build in dist/
npm run preview   # serve that build
npm run lint
```

- `src/App.jsx`: tabs, game setup, live scoreboard
- `src/cinematic/`: broadcast-style game view, audio and commentary
- `src/components/`, `src/hooks/`, `src/config/`, `src/art/`: shared pieces, avatars and artwork
