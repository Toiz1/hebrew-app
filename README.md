# Hebrew App 4

A Hebrew speaking-practice app: read an English line, say it in Hebrew, get corrected,
and the words you met come back for review. See the App 4 brief (claude/app-4-brief.md
in the Hebrew project) for how the pieces fit together.

## What's new in App 4 (compared with App 3)
- One path of 5 levels: 1-3 focus on grammar (big target verb), 4-5 focus on words
  (3 practice words per sentence, shown as "Words in this sentence").
- New words come from your own level; lower-level words come back only as check-ups.
- My vocab + word progress are one list: "My words" (flashcards.js has myWordItems).
- Topics are an optional "Focus"; the default is Mix. New topic: News & society.
- Home: a Continue card (one tap to practice), Review words, My words, Binyanim, History.
- A verb lesson links to practicing that binyan, and Back returns to the sentence.
- data/words.json has 105 draft level 4-5 words (addedIn: "app4-draft"), also listed in
  data/app4-new-words.csv so they can be pasted into the word sheet.
- Parked: Tsav Rishon (hidden), sentence bank (off), "You speak as" (hidden).

## What's in this folder

```
index.html            the page (buttons and boxes) + a small loader that loads the data, then the code
styles.css            colours and layout
js/                   the app's code, one file per job (loaded in this order):
  helpers.js          small tools used everywhere
  state.js            what the practice screen remembers (topic, level, current sentence, score)
  verbs-and-topics.js each topic's verbs per level, binyanim, picking person and tense
  speech-input.js     the answer box and the "Hold to talk" mic
  sentences.js        getting the next sentence (ready-made bank, or Claude)
  word-help.js        tapping a word in the English sentence
  words.js            the master word list (data/words.json) and looking words up
  storage.js          saves sessions and word progress (cloud on claude.ai, this browser elsewhere)
  progress.js         word strengths, picking each sentence's words, level progress and unlocking
  grading.js          "Check my sentence" and the corrections
  history.js          practice sessions: the setup screen (category + level) and Session history
  screens.js          level buttons, moving between screens, the Back button
  vocab.js            My words: the Word list tab and adding words
  flashcards.js       My words as one list (myWordItems) + flashcards with spaced repetition
  vocab-mic.js        the Speak buttons on "Add a word"
  keyboard.js         the on-screen Hebrew keyboard
  conjugations.js     conjugation tables and conjugation practice
  binyanim.js         the Binyanim screen: the 7 binyanim, their verbs, tables, practice
  main.js             connects every button to the code above, then starts the app
data/
  verbs.json          the 500 verbs (from the "Hebrew verbs (500)" sheet)
  words.json          every word with its permanent id, level and categories (made by tools/make-words.js)
  word-ids.csv        each sheet word's id, to paste into an "id" column of the sheet
  topics.json         Mix + the 25 topics (focus options)
  app4-new-words.csv  the 105 draft words App 4 added, for the word sheet
  constitution.txt    the rules Claude follows when it writes a sentence
  bank/
    index.json        which topics have ready-made sentences, and in which file
    restaurant.json   56 ready-made Restaurant sentences
  conjugations.json   every form of each verb (made by tools/make-conjugations.js)
  binyan-models.json  each binyan's pattern with the root פ-ע-ל (same tool, --models)
  roots.json          the root (שורש) of every verb (same tool, --roots)
tools/
  make-words.js       builds data/words.json from your word sheet (download it as .xlsx, then:
                      node tools/make-words.js "Hebrew words (all types).xlsx"). Keeps every id.
  make-conjugations.js  asks Claude for the conjugation tables, checks them, saves them
local/
  server.js           helper for running the app on your own computer
  claude-local.js     connects the app to the helper when it runs on your computer
```

## Run it on your computer

You need, once:
- **Node.js** (free, nodejs.org): runs the helper.
- **Claude Code**, logged in with your Claude Pro account (code.claude.com/docs/en/setup).
  Check it works by typing `claude --version` in a terminal.

Then, every time:
1. Open this folder in VS Code.
2. Open the terminal: **Terminal → New Terminal**.
3. Type `node local/server.js` and press Enter.
4. Open **http://localhost:5173** in Chrome.
5. To stop, click in the terminal and press **Ctrl+C**.

### How the AI works on your computer
- Sentences and **Check my sentence**, ask Claude through Claude Code on your Pro login.
  No API key, no extra cost; it counts toward your normal Pro usage. Each request takes a few
  seconds longer than on claude.ai, because Claude Code starts up for each one.
- The helper removes any API key from its settings, so it can't accidentally bill an API account.
- For your own testing only: it runs on your computer alone and isn't for sharing with others.

### What's different from claude.ai
- **My words** saves in this browser only (on claude.ai it saves to your account).
- **The mic** uses Chrome's own speech recognition.

## The live app
Published on claude.ai as "Hebrew App 4" (App 3 is a separate artifact and is unchanged).
Changes you make here don't reach it until they're published again.
