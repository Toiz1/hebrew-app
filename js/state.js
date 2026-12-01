/* ============================================================
   state.js: what the practice screen remembers while the page is open.
   These variables are shared by several files, so they live here,
   in one place. (Each file keeps its own private variables at its top.)
   ============================================================ */

/* topicId: the chosen topic. level: 1 to 5 (see LEVELS in verbs-and-topics.js).
   view: "practice" or "list" (the Verb lists tab, hidden for now).
   hasItem: is a sentence on screen? reqId: goes up with every new sentence,
   so answers that arrive late for an older sentence are ignored. */
let topicId = "mix", level = 1, view = "practice", hasItem = false, reqId = 0;
/* Your place on the path (level) and your focus (topic) are remembered on this device,
   so the home screen's Continue card can start straight away. */
const PATH_KEY = 'hebrewPathV1';
try {
  const saved = JSON.parse(localStorage.getItem(PATH_KEY) || 'null');
  if (saved && saved.level >= 1 && saved.level <= 5) level = saved.level;
  if (saved && typeof saved.topic === 'string') topicId = saved.topic;
} catch (_) {}
function savePath(){ try { localStorage.setItem(PATH_KEY, JSON.stringify({level, topic: topicId})); } catch (_) {} }
const topic = () => topics.find(t => t.id === topicId);
const verbsNow = () => topic().levels[level - 1];

/* ---------- speaker gender (saved on this device) ---------- */
const GENDER_KEY = 'yallaSpeakerGender';
let gender = 'male'; /* picker hidden for now; to bring it back, read GENDER_KEY from localStorage again */
const personLabel = p => p === 'I' ? 'I (' + (gender === 'female' ? 'woman' : 'man') + ')' : p;

/* current: the sentence on screen (verb, person, tense, English, Hebrew...).
   lastKey: the last verb+person+tense, so the next one differs.
   count, totalMistakes, totalWords, graded: the running score. */
let current = null, lastKey = "", count = 0, totalMistakes = 0, totalWords = 0, graded = 0;

/* Connections from the page to the outside world, set when the app starts (main.js):
   claudeSample asks Claude; dict is claude.ai's dictation; webRec is Chrome's own
   speech recognition. Any of them can be null when it is not available here. */
let claudeSample = null, dict = null, webRec = null;
