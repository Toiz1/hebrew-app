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
3. `codeProblems` validates the reply in code: word count and allowed tenses per level (`LEVELS`), script mixing, question/statement form, and all checks true.
4. A failed reply is retried up to `MAX_TRIES`, with the problems fed back into the prompt.
5. `startPrefetch` prepares the next item in the background.

If you change the JSON shape, `itemPrompt`, `codeProblems`, `bankReply` and the bank files must all stay in sync.

**Sentence bank.** `data/bank/<topic>.json` holds pre-made sentences in the same shape as a generated reply, plus `level`, `verb`, `person`, `tense` and `kind`. Bank files are keyed by topic id in `data/bank/index.json`. Bank sentences are used only for the male speaker (`bankList`). The `verb` field must match a `hebrew` infinitive in `verbs.json`.

**Grading.** `gradingPrompt` → `check` → `setFix`/`reconcileFix` render the corrections. `fixView(obj, it, body)` draws corrections for any sentence, so Session history reuses it.

**Sessions (`js/history.js`).** "Start practicing" opens the setup screen (category dropdown + level), and Start session begins a session. `check` calls `recordCheck`, which saves the answer, the full grading reply, the score and any hints on the session; Next without checking calls `noteSkip`. Score per sentence = 10 minus 1 per mistake, lowest 1. Hints (`noteHint`: a word looked up, a vocab card reviewed, the Hebrew-order hint) cost no points but are saved with the sentence. End session (`endSession`) opens the session summary in Session history. "Review session" (`startSession(pastSession)`) replays the sentences that were skipped, scored under 10, or needed a hint: `reviewQueue` feeds them to `nextItem` in place of new ones, and the review is saved as its own session (`reviewOf`). Sessions are saved like vocab: in the cloud collection (`kind: 'session'`) on claude.ai, otherwise `localStorage` key `hebrewSessionsV1`; only the newest `SESS_MAX` are kept. `initSessions` is called from `initVocab` once the storage is known. Session history opens from the home screen.

**Words and progress.** `data/words.json` is the master word list: `id` (permanent: v001 verbs, n001 nouns, a001 adjectives, d001 adverbs, p001 phrases, s001 small words, o001 other), `he` (no vowels), `vowels`, `en`, `type`, `level`, `topics`. It comes from the owner's Claude Sheet "Hebrew words (all types)" (tabs Verbs, Nouns, Adjectives, Adverbs, Small words; 1,688 words; level = the "Level" column (1-5 = CEFR A1-C1, rated by `tools/rate-levels.js` and written into the Sheet; without it, the first digit of "How common"), categories = "Tags"). To update: download the Sheet as .xlsx and run `node tools/make-words.js "<file>.xlsx"`; the tool never changes or drops an existing id, matches words by type + vowelled spelling (plus English for same-vowel twins, marked `alt`), and writes `data/word-ids.csv` for an id column in the sheet. Extra fields kept per type: `gender`/`plural` (nouns), `forms` (adjectives), `kind` (adverbs, small words), `group`, `binyan`/`fits` (verbs). `words.js` answers lookups (`wordById`, `wordsInLevel`, `wordsFor(topic, level)`, `findWord(hebrew)`). `progress.js` keeps each word's strength (`wordProg`, SRS boxes with the flashcard timing `SRS_DAYS`), picks each sentence's words (`pickTargets`: ~60% due, 20% new, 20% known; a target verb plus one more word), and unlocks a level when all the words in every lower level are `LEVEL_UP` (85%) known. Every category practices all the words, with its own tagged words (`topics` in words.json; Everyday = `core`) picked `OWN_SHARE` (2/3) of the time; progress and levels are shared across categories. The setup screen shows the level's overall progress plus a line for the category's own words (`LOCK_LEVELS = false` opens all levels). `itemPrompt` asks Claude to use the practice words and report `word_ids`; `gradingPrompt` asks for `word_results`; `applyWordResults` updates strengths on the first check of a sentence (looked-up words count as "hint"). `storage.js` is the single save layer for sessions and progress (`storeWatch`/`storeSave`/`storeDelete`; started by `storeStart` from `initVocab`).

**Sentence ratings (`js/ratings.js`).** On a computer running locally, a 👍 / 👎 pair sits in the corner of each sentence (hidden on touch screens and on claude.ai: it needs `window.localRating` from `local/claude-local.js`). `local/server.js` saves each rating (POST `/api/rating`) to `data/sentence-ratings.json`, replacing an earlier rating of the same sentence (`rid` = hash of English + Hebrew). The owner's Claude Sheet "Hebrew sentence bank" (https://claude.ai/artifact/MhNhL8d6w59voEZtztwz1j; tabs "Good sentences", "Bad sentences", "About") holds them. To sync when asked: run `node tools/ratings-to-rows.js` for the rows in the Sheet's column order, read each tab's Rating ID column (last column), append rows whose id is missing, update rows whose id is there, and delete a row from the other tab when a sentence's rating changed. Never write a test rating into the real file.

**Data.**
- `verbs.json` entries: `hebrew` (infinitive without vowels; this is the key used everywhere), `vowels`, `english`, `binyan`, `common` (tier), `tags` (topic ids) and `fits`.
- `topics.json` entries: `id`, `name`, `blurb`, and `setting` (that text goes straight into the prompt).
- `LEVELS` in `verbs-and-topics.js` defines the 5 practice levels, modelled on CEFR A1 to C1 (ulpan Aleph to Hey): tenses, English word range, verb tiers and the prompt rule for each. `buildTopic` splits each topic's verbs by those tiers. Keep `constitution.txt` rule F in step with it.
- A bank level is used only when it has at least `BANK_MIN` sentences for that level; with fewer, sentences are generated live. The bank is switched off for now (`USE_BANK = false` in `sentences.js`) until a 5-level bank is written.

**UI.** `index.html` contains every screen (home, session setup, practice, session history, vocab, binyanim, "Tsav Rishon"); `showMain` switches between them by toggling `display`; the Back button goes where `backTarget` says (practice → setup, history → wherever it was opened from). Some features are intentionally hidden, not removed: the Verb lists tab and the "You speak as" gender picker (`gender` is fixed to `'male'`).

**App 4 (this branch).** Built from the "Hebrew App 4" artifact (https://claude.ai/artifact/4XP3sNX8jJgPrg4EgwFrqB). Home has a Continue card (level + focus saved on the device under `hebrewPathV1` in `state.js`, a daily goal of 10 sentences), Review words, and My words / Binyanim / History. The setup screen ("Level & focus") shows the 5 levels as a path with names (First sentences, Getting around, Real conversations, Opinions & ideas, Nuance); CEFR is a guide only. Levels 1-3 practice a target verb + 1 word; levels 4-5 show "Words in this sentence" chips and practice a verb + 2 words. "Focus" = topic, with "mix" (the default) and "news & society" added in `topics.json`. Word picking: ~55% due, ~25% new at your level, ~10% check-ups (unseen lower-level words), ~10% known. My words merges hand-added vocab with practiced words (`myWordItems` in `flashcards.js`, 4 strengths). Corrections add "Hear slowly", "Practice <binyan> →" and "Say it again" (tries that never change scores or progress). `data/words.json` has 105 draft level 4-5 words (`addedIn: "app4-draft"`, also in `data/app4-new-words.csv`) that are not in the owner's Sheet yet.

## Conventions

- The README, code comments and UI text are written in plain, non-technical language for a non-developer owner. Keep that style.
- Hebrew text processing uses Unicode ranges directly, for example niqqud `[֑-ׇ]` and letters `[א-ת]`.
