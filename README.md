# <img src="src/shell/inlay-mark.svg" width="32" height="32" alt=""> Inlay Sessions

*guitar practice that measures, not judges.*

A set of guitar practice tools in one place, sharing one design, one set of settings and one practice-time log. It runs entirely in your browser: no server, no account. Your data stays in the browser (IndexedDB).

**Tools**

- **Inlay Notes**: learn the notes on the fretboard. Drill with a metronome, cards in both directions, weak spots, a heatmap of your progress, and optional guitar input through an audio interface. (Formerly NoteLearner; your NoteLearner progress is carried over on the first start.)
- Coming next: Inlay Vibrato Coach, Inlay Bend Coach, Inlay Metronome.

**Shared by all tools**: language (English, German), design (system, light, dark), note names (C D E F G A B, German H, solfège) and the practice-time bar with stopwatch and timer. The start page shows today, the last 7 and 30 days, your streak, this week per tool and your year as a calendar. **General** holds the practice time per tool, the log of all entries, the guitar input (device, channel, noise gate, tuner) and the data (storage, safety checks, backup and import).

## Getting started

**Online:** [marxd262.github.io/inlay-sessions](https://marxd262.github.io/inlay-sessions/). After the first visit it also works offline, and your browser can install it like an app.

**Local copy:** requires [Node.js](https://nodejs.org) 22 or newer.

```sh
npm install
npm run build
```

Then open `dist/index.html` (all tools) or `dist/notes.html` (Inlay Notes alone) in your browser. Each file is self-contained. In Chromium-based browsers, files opened from disk share their data; the online version keeps its own, so move it with export/import under *Data*.

For guitar input the browser asks for microphone access. Choose your audio interface as the input.

## Development

| Command | Purpose |
|---|---|
| `npm run dev` | Development server for the toolkit; `npm run dev:notes` for Inlay Notes alone |
| `npm test` | Tests (Vitest) |
| `npx tsc --noEmit -p .` | Type check |
| `npm run build` | `dist/index.html` and `dist/notes.html` |
| `npm run check:file` | Opens both built files over `file://` in headless Edge |

On Windows, run the tests from a path with an uppercase drive letter (`C:\…`, not `c:\…`).

Layout: `src/shell` (start, routing, storage, practice time, data), `src/shared` (styles, icons, formatting, note names), `src/tools/<tool>` (one folder per tool), `src/entries` (which tools a build contains). See [AGENTS.md](AGENTS.md) for how a tool plugs in. Decisions and designs (in German) are in [`docs/design`](docs/design) and [`docs/superpowers/specs`](docs/superpowers/specs); NoteLearner's are in [`docs/notes`](docs/notes).

## License

[GPL-3.0-or-later](LICENSE)
