# <img src="src/shell/inlay-mark.svg" width="32" height="32" alt=""> Inlay Sessions

*guitar practice that measures, not judges.*

A set of guitar practice tools in one place, sharing one design, one set of settings and one practice-time log. It runs entirely in your browser: no server, no account. Your data stays in the browser (IndexedDB).

**Tools**

- **Inlay Notes**: learn the notes on the fretboard. Drill with a metronome, cards in both directions, weak spots, a daily check that brings cards back before they fade (FSRS-7, graded by your answer time), free practice with the notes and strings you choose, a heatmap of your progress, and optional guitar input through an audio interface. (Formerly NoteLearner; your NoteLearner progress is carried over on the first start.)
- **Inlay Vibrato Coach**: measure vibrato against the targets of a vibrato course. Guided exercises with a click and passing rules, free play that measures every held note (rate, width, evenness, centre), and how each value develops.
- **Inlay Bend Coach**: measure bends. Pick a target (½, 1, 1½ or 2 tones) and see for each bend the step you actually reached, the time to the target, overshoot, the hold, the release and the landing.
- **Inlay Metronome**: a metronome with a pattern per beat (accent, normal, quiet, muted; presets for straight, swing, triplets and more), count-in, tap tempo, three sounds, a tempo ramp and a practice mode that alternates slow and fast. (Your settings from the old metronome are carried over on the first start.)
- **Inlay Timing Coach**: stay in time when the click goes quiet. A base beat shows where you sit against the click and how tightly; then bars without the click (one to sixteen) measure your re-entry and your tempo in the silence. Play with the guitar, the mouse or the keys.

**Shared by all tools**: language (English, German), design (system, light, dark), note names (C D E F G A B, German H, solfège) and the practice-time bar with stopwatch and timer. The start page shows today, the last 7 and 30 days, your streak, this week per tool and your year as a calendar. **General** holds the practice time per tool, the log of all entries, the guitar input (device, channel, noise gate, tuner, and the calibration the measuring tools use: connection, noise floor, delay, click bleed, concert pitch) and the data (storage, safety checks, backup and import).

## Getting started

**Online:** [marxd262.github.io/inlay-sessions](https://marxd262.github.io/inlay-sessions/). After the first visit it also works offline, and your browser can install it like an app.

**Local copy:** requires [Node.js](https://nodejs.org) 22 or newer.

```sh
npm install
npm run build
```

Then open `dist/index.html` (all tools) or one tool alone (`dist/notes.html`, `dist/vibrato.html`, `dist/bends.html`, `dist/metronome.html`, `dist/timing.html`) in your browser. Each file is self-contained. In Chromium-based browsers, files opened from disk share their data; the online version keeps its own, so move it with export/import under *Data*.

For guitar input the browser asks for microphone access. Choose your audio interface as the input. All tools share one open input: moving between them does not ask again or reopen the device.

## Development

| Command | Purpose |
|---|---|
| `npm run dev` | Development server for the toolkit; `npm run dev:notes` for Inlay Notes alone |
| `npm test` | Tests (Vitest) |
| `npx tsc --noEmit -p .` | Type check |
| `npm run build` | `dist/index.html` and one file per tool (`notes.html`, `vibrato.html`, `bends.html`, `metronome.html`, `timing.html`) |
| `npm run check:file` | Opens the built files over `file://` in headless Edge |
| `npm run sweep` | Parameter sweep of the measuring layer (prints the verification table per candidate value) |

On Windows, run the tests from a path with an uppercase drive letter (`C:\…`, not `c:\…`).

Layout: `src/shell` (start, routing, storage, practice time, guitar page with calibration, data), `src/shared` (styles, icons, formatting, note names, `audio/` the shared guitar input, `measure/` the measuring layer for vibrato and bends, `clicks/` the click engine for metronome and coaches), `src/tools/<tool>` (one folder per tool), `src/entries` (which tools a build contains). See [AGENTS.md](AGENTS.md) for how a tool plugs in. Decisions and designs (in German) are in [`docs/design`](docs/design) and [`docs/superpowers/specs`](docs/superpowers/specs); NoteLearner's are in [`docs/notes`](docs/notes).

## License

[GPL-3.0-or-later](LICENSE). The built pages contain [pitchy](https://github.com/ianprime0509/pitchy) and [fft.js](https://github.com/indutny/fft.js) (both MIT); their notice is at the top of each HTML file.
