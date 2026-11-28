# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Hebrew App 3: a Hebrew speaking-practice web app. The learner reads an English line, says or types it in Hebrew, and Claude corrects it. It also has a personal vocab list with spaced-repetition flashcards. The same files are published as a claude.ai artifact (https://claude.ai/artifact/FQArvhtqxQTpeUBUTrCUxp). Local edits don't reach the live app until it is published again.

Plain HTML/CSS/JS: no build step, no package.json, no dependencies, no tests, no linter.

## Running locally

```
node local/server.js      # serves http://localhost:5173 and proxies AI requests
```

AI requests need Claude Code installed and logged in (`claude --version`). Each request spawns `claude -p`, so it takes a few seconds.

## Architecture

**Code layout.** `js/` holds plain classic scripts, not ES modules. They share one global scope, so a top-level `let`/`const`/`function` in one file is visible in all the others.
- Load order matters only for code that runs immediately when a file loads. Functions can use names from later files because they are called only after everything has loaded.
- A top-level name declared twice, in any two files, stops the app from starting.
- Files only define things. All event wiring and the startup code live in `js/main.js`, which loads last.
- Variables shared across files are in `js/state.js`. Variables used by one area live at the top of that area's file.
- To add a file, add it to `APP_FILES` in `index.html`.


**Startup.** The inline script at the bottom of `index.html` fetches `data/verbs.json`, `data/topics.json`, `data/constitution.txt` and every bank file listed in `data/bank/index.json`. It puts them in `window.APP_DATA` and then loads the files in `js/` one by one, in the order of `APP_FILES`. The code assumes `APP_DATA` already exists. A topic missing from the bank index, or a bank file that fails to load, simply generates its sentences live.

**One AI interface, two backends.** The app code only ever calls `window.claude.use(name)`:
- `'sample'` asks Claude.
- `'db'` and `'user'` store vocab.
- `'dictation'` is for speech input.

On claude.ai the artifact runtime provides these. On localhost, `local/claude-local.js` provides a stand-in where only `sample` works: it POSTs to `local/server.js` at `/api/claude`. The other capabilities return `null`, and the app falls back to `localStorage` (key `hebrewVocabV1`) and Chrome's Web Speech API. Keep any new AI or storage call behind `window.claude.use` with a null fallback, so the app works in both places.

`local/server.js` runs `claude -p --output-format json --tools ''` in an empty temp folder:
- It strips `ANTHROPIC_API_KEY` and `ANTHROPIC_AUTH_TOKEN`, so requests use the Pro login.
- It runs at most 2 requests at once, with a 2-minute timeout.
- It only accepts requests that come from the app's own origin and carry the `X-Hebrew-App: 1` header.

**Sentence generation (`js/sentences.js`):**
1. `pickIngredients` chooses a verb, person, tense and kind (statement or question).
2. `itemPrompt` builds the prompt as `data/constitution.txt` plus a request block that asks for a strict JSON reply. The reply includes `hebrew`, `english`, `hebrew_shaped`, `words` and `checks` (11 booleans that match `CHECK_NAMES`).
3. `codeProblems` validates the reply in code: word count per level (`LEVEL_WORDS`), script mixing, question/statement form, and all checks true.
4. A failed reply is retried up to `MAX_TRIES`, with the problems fed back into the prompt.
5. `startPrefetch` prepares the next item in the background.

If you change the JSON shape, `itemPrompt`, `codeProblems`, `bankReply` and the bank files must all stay in sync.

**Sentence bank.** `data/bank/<topic>.json` holds pre-made sentences in the same shape as a generated reply, plus `level`, `verb`, `person`, `tense` and `kind`. Bank files are keyed by topic id in `data/bank/index.json`. Bank sentences are used only for the male speaker (`bankList`). The `verb` field must match a `hebrew` infinitive in `verbs.json`.

**Grading.** `gradingPrompt` → `check` → `setFix`/`reconcileFix` render the corrections.

**Data.**
- `verbs.json` entries: `hebrew` (infinitive without vowels; this is the key used everywhere), `vowels`, `english`, `binyan`, `common` (tier), `tags` (topic ids) and `fits`.
- `topics.json` entries: `id`, `name`, `blurb`, and `setting` (that text goes straight into the prompt).
- `buildTopic` splits each topic's verbs into Basic, Medium and Hard.

**UI.** `index.html` contains every screen (home, practice, vocab, "Tsav Rishon"); `showMain` switches between them by toggling `display`. Some features are intentionally hidden, not removed: the Verb lists tab and the "You speak as" gender picker (`gender` is fixed to `'male'`).

## Conventions

- The README, code comments and UI text are written in plain, non-technical language for a non-developer owner. Keep that style.
- Hebrew text processing uses Unicode ranges directly, for example niqqud `[֑-ׇ]` and letters `[א-ת]`.
