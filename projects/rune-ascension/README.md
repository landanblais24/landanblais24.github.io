# Rune Ascension

A browser-based incremental Rune simulator built with React, TypeScript and Vite.

## Run it

Requires Node.js (LTS). From this folder:

```powershell
npm install
npm run dev
```

Then open http://localhost:5173 in your browser.

| Command             | What it does                                   |
| ------------------- | ---------------------------------------------- |
| `npm run dev`       | Starts the game with hot reload                |
| `npm test`          | Runs the gameplay-logic unit tests             |
| `npm run typecheck` | Type-checks the whole project                  |
| `npm run build`     | Builds a deployable website into `dist/`       |
| `npm run preview`   | Serves the built `dist/` folder locally        |

The `dist/` folder is a static site: it can be uploaded to any static host
(Netlify, Vercel, GitHub Pages, itch.io as an HTML game, ...).

## Project layout

```
src/
  config/      Balancing values (economy, navigation). Tune the game here.
  data/        Static game content (rarities; later Runes, Pets, Artifacts ...).
  systems/     Pure gameplay logic: state, currency, multipliers, simulation, save.
  context/     GameStore (holds live state) and the React provider.
  hooks/       React bindings: useGame, useGameLoop, usePage ...
  components/  Reusable UI: ui/ (Panel, Button, Modal ...), layout/, feedback/.
  pages/       One file per menu (Sanctum, Stats, Settings, locked previews).
  styles/      Theme variables and stylesheets.
  utils/       Number/time formatting, synthesized sound effects, downloads.
```

See [DEVELOPMENT.md](DEVELOPMENT.md) for the architecture rules and the phase checklist.
