# Notes for AI assistants working on Kanji Cards

Read this first. It records decisions and plans that aren't obvious from the code.

## The owner
- Studying for JLPT N5. Codes, but wants to *use and shape* the app, not fiddle with tooling.
- Uses it on several devices via GitHub Pages: https://cpmmckeown.github.io/Kanji-Cards/
- After each change: test it, then commit and push to `main` (Pages deploys from `main`, root folder).

## Hard constraints — don't "fix" these
- **No build step, no dependencies, no framework.** Plain `index.html` + `app.js` + `style.css`.
- **Must work when `index.html` is double-clicked (file://)** as well as on Pages. That's why:
  - The built-in pack is `packs/n5.js` — JSON wrapped in `(window.KANJI_PACKS ||= []).push({...})`. Browsers block `fetch()` of local `.json` over file://, so don't convert it to `.json` + fetch.
  - User-added packs are `.json` files imported through the UI (file picker → stored in localStorage). Format documented in `PACKS.md`.
- **Offline / home-screen app**: `sw.js` (service worker) + `manifest.json` + `icons/`. App files are network-first with a 3s timeout, then the saved copy; Google Fonts are saved on first use. It only registers over http(s), so file:// is unaffected. **When the app loads a new file (e.g. a new pack's `<script>`), add it to `APP_FILES` in `sw.js`.** Bump `CACHE` only to force old copies out. Icons were drawn from Hiragino Mincho 漢 on `--accent` red. On iPhone, the home-screen app has its own localStorage, separate from Safari's.
- **Progress lives in localStorage** (key `kanjiCards.v1`) and is per-device. There's no backend.
- **Pack order is deliberate.** N5 cards are grouped by theme (numbers, days/time, people, directions, adjectives, nature, places, body, verbs, misc). The owner likes this order, and practice sets ("cards 11–20") depend on it. Add new cards at the end of a pack, or in a new pack.

## How it works (app.js)
- **5-minute run** (`mode: "timed"`): random cards, reshuffles when the deck runs out. The clock pauses while the card is flipped.
- **Practice** (`mode: "practice"`): untimed, each card in the chosen set once. Sets are "start from #" + "how many", or the whole pack. The last choice per pack is saved in `store.practice`. Results page has *Practise again*, *Next set →* and *Retry missed (n)*. Retry also works after a timed run and is saved with `label: "Retry missed"`.
- **Auto / Click switch** (`store.settings.advance`): Auto moves on after 3s (`REVEAL_MS`). Click waits for the Next button or Enter, and the timed clock stays paused. Switching mid-reveal takes effect immediately (`scheduleAdvance`).
- **Answer checking**: kana or romaji input (`romajiToHira`). Correct if it exactly matches any on'yomi, a kun'yomi (full form or the stem before the `.`), or a card's `accept` list (sound changes like びゃく for 百). Long vowels are strict on purpose: `kyu` ≠ キュウ. A typed `ō` matches either おう or おお (`matchAnswer`).
- **Best score** counts only timed runs (`timedSessions`), so short practice sets don't distort it.
- Kanji tiles are coloured by accuracy: not seen / under 50% / 50–79% / 80%+ with 3 or more tries.

## Testing
Browser automation tools generally can't drive file:// pages, so serve the folder with `python -m http.server 8765` and open `http://localhost:8765/`. CSS transitions can freeze in a hidden or background preview pane. If the card flip looks stuck, check the `.flipped` class rather than the screenshot. Clear localStorage after testing.
The built-in preview pane refuses service workers. To test offline, use headless Chrome with a throwaway `--user-data-dir`: load the page twice with `--virtual-time-budget=8000 --dump-dom`, stop the server, and load it again. The pack list should still render.

## Roadmap (agreed or proposed, not started)
1. **Stroke-order animation**: the owner asked for this. Not started because downloading the data needs their OK.
   - Data: **KanjiVG** (github.com/KanjiVG/kanjivg). Use the single release file (`kanjivg-YYYYMMDD.xml.gz`, a few MB), not per-kanji fetches.
   - Convert it once into a local JS data file of stroke paths keyed by **character**, not by pack, so every pack gets animations. Loading it from a `<script>` tag keeps file:// working.
   - Animate on the back of the flipped card (stroke-dashoffset, one stroke after another), with stroke numbers and a ↻ replay button. Also show it in the kanji detail dialog on the Progress page.
   - In Auto mode, speed up the animation so it finishes within the 3s reveal. Click mode can use normal speed.
   - Licence: **CC BY-SA 3.0**. Add a visible "Stroke order data: KanjiVG" credit and keep the data file under that licence.
2. **Export / Import progress**: offered because progress doesn't sync between devices. Save `kanjiCards.v1` as a JSON file and load it on another device, merging or replacing.
3. Ideas suggested, not yet requested: a "weakest 10" practice set; spaced repetition (Anki/WaniKani-style scheduling).

## Content notes
- `packs/class-1.js` ("Class set 1") is the owner's 18-kanji class sheet, in the sheet's order. It's a built-in pack so it's on every device. 名 and 雨 are in both packs, and progress is tracked separately per pack.
The N5 readings, meanings and example sentences were written from model knowledge, not copied from a source. If the owner reports a mistake, fix it in `packs/n5.js`. There's been no official JLPT kanji list since 2010. This pack uses the common 103-kanji N5 list.
