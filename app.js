const V = s => s.split(';').map(x => { const [en, inf] = x.split('|'); return {en: en.trim(), inf: inf.trim()}; });
/* The data comes from the files in data/, loaded by index.html before this file runs (window.APP_DATA).
   Verbs: data/verbs.json, built from the master sheet "Hebrew verbs (500)". */
const VERB_DATA = APP_DATA.verbs.map(v => ({inf: v.hebrew, en: v.english, binyan: v.binyan, tier: v.common, tags: v.tags, fits: v.fits}));
const TOPIC_INFO = APP_DATA.topics;
/* A topic's verbs = its own tagged verbs + the core verbs that fit it.
   Levels widen the pool: 1 = most common verbs, 2 = common, 3 = all. */
function buildTopic(t){
  const byTier = (a, b) => a.tier - b.tier;
  const own = VERB_DATA.filter(v => v.tags.includes(t.id)).sort(byTier);
  const core = t.id === 'core' || t.id === 'weather' ? [] :
    VERB_DATA.filter(v => v.tags[0] === 'core' && !own.includes(v) && (v.fits === '*' || v.fits.includes(t.id))).sort(byTier);
  const upTo = (arr, n, min) => { const a = arr.filter(v => v.tier <= n); return a.length >= min ? a : arr.slice(0, Math.max(min, a.length)); };
  const levels = [1, 2, 3].map(n => {
    const lv = {own: n === 3 ? own : upTo(own, n === 1 ? 2 : 3, 6), core: upTo(core, n, 10)};
    const all = lv.own.concat(lv.core);
    all.own = lv.own; all.core = lv.core;
    return all;
  });
  return {id: t.id, name: t.name, setting: t.setting, levels};
}
const topics = TOPIC_INFO.map(buildTopic);
const VERB_BINYAN = Object.fromEntries(VERB_DATA.map(v => [v.inf, v.binyan]));
let topicId = "eating out", level = 1, view = "practice", hasItem = false, reqId = 0;
const topic = () => topics.find(t => t.id === topicId);
const verbsNow = () => topic().levels[level - 1];
const levelNames = ["Basic", "Medium", "Hard"];

/* ---------- binyan ---------- */
const BINYANIM = {paal: ["Pa'al", "פָּעַל"], nifal: ["Nif'al", "נִפְעַל"], piel: ["Pi'el", "פִּעֵל"], hifil: ["Hif'il", "הִפְעִיל"], hitpael: ["Hitpa'el", "הִתְפַּעֵל"]};
// Verbs whose infinitive starts with plain ל (no ה) are Pa'al unless listed here.
const PIEL = new Set(`לשלם לבקש לחכות לצרף לשריין לפצל לחשב לתקן לסלק לפנק לפצות לאכזב לעכב לוותר לשרת לנקות לפקד לתדרך לדווח לתרגל לצית לשבץ לתחקר לסמן לאבטח לסייר לפנות לתאם לאשר לפקח לצלצל לאחר לפספס לברר לאבד לבטל לסרב לקצר לגלות לוודא ללמד לברך לדקלם לשנן לפרש לצטט לקיים לקדש לסכם לנתח לנסח לדייק לבאר לתרץ לייעץ לאבחן לאשפז לצמצם לשקם לשחרר לספק לשוטט לחייב לממן לבזבז לצפות לקמץ לפזר לנהל לתכנן לארגן לעדכן לפטר לשתף לשכנע לפרסם לשווק לייצר למנות לקדם לייעל לגבש לתקשר לתעדף לגייס לשלב לייצג לאמץ לבקר לצלם לטייל לאכסן לחדש לדבר לחפש לסיים לנסות לקבל לקוות לשנות לפחד`.split(/\s+/));
// Hif'il verbs whose root starts with ת, so they look like Hitpa'el.
const HIFIL_T = new Set(["להתחיל", "להתאים", "להתמיד"]);
function binyanOf(inf){
  if (VERB_BINYAN[inf]) return BINYANIM[VERB_BINYAN[inf]];
  let k;
  if (inf.startsWith('להי')) k = 'nifal';
  else if (/^לה(ת|[שס]ת|צט|זד)/.test(inf) && !HIFIL_T.has(inf)) k = 'hitpael';
  else if (inf.startsWith('לה')) k = 'hifil';
  else k = PIEL.has(inf) ? 'piel' : 'paal';
  return BINYANIM[k];
}
/* Infinitives with full vowels (niqqud), shown at the top of the card and in the verb lists. Stored as "vowels" in data/verbs.json. */
const VOWELS = Object.fromEntries(APP_DATA.verbs.map(v => [v.hebrew, v.vowels || v.hebrew]));
const voweled = inf => VOWELS[inf] || inf;
function binyanTag(inf){
  const [en, he] = binyanOf(inf);
  const s = el('span', 'bin', 'Binyan: ' + en);
  s.appendChild(el('span', 'bhe', he));
  return s;
}
const levelRule = () => [
  "a basic, conversational English sentence of 6 to 9 words with one simple clause and very common words",
  "an everyday English sentence of 10 to 14 words that adds one extra detail, such as a reason, a time, or a condition (because, when, if)",
  "a more complex English sentence of 16 to 24 words with one or two subordinate clauses (although, which, so that, after) and richer, more formal vocabulary"
][level - 1];
const persons = ["I", "you (masc.)", "you (fem.)", "he", "she", "we", "they"];
const tenses = ["past", "present", "future"];
const pickPerson = () => { const r = Math.random(); return r < 0.28 ? "I" : r < 0.46 ? "you (masc.)" : r < 0.64 ? "you (fem.)" : r < 0.78 ? "we" : r < 0.86 ? "he" : r < 0.93 ? "she" : "they"; };
const pickTense = () => { const r = Math.random(); return r < 0.4 ? "past" : r < 0.7 ? "present" : "future"; };

/* ---------- speaker gender (saved on this device) ---------- */
const GENDER_KEY = 'yallaSpeakerGender';
let gender = 'male'; /* picker hidden for now; to bring it back, read GENDER_KEY from localStorage again */
const personLabel = p => p === 'I' ? 'I (' + (gender === 'female' ? 'woman' : 'man') + ')' : p;

/* ---------- sentence quality rules ---------- */
const LEVEL_WORDS = [[6, 9], [10, 14], [16, 24]];
const WORD_SLACK = 2;
const MAX_TRIES = 3;
const CHECK_NAMES = ["Hebrew grammar", "Native phrasing", "Verb conjugation", "Gender and number agreement", "Prepositions", "Logical meaning", "Natural English", "Meaning match", "Difficulty level", "Vocabulary in context", "Target verb clear in English"];
const CONSTITUTION = APP_DATA.constitution; /* from data/constitution.txt */

let current = null, lastKey = "", count = 0, totalMistakes = 0, totalWords = 0, graded = 0;
let claudeSample = null, dict = null, webRec = null;
let committed = "", goal = "", shown = "", typeTimer = null;
let listening = false;
function switchToKeyboard(){ kbMode = true; pressing = false; listening = false; updateMic(); focusForKeyboard('ans'); setStatus('This phone blocks the mic for this page. The keyboard is open: tap the microphone on it and pick Hebrew.'); }
let kbMode = false; /* no speech API in this view (e.g. phone app): Speak buttons open the keyboard and its mic instead */
function focusForKeyboard(id){ const el = document.getElementById(id); if (!el) return; el.focus(); try { el.setSelectionRange(el.value.length, el.value.length); } catch (_) {} }

const $ = id => document.getElementById(id);
const rand = arr => arr[Math.floor(Math.random() * arr.length)];
const setStatus = t => { $('status').textContent = t; $('emptyStatus').textContent = t; };
const notify = m => { if ($('vocabSection').style.display !== 'none') $('vStatus').textContent = m; else $('status').textContent = m; };
const joinText = (a, b) => a + (a && b && !/\s$/.test(a) && !/^\s/.test(b) ? ' ' : '') + b;
/* Keep only Hebrew letters, vowel marks, geresh (ג') and spaces. Anything else the speech engine
   produces (English, Arabic, digits, punctuation) is dropped. */
const hebrewOnly = t => String(t || '').replace(/[^א-ת֑-ׇ\s'׳״־-]/g, ' ').replace(/\s{2,}/g, ' ');
let dictRestart = false, webIgnore = false;
/* When the learner edits the box while the mic is on, restart listening so new speech
   is added on top of what is in the box now, and old speech never comes back. */
/* Editing the box while the mic is on stops the mic (old speech is thrown away).
   The learner taps Speak again to carry on from the edited text. Restarting the mic
   automatically is not reliable: phones only allow it straight after a tap. */
function restartListening(){
  if (!listening || vTarget) return;
  if (dict && dict.active()) { dictRestart = true; try { dict.stop(); } catch (_) {} }
  else if (webRec) { webIgnore = true; listening = false; try { webRec.stop(); } catch (_) {} }
  listening = false;
  updateMic();
  setStatus('Mic paused because you edited. Tap Speak to keep going.');
}
// A question mark is added only when the English sentence being practised ends with one.
const wantsQ = () => !!(current && /\?\s*$/.test(current.english || ''));
/* No punctuation is added to spoken answers (grading ignores punctuation anyway). */
const withQ = t => t.replace(/[\s?!.,;:\u05BE]+$/, '');
let lastPartial = '', lastInterim = '', sessionBase = '', sessionPrev = '';
/* Live words while you speak: settled words in normal text, words still being heard in grey. */
function showLive(finalText, interimText){
  const box = $('liveSpeech');
  box.textContent = '';
  const f = (finalText || '').trim(), i = (interimText || '').trim();
  if (!f && !i) { box.appendChild(el('span', 'lsWait', 'Listening… start speaking')); return; }
  if (f) box.appendChild(el('span', 'lsFinal', f));
  if (f && i) box.appendChild(document.createTextNode(' '));
  if (i) box.appendChild(el('span', 'lsInterim', i));
}
/* carry = words kept after a restart; undo = the text before they were kept. If the engine
   later sends one transcript that already contains them, drop the kept copy (no doubles). */
let carry = '', undo = '', dCarry = '', dUndo = '';
const covers = (kept, t) => !!kept && t.length >= kept.length && t.slice(0, 2) === kept.slice(0, 2);
/* After a pause some speech engines start a fresh, shorter transcript instead of
   finishing the old one. Spot that, so the earlier words are kept, not erased. */
function isRestart(prev, next){
  prev = (prev || '').trim(); next = (next || '').trim();
  return !!prev && !!next && next.length < prev.length && next.slice(0, 2) !== prev.slice(0, 2);
}

/* ---------- typewriter display ---------- */
function typeTick(){
  const g = Array.from(goal), s = Array.from(shown);
  let k = 0;
  while (k < g.length && k < s.length && g[k] === s[k]) k++;
  if (s.length > k) shown = goal; /* a correction: swap it in at once, never erase letter by letter */
  else if (k < g.length) shown = g.slice(0, k + 1).join('');
  else { clearInterval(typeTimer); typeTimer = null; }
  $('ans').value = shown;
}
function typeTo(text){
  goal = text;
  if (!typeTimer) typeTimer = setInterval(typeTick, 45);
}
function resetBox(text){
  committed = text; goal = text; shown = text;
  clearInterval(typeTimer); typeTimer = null;
  $('ans').value = text;
}

/* ---------- mic ---------- */
let liveTimer = null;
function updateMic(){
  const b = $('mic');
  b.classList.toggle('on', pressing);
  const live = $('liveSpeech');
  clearTimeout(liveTimer);
  if (pressing || listening) { if (live.hidden) showLive(committed, ''); live.hidden = false; }
  else if (!live.hidden) liveTimer = setTimeout(() => { if (!pressing && !listening) live.hidden = true; }, 1500); /* let the last words settle first */
  b.textContent = kbMode ? 'Speak (keyboard mic)' : (pressing ? 'Listening… let go to finish' : 'Hold to talk');
}
function setupDictation(){
  dict.onPartial(({text}) => {
    if (vTarget) { vSetText(joinText(vBase, vClean(text))); return; }
    if (dictRestart) return;
    const t = hebrewOnly(text).trim();
    if (!t) return; /* an empty update must not wipe what was heard */
    if (covers(dCarry, t)) { committed = dUndo; dCarry = ''; }
    else if (isRestart(lastPartial, t)) { dUndo = committed; dCarry = lastPartial; committed = joinText(committed, lastPartial).replace(/^\s+/, ''); }
    lastPartial = t;
    typeTo(withQ(joinText(committed, lastPartial)));
    showLive(committed, lastPartial);
  });
  dict.onFinal(({text}) => {
    if (vTarget) { vBase = joinText(vBase, vClean(text)).replace(/^\s+/, ''); vSetText(vBase); return; }
    if (dictRestart) return;
    const t = hebrewOnly(text).trim();
    if (t && covers(dCarry, t)) committed = dUndo;
    dCarry = '';
    committed = joinText(committed, t || lastPartial).replace(/^\s+/, '');
    lastPartial = '';
    typeTo(withQ(committed));
    showLive(committed, '');
  });
  dict.onState(({state, reason}) => {
    listening = state !== 'idle';
    if (listening && pendingStop && !vTarget) { pendingStop = false; try { dict.stop(); } catch (_) {} }
    if (vTarget) { vState(state, reason); return; }
    if (state === 'idle' && dictRestart) { dictRestart = false; lastPartial = ''; dCarry = ''; updateMic(); return; }
    if (state === 'idle' && lastPartial) {
      // Keep words that were heard but not yet settled when listening ended.
      committed = joinText(committed, lastPartial).replace(/^\s+/, '');
      lastPartial = '';
      typeTo(withQ(committed));
      showLive(committed, '');
    }
    updateMic();
    if (state !== 'idle') { setStatus('Listening… say the Hebrew sentence.'); return; }
    if (reason === 'not_granted') switchToKeyboard();
    else if (reason === 'unavailable') setStatus('Hebrew dictation is not available in this view. Type instead.');
    else if (reason === 'rate_limited') setStatus('The mic is busy. Wait a moment and tap Speak again.');
    else if (reason === 'upstream_error') setStatus('The mic stopped because of an error. Try again or type.');
  });
}
async function startDictation(){
  try {
    await dict.start({language: 'he'});
  } catch (e) {
    const code = e && e.code;
    if (code === 'unavailable' && webRec) { startWeb(); return; }
    if (code === 'not_granted') { switchToKeyboard(); return; }
    setStatus(
      code === 'not_granted' ? 'Microphone is not allowed for this page. Allow it, then tap Speak again.'
      : code === 'unavailable' ? 'Hebrew dictation is not available in this view. Type instead.'
      : code === 'rate_limited' ? 'The mic is busy. Wait a moment and tap Speak again.'
      : 'Could not start the mic. Type instead.'
    );
  }
}
function makeWebRecognizer(){
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return null;
  const r = new SR();
  r.lang = 'he-IL';
  r.continuous = true;
  r.interimResults = true;
  r.onresult = e => {
    if (webIgnore) return; /* old speech from before the learner edited the box */
    /* Rebuild this listening session's text from all its results, so nothing is lost or doubled. */
    let fin = '', interim = '';
    for (let i = 0; i < e.results.length; i++) {
      const piece = hebrewOnly(e.results[i][0].transcript).trim();
      if (e.results[i].isFinal) fin = joinText(fin, piece); else interim = joinText(interim, piece);
    }
    const cur = joinText(fin, interim).trim();
    if (!cur) return;
    if (covers(carry, cur)) { sessionBase = undo; carry = ''; }
    else if (isRestart(sessionPrev, cur)) { undo = sessionBase; carry = sessionPrev; sessionBase = joinText(sessionBase, sessionPrev).trim(); }
    sessionPrev = cur;
    committed = joinText(sessionBase, fin).trim();
    lastInterim = interim.trim();
    typeTo(withQ(joinText(sessionBase, cur).trim()));
    showLive(committed, interim);
  };
  r.onerror = e => {
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
      switchToKeyboard();
    } else if (e.error === 'language-not-supported') {
      listening = false; updateMic(); setStatus('This browser does not support Hebrew speech. Type instead.');
    } else if (e.error === 'network') {
      listening = false; updateMic(); setStatus('Speech did not connect. Check your connection, or use the microphone on your keyboard (pick Hebrew) instead.');
    } else if (e.error !== 'no-speech' && e.error !== 'aborted') {
      setStatus('Mic error: ' + e.error + '. Try again or type.');
    }
  };
  r.onend = () => {
    webIgnore = false;
    committed = joinText(sessionBase, sessionPrev).trim();
    sessionBase = committed; sessionPrev = ''; lastInterim = ''; carry = '';
    typeTo(withQ(committed));
    showLive(committed, '');
    if (listening) { try { r.start(); } catch (_) { listening = false; updateMic(); } }
    else updateMic();
  };
  return r;
}
function startWeb(){
  sessionBase = committed; sessionPrev = ''; carry = '';
  listening = true;
  try { webRec.start(); } catch (_) {}
  if (pendingStop) { pendingStop = false; listening = false; try { webRec.stop(); } catch (_) {} }
  updateMic();
  setStatus('Listening… say the Hebrew sentence.');
}
function micToggle(){
  if (listening) {
    if (dict && dict.active()) dict.stop();
    else if (webRec) { listening = false; webRec.stop(); updateMic(); }
    return;
  }
  committed = (goal || $('ans').value).trim().replace(/\?+$/, '');
  goal = committed; shown = committed; lastPartial = ''; lastInterim = ''; dCarry = ''; carry = '';
  dictRestart = false; webIgnore = false; /* a fresh tap always starts clean */
  setStatus('');
  if (dict) { startDictation(); return; }
  if (webRec) { startWeb(); return; }
  setStatus('Speaking is not available in this view. Type instead.');
}

/* Hold to talk: the mic is on only while Speak (or the space bar) is held down.
   Letting go always stops it. There is no tap-to-toggle mode. */
let pressing = false, pendingStop = false;
function pressMic(){
  if (pressing || kbMode) return;
  pressing = true;
  pendingStop = false;
  if (!listening) micToggle();
  updateMic();
}
function releaseMic(){
  if (!pressing) return;
  pressing = false;
  if (listening) micToggle();
  else pendingStop = true; /* the mic was still starting: stop it the moment it turns on */
  updateMic();
}
const micBtn = $('mic');
micBtn.addEventListener('pointerdown', e => { e.preventDefault(); try { micBtn.setPointerCapture(e.pointerId); } catch (_) {} pressMic(); });
micBtn.addEventListener('pointerup', releaseMic);
micBtn.addEventListener('pointercancel', releaseMic);
micBtn.addEventListener('contextmenu', e => e.preventDefault());
micBtn.addEventListener('click', () => { if (kbMode) { focusForKeyboard('ans'); setStatus('Keyboard is open. Tap the microphone on it and pick Hebrew, then speak.'); } });
micBtn.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); pressMic(); } });
micBtn.addEventListener('keyup', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); releaseMic(); } });
/* Space inside the answer box: a quick tap types a space as usual. Held for a moment,
   it becomes hold-to-talk: the stray space is removed and the box is deselected,
   so nothing more is typed while you speak. Tap the box again to type. */
let ansSpace = null;
$('ans').addEventListener('keydown', e => {
  if (e.key !== ' ') return;
  if (e.repeat) { e.preventDefault(); return; } /* never auto-repeat spaces */
  const box = $('ans');
  const before = box.value, caret = box.selectionStart, caretEnd = box.selectionEnd;
  ansSpace = {before, caret, caretEnd, held: false, timer: setTimeout(() => {
    if (!ansSpace) return;
    ansSpace.held = true;
    box.value = before;
    committed = goal = shown = before;
    box.blur();
    pressMic();
  }, 350)};
});
$('ans').addEventListener('keyup', e => {
  if (e.key !== ' ' || !ansSpace) return;
  clearTimeout(ansSpace.timer);
  const held = ansSpace.held;
  ansSpace = null;
  if (held) releaseMic();
});
document.addEventListener('keyup', e => {
  /* the box was deselected while holding, so its own keyup never comes */
  if (e.key === ' ' && ansSpace && ansSpace.held) { clearTimeout(ansSpace.timer); ansSpace = null; e.preventDefault(); releaseMic(); }
}, true);
/* Space bar anywhere on the practice screen, unless you are typing in a box */
const typingIn = t => t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
document.addEventListener('keydown', e => {
  if (e.key !== ' ' || e.repeat || typingIn(e.target) || e.target === micBtn) return;
  if ($('verbSection').style.display === 'none' || $('practiceView').style.display === 'none') return;
  e.preventDefault(); pressMic();
});
document.addEventListener('keyup', e => {
  if (e.key !== ' ' || typingIn(e.target) || e.target === micBtn) return;
  if (pressing) { e.preventDefault(); releaseMic(); }
});

/* ---------- items ---------- */
function itemPrompt(v, p, t, kind, prevProblems){
  return `${CONSTITUTION}

---

THIS REQUEST
Learner's gender: ${gender === 'female' ? 'female' : 'male'} (the learner is the speaker of every "I" sentence).
Target verb: ${v.inf} (English "${v.en}").
Setting: ${topic().setting}.
Preferred subject: ${p}. Preferred tense: ${t}.
Level: ${levelNames[level - 1]}, which means ${levelRule()}.
Sentence type: ${kind}.${prevProblems ? '\nA previous attempt was rejected for: ' + prevProblems + '. Write a different sentence that fixes this.' : ''}

Respond with ONLY a JSON object, no preamble and no markdown fences, with the fields in this order:
{"skip": false, "skip_reason": "", "context": "<who talks to whom>", "person": "<one of: I, you (masc.), you (fem.), he, she, we, they>", "tense": "<past, present, or future>", "hebrew": "<the Hebrew sentence, written first>", "english": "<what a native English speaker would naturally say>", "hebrew_shaped": "<English that follows the Hebrew word by word>", "words": [{"en": "<a word or short phrase exactly as it appears in the English line>", "he": "<its Hebrew equivalent as used in your Hebrew sentence, in dictionary form (singular noun, infinitive verb, masculine singular adjective), with full niqqud>", "type": "<noun, verb, adjective, phrase, or other>"}], "note": "<short note on formal vs everyday Hebrew, or empty>", "checks": [<11 booleans, one per quality-control check, in order>]}
"words": word help for the learner. Always include the English word for the target verb first, with "type": "verb" and "he" set to the target verb's infinitive. Then list 1 to 3 more words or short phrases from the English line that a learner may not know how to say in Hebrew: nouns first, then useful adjectives or phrases. Leave out pronouns, articles, and tiny words such as "is", "to", "at", "the". Each "en" must appear exactly, letter for letter, in the English line.
If you skip, return the same JSON with "skip": true and a short "skip_reason"; the other fields may be empty.`;
}
/* Rules the app checks itself, without asking Claude. Returns a list of problems (empty = passed). */
function codeProblems(o, kind){
  const out = [];
  const he = String((o && o.hebrew) || '').trim(), en = String((o && o.english) || '').trim();
  if (!he || !en) return ['missing sentence'];
  if (!/[א-ת]/.test(he)) out.push('no Hebrew letters in the Hebrew');
  if (/[A-Za-z]/.test(he)) out.push('English letters in the Hebrew');
  if (/[֐-׿]/.test(en)) out.push('Hebrew letters in the English');
  const heQ = /\?["'”׳]*\s*$/.test(he), enQ = /\?["'”]*\s*$/.test(en);
  if (kind === 'question' && (!heQ || !enQ)) out.push('should be a question ending with "?"');
  if (kind === 'statement' && (heQ || enQ)) out.push('should be a statement, not a question');
  const n = en.split(/\s+/).filter(w => /[A-Za-z0-9]/.test(w)).length;
  const [lo, hi] = LEVEL_WORDS[level - 1];
  if (n < lo - WORD_SLACK || n > hi + WORD_SLACK) out.push(`${n} English words (this level needs ${lo} to ${hi})`);
  const shaped = String((o && o.hebrew_shaped) || '').trim();
  if (!shaped) out.push('missing the Hebrew-style English line');
  else if (/[֐-׿]/.test(shaped)) out.push('Hebrew letters in the Hebrew-style line');
  const checks = Array.isArray(o.checks) ? o.checks : [];
  if (checks.length < CHECK_NAMES.length) out.push('quality checks missing');
  checks.slice(0, CHECK_NAMES.length).forEach((c, i) => { if (c !== true) out.push('failed check: ' + CHECK_NAMES[i].toLowerCase()); });
  return out;
}
function parseJSON(text){
  const a = text.indexOf('{'), b = text.lastIndexOf('}');
  if (a < 0 || b < 0) throw new Error('No JSON in reply');
  return JSON.parse(text.slice(a, b + 1));
}
/* keepVerb: switching level keeps the same verb and only makes a new sentence. */
function pickIngredients(keepVerb){
  let v, p, t, key, tries = 0;
  do {
    const pool = verbsNow();
    /* 65% the topic's own verbs, 35% core verbs that fit it */
    v = keepVerb || rand(pool.own && pool.own.length && pool.core && pool.core.length ? (Math.random() < 0.65 ? pool.own : pool.core) : pool);
    tries++;
    p = pickPerson(); t = pickTense();
    key = v.en + p + t;
  } while ((key === lastKey && tries < 20) || (v.en === "to be" && t === "present"));
  lastKey = key;
  return {v, p, t, kind: Math.random() < 0.4 ? 'question' : 'statement'};
}
function showIngredients(c){
  hideWord();
  $('verbHe').textContent = voweled(c.v.inf);
  $('verbHe').onclick = () => toggleWord({he: voweled(c.v.inf), en: c.v.en, type: 'verb'}, $('verbHe'), 'verbPop', true);
  $('verbEn').textContent = c.v.en;
  $('verbEn').appendChild(binyanTag(c.v.inf));
  $('who').textContent = `${personLabel(c.p)} · ${c.t} tense` + (c.kind === 'question' ? ' · question' : '');
}
/* ---------- ready-made sentence bank: instant, and uses no Claude allowance ----------
   Written and checked ahead of time against the constitution (male speaker).
   Topics or levels with no bank sentences still generate live, exactly as before. */
const BANK = APP_DATA.bank; /* {topic id: [sentences]}, one file per topic in data/bank/ */
Object.keys(BANK).forEach(k => { BANK[k] = BANK[k].filter(s => VERB_DATA.some(v => v.inf === s.verb)); });
const bankUsed = {};
let lastBank = null;
const bankList = () => gender === 'male' && BANK[topicId] ? BANK[topicId].filter(s => s.level === level) : [];
/* keepVerb: prefer that verb. strict: only that verb (the "new sentence, same verb" button); none left means live. */
function pickBank(keepVerb, strict){
  const list = bankList();
  if (!list.length) return null;
  const key = topicId + '|' + level;
  const used = bankUsed[key] || (bankUsed[key] = new Set());
  const fresh = list.filter(s => !used.has(s) && s !== lastBank);
  let pool = keepVerb ? fresh.filter(s => s.verb === keepVerb.inf) : [];
  if (!pool.length) {
    if (strict) return null;
    pool = fresh;
  }
  if (!pool.length) { used.clear(); pool = list.filter(s => s !== lastBank); } /* every sentence seen: start a new round */
  if (!pool.length) pool = list;
  const s = rand(pool);
  used.add(s); lastBank = s;
  return s;
}
const bankIng = s => ({v: VERB_DATA.find(v => v.inf === s.verb), p: s.person, t: s.tense, kind: s.kind});
const bankReply = s => ({person: s.person, tense: s.tense, context: s.context, english: s.english, hebrew: s.hebrew, hebrew_shaped: s.hebrew_shaped, note: s.note || '', words: s.words});

/* ---------- background loading: the next sentence is made while you work on this one ---------- */
let pre = null; /* {key, ing, promise}: the next sentence for this topic, level and gender */
const preKey = () => [topicId, level, gender].join('|');
/* Up to MAX_TRIES attempts. A skip gets new ingredients; a failed check retries with the reason. */
async function makeItem(keepVerb, startIng, stale, onSkip){
  let ing = startIng, best = null, prev = '', lastErr = null, skipped = 0;
  for (let i = 0; i < MAX_TRIES; i++) {
    let o;
    try {
      const r = await claudeSample(itemPrompt(ing.v, ing.p, ing.t, ing.kind, prev), {cache: false});
      if (stale()) return null;
      o = parseJSON(r.text);
    } catch (err) {
      if (stale()) return null;
      lastErr = err;
      if (err && (err.code === 'rate_limited' || err.code === 'not_granted')) break;
      continue;
    }
    if (o && o.skip) { skipped++; ing = pickIngredients(keepVerb && skipped < 2 ? keepVerb : null); if (onSkip) onSkip(ing); prev = ''; continue; }
    const problems = codeProblems(o, ing.kind);
    if (!best || problems.length < best.problems.length) best = {o, ing, problems};
    if (!problems.length) break;
    prev = problems.join('; ');
  }
  return {best, skipped, lastErr};
}
let preWait = 0, busyMain = 0;
function startPrefetch(){
  if (!claudeSample || !gender || pre || Date.now() < preWait || bankList().length) return; /* bank topics need no background loading */
  const key = preKey(), ing = pickIngredients(null);
  const entry = {key, ing, promise: null};
  const timeout = new Promise(res => setTimeout(() => res(null), 45000)); /* never wait on a stuck call */
  entry.promise = Promise.race([makeItem(null, ing, () => preKey() !== key, null), timeout]).catch(() => null).then(res => {
    if (!res || !res.best) { /* failed: forget it, wait a moment, and the keeper below will try again */
      if (pre === entry) pre = null;
      preWait = Date.now() + (res && res.lastErr && res.lastErr.code === 'rate_limited' ? 30000 : 3000);
    }
    return res;
  });
  pre = entry;
}
/* Keeper: whenever a sentence is on screen and none is loading in the background, start one. */
setInterval(() => {
  if (!hasItem || pre || busyMain || document.hidden) return;
  if ($('verbSection').style.display === 'none' || $('practiceView').style.display === 'none') return;
  if ($('english').textContent.startsWith('Creating')) return;
  startPrefetch();
}, 1500);
let curVerb = null;
async function nextItem(keepVerb, strict){
  busyMain++;
  try { return await nextItemInner(keepVerb, strict); } finally { busyMain--; }
}
async function nextItemInner(keepVerb, strict){
  if (!gender) { setStatus('First choose Man or Woman under "You speak as", so the Hebrew matches you.'); return; }
  count++;
  const myReq = ++reqId;
  hasItem = true; syncPractice();
  $('count').textContent = `${topic().name} · Level ${level}`;
  const bs = pickBank(keepVerb, strict); /* a ready-made sentence, if this topic and level have one */
  if (bs) $('count').textContent += ' · instant';
  const ready = !bs && !keepVerb && pre && pre.key === preKey() ? pre : null; /* the sentence we already started making */
  pre = null;
  let ing = bs ? bankIng(bs) : ready ? ready.ing : pickIngredients(keepVerb);
  curVerb = ing.v;
  showIngredients(ing);
  $('english').textContent = 'Creating a sentence…';
  hideWord(); $('wordHint').hidden = true;
  $('ctx').textContent = '';
  $('shapedBtn').hidden = true; $('shaped').hidden = true;
  resetBox('');
  setStatus('');
  setFix(null);
  { const pv = $('practiceView'), top = pv.getBoundingClientRect().top; if (top < 0) window.scrollTo({top: window.scrollY + top - 12, behavior: 'smooth'}); }
  $('next').disabled = false; /* always allowed: a newer request makes older ones ignore their results (reqId) */
  current = Object.assign({english: '', hebrew: '', note: '', context: ''}, ing);
  if (bs) { applyItem({o: bankReply(bs), ing, problems: []}); return; }
  if (!claudeSample) { $('english').textContent = 'Practice sentences need permission to use Claude. Allow it and try again.'; $('next').disabled = false; return; }

  let res = null;
  if (ready) { try { res = await ready.promise; } catch (_) { res = null; } if (myReq !== reqId) return; if (res && !res.best) res = null; }
  if (!res) {
    res = await makeItem(keepVerb, ing, () => myReq !== reqId, g => { ing = g; curVerb = g.v; showIngredients(g); });
    if (!res || myReq !== reqId) return;
  }
  const {best, skipped, lastErr} = res;

  if (!best) {
    const code = lastErr && lastErr.code;
    $('english').textContent = code === 'rate_limited' ? 'Claude is busy, or a usage limit may have been reached. Wait a bit, then tap Next sentence.'
      : code === 'not_granted' ? 'Sentences need your permission to use Claude. Allow it, then tap Next sentence.'
      : skipped ? 'No sentence passed every quality check this time. Tap Next sentence to try again.'
      : 'The sentence did not come through' + (code ? ' (' + code + ')' : '') + '. Tap Next sentence to try again.';
    $('next').disabled = false;
    return;
  }
  applyItem(best);
}
/* Show a finished sentence, whether it came from the bank or from Claude. */
function applyItem(best){
  const o = best.o, g = best.ing;
  current = {
    v: g.v, kind: g.kind,
    p: persons.includes(o.person) ? o.person : g.p,
    t: tenses.includes(o.tense) ? o.tense : g.t,
    context: String(o.context || ''),
    english: String(o.english || '').trim(),
    hebrew: String(o.hebrew || '').trim(),
    note: String(o.note || '').trim(),
    shaped: String(o.hebrew_shaped || '').trim(),
    words: cleanWords(o.words, String(o.english || ''))
  };
  showIngredients(current);
  $('ctx').textContent = current.context;
  showEnglish(current.english, current.words);
  if (current.shaped) { $('shapedBtn').textContent = 'Hint: how Hebrew says it'; $('shapedBtn').hidden = false; }
  if (best.problems.length) setStatus('Heads up: this sentence did not pass every check (' + best.problems.join(', ') + '). Treat it with caution, or tap Next sentence after checking.');
  startPrefetch();
}

/* ---------- word help: tap a word in the English line ---------- */
const plainHe = t => String(t || '').replace(/[֑-ׇ]/g, '').trim();
function cleanWords(list, english){
  if (!Array.isArray(list)) return [];
  const low = english.toLowerCase(), seen = new Set();
  return list.map(w => ({en: String((w && w.en) || '').trim(), he: String((w && w.he) || '').trim(), type: String((w && w.type) || 'other').trim().toLowerCase()}))
    .filter(w => w.en && /[א-ת]/.test(w.he) && !/[A-Za-z]/.test(w.he) && low.includes(w.en.toLowerCase()) && !seen.has(w.en.toLowerCase()) && seen.add(w.en.toLowerCase()))
    .slice(0, 5);
}
/* Spelling with vowels drops some yods and vavs (לְהִתְיַשֵּׁב vs להתיישב), so compare without them. */
const sameHe = (a, b) => plainHe(a).replace(/[יו]/g, '') === plainHe(b).replace(/[יו]/g, '');
const isTargetWord = w => !!(current && current.v && w && w.type === 'verb' && sameHe(w.he, current.v.inf));
function showEnglish(text, words){
  const box = $('english');
  box.textContent = '';
  const line = el('span');
  const low = text.toLowerCase(), marks = [];
  (words || []).forEach(w => {
    const re = new RegExp('(^|[^A-Za-z])(' + w.en.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')(?![A-Za-z])');
    const m = re.exec(low);
    if (!m) return;
    const start = m.index + m[1].length, end = start + w.en.length;
    if (marks.some(k => start < k.end && end > k.start)) return;
    marks.push({start, end, w, target: isTargetWord(w)});
  });
  /* If the reply did not list the target verb, find it from its English meaning ("to call (on the phone)" -> "call..."). */
  if (current && current.v && !marks.some(k => k.target)) {
    const stems = current.v.en.replace(/\([^)]*\)/g, ' ').split('/').map(x => x.trim().replace(/^to\s+/i, '').split(/\s+/)[0]).filter(x => x && x.length > 1);
    for (const st of stems) {
      const stem = st.toLowerCase().length > 4 ? st.toLowerCase().slice(0, st.length - 1) : st.toLowerCase();
      const m = new RegExp('(^|[^a-z])(' + stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?:s|es|[a-z]?ed|[a-z]?ing|d)?)(?![a-z])', 'i').exec(text);
      if (!m) continue;
      const start = m.index + m[1].length, end = start + m[2].length;
      const clash = marks.findIndex(k => start < k.end && end > k.start);
      if (clash >= 0) marks.splice(clash, 1);
      marks.push({start, end, w: null, target: true});
      break;
    }
  }
  marks.sort((a, b) => a.start - b.start);
  let at = 0;
  marks.forEach(k => {
    if (k.start > at) line.appendChild(document.createTextNode(text.slice(at, k.start)));
    if (k.target) line.appendChild(el('span', 'targetWord', text.slice(k.start, k.end)));
    else {
      const b = el('button', 'wordTip', text.slice(k.start, k.end));
      b.type = 'button';
      b.dataset.he = k.w.he;
      if (inVocab(k.w.he)) lockWord(b);
      else b.onclick = () => toggleWord(k.w, b);
      line.appendChild(b);
    }
    at = k.end;
  });
  if (at < text.length) line.appendChild(document.createTextNode(text.slice(at)));
  box.appendChild(line);
  $('wordHint').hidden = !marks.length;
}
let openTip = null;
function hideWord(){
  if (openTip) openTip.classList.remove('on');
  openTip = null;
  ['wordPop', 'verbPop'].forEach(id => { $(id).hidden = true; $(id).textContent = ''; });
  const pill = document.getElementById('reviewPill');
  if (pill && pill.parentNode) pill.parentNode.removeChild(pill);
}
const inVocab = he => vwords.some(v => plainHe(v.he) === plainHe(he));
/* A word already in My vocab no longer shows its Hebrew: the learner should recall it. */
function lockWord(btn){
  btn.onclick = () => {
    if (openTip === btn) { hideWord(); return; }
    hideWord();
    openTip = btn; btn.classList.add('on');
    /* a small floating pill just under the word, like an app tooltip */
    const box = $('english');
    const pill = el('button', 'reviewPill', 'Review card →');
    pill.id = 'reviewPill';
    pill.onclick = e => { e.stopPropagation(); openCard(btn.dataset.he); };
    pill.style.left = (btn.offsetLeft + btn.offsetWidth / 2) + 'px';
    pill.style.top = (btn.offsetTop + btn.offsetHeight + 6) + 'px';
    box.appendChild(pill);
    clearTimeout(pillTimer);
    pillTimer = setTimeout(() => { if (openTip === btn) hideWord(); }, 4000);
  };
}
let pillTimer = null;
function toggleWord(w, btn, popId, buttonsOnly){
  if (openTip === btn) { hideWord(); return; }
  hideWord();
  openTip = btn; btn.classList.add('on');
  const pop = $(popId || 'wordPop');
  if (!buttonsOnly) {
    pop.appendChild(el('div', 'wpHe', w.he));
    pop.appendChild(el('div', 'wpEn', w.en + (w.type ? ' · ' + w.type : '')));
  }
  const row = el('div', 'wpRow');
  const hear = el('button', '', 'Hear it');
  hear.onclick = () => speak(w.he);
  const add = el('button', 'primary', '+ Add to My vocab');
  const markAdded = () => {
    add.textContent = '✓ Review this card'; add.className = 'added'; add.disabled = false;
    add.onclick = () => openCard(w.he);
    if (btn.classList.contains('wordTip')) { btn.dataset.he = w.he; lockWord(btn); }
  };
  add.onclick = async () => {
    add.disabled = true;
    const type = ['noun', 'verb', 'adjective', 'phrase'].includes(w.type) ? w.type : 'other';
    const ok = await saveVocab({kind: 'vocab', he: w.he, en: w.en, type, note: 'From practice: ' + topic().name, createdAt: Date.now()});
    if (ok === true) markAdded();
    else { add.disabled = false; add.textContent = ok || 'Could not save. Try again.'; }
  };
  if (inVocab(w.he)) markAdded();
  row.appendChild(hear); row.appendChild(add);
  pop.appendChild(row);
  pop.hidden = false;
}

/* ---------- grading (only on click) ---------- */
function gradingPrompt(text){
  return `You are a patient Hebrew teacher. The learner was given this English sentence and had to say it in Hebrew:
English: "${current.english}"
Target verb: ${current.v.inf} (English "${current.v.en}"), subject ${personLabel(current.p)}, tense ${current.t}.
The learner is ${gender === 'female' ? 'a woman' : 'a man'}, so first-person forms must use ${gender === 'female' ? 'feminine' : 'masculine'} agreement.
Setting: ${topic().setting}. Context: ${current.context || 'a conversation'}.
Sentence type: ${current.kind}.
A reference translation is: "${current.hebrew}". Accept any correct Hebrew that carries the same meaning.

Learner's Hebrew (it came from speech recognition, so ignore missing niqqud, punctuation and small slips that are clearly from speech): "${text}"

The target verb ${current.v.inf} is in binyan ${binyanOf(current.v.inf)[0]}. Use this binyan name.
VERB LESSON: if the learner left out the target verb, or conjugated it wrongly (wrong binyan, wrong tense, wrong person, wrong gender or number, or a wrong form), fill "verb_lesson" to teach how the binyan works. If the learner's target verb form was fully correct (or they used another verb that is correct and natural), set "verb_lesson" to null.
In the verb lesson:
- "rule": two or three plain-English sentences on how ${binyanOf(current.v.inf)[0]} builds the ${current.t} tense for ${personLabel(current.p)} (its prefix, vowel pattern and ending) and how that differs from the other two tenses.
- "forms": the past, present and future of BOTH the model root פ-ע-ל in ${binyanOf(current.v.inf)[0]} and the target verb, for ${personLabel(current.p)} (for present tense use the form that matches that subject's gender and number), all with full niqqud.
- "note": if the target verb's root is irregular (a guttural letter, a weak letter like י ו נ ה, or a doubled letter) and so does not follow the model exactly, say in one sentence what changes. Otherwise use an empty string.
Double-check every form in the lesson. Never invent a form.

Go word by word through the learner's sentence. A word is wrong if it is ungrammatical, has the wrong verb form for the person and tense, has wrong gender or agreement, has a spelling that changes the word or how it is pronounced, or does not fit the meaning. Count every wrong word, and every word that is missing from the learner's sentence, as a mistake.
CONSISTENCY: "corrected" must be built from exactly the "correct" spellings you give in your_words (standard full spelling, for example צילמתי with a yod), same letters, same order. "corrected_vowels" must be that same sentence with niqqud added and no letter changed.
SPELLING TIPS: if a word is right in meaning, grammar and pronunciation and differs from the standard spelling ONLY by a missing or extra yod or vav (full vs. short spelling) or by missing niqqud, it is NOT a mistake. Set "ok": true for it, do not count it in mistake_count, and add an entry to "spelling_tips" with the learner's word, the standard spelling, and a one-sentence tip. Use an empty array if there are none.

Respond with ONLY a JSON object, no preamble and no markdown fences, in exactly this shape:
{"mistake_count": <integer>, "word_count": <integer, number of words in the correct sentence>, "your_words": [{"word": "<each word the learner wrote, in order>", "ok": true or false, "correct": "<the correct word, or the same word if ok>"}], "missing_words": ["<any correct words the learner left out>"], "corrected": "<the correct Hebrew sentence>", "corrected_vowels": "<the same correct sentence written with full niqqud (vowel marks) on every word, exactly as it should be pronounced, for example מַיִם (mayim) and never מים>", "corrected_translation": "<English meaning>", "mistakes": [{"problem": "<what the learner did wrong>", "fix": "<the correct form>", "why": "<the grammar rule in one or two sentences>"}], "verb_lesson": null or {"root": "<root letters of the target verb, separated by hyphens>", "learner_form": "<the verb form the learner used, or an empty string if they left it out>", "correct_form": "<the correct form with niqqud>", "rule": "<see above>", "forms": [{"tense": "past", "model": "<פ-ע-ל form>", "verb": "<target verb form>"}, {"tense": "present", "model": "...", "verb": "..."}, {"tense": "future", "model": "...", "verb": "..."}], "note": "<irregular root note or empty string>"}, "spelling_tips": [{"word": "<the learner's spelling>", "correct": "<the standard spelling>", "tip": "<one short sentence>"}], "encouragement": "<one short sentence>"}
Use an empty array for mistakes if there are none. Write all explanations in English.`;
}

function el(tag, cls, text){
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

function setFix(obj){
  const body = $('fixbody');
  body.textContent = '';
  if (!obj) { body.className = 'placeholder'; body.textContent = 'Your corrections will appear here after you check your sentence.'; return; }
  body.className = '';

  const mc = Math.max(0, Math.round(Number(obj.mistake_count) || 0));
  const wc = Math.max(1, Math.round(Number(obj.word_count) || 1));
  const ratio = (wc - mc) / wc;
  body.appendChild(el('div', 'sum ' + (ratio >= .85 ? 'good' : ratio >= .6 ? 'mid' : 'low'), `${mc} mistake${mc === 1 ? '' : 's'} out of ${wc} words`));

  const words = Array.isArray(obj.your_words) ? obj.your_words : [];
  body.appendChild(el('div', 'sec', 'Your sentence (wrong words in red)'));
  const old = el('div', 'line');
  words.forEach((w, i) => {
    const span = el('span', w.ok ? '' : 'wrong', w.word || '');
    old.appendChild(span);
    if (i < words.length - 1) old.appendChild(document.createTextNode(' '));
  });
  body.appendChild(old);

  body.appendChild(el('div', 'sec', 'Corrected sentence'));
  body.appendChild(el('div', 'line', obj.corrected_vowels || obj.corrected || ''));
  body.appendChild(el('div', 'trans', obj.corrected_translation || ''));
  const hear = el('button', '', 'Hear correction');
  hear.onclick = () => speak(obj.corrected_vowels || obj.corrected || '');
  body.appendChild(hear);

  body.appendChild(el('div', 'sec', 'Word by word (arrow points to the correct word)'));
  const pairs = el('div', 'pairs');
  words.forEach(w => {
    const p = el('div', 'pair');
    if (w.ok) {
      p.appendChild(el('span', 'ok', '✓ ' + (w.word || '')));
    } else {
      p.appendChild(el('span', 'wrong', w.word || ''));
      p.appendChild(el('span', 'arrow', '→'));
      p.appendChild(el('span', 'fixed', w.correct || '(remove)'));
    }
    pairs.appendChild(p);
  });
  (Array.isArray(obj.missing_words) ? obj.missing_words : []).forEach(m => {
    const p = el('div', 'pair');
    p.appendChild(el('span', 'arrow', '+'));
    p.appendChild(el('span', 'fixed', m));
    pairs.appendChild(p);
  });
  body.appendChild(pairs);

  (Array.isArray(obj.spelling_tips) ? obj.spelling_tips : []).forEach(t => {
    if (!t || !t.word || !t.correct) return;
    const d = el('div', 'tip');
    const h = el('b', '', 'Spelling tip (not counted as a mistake)');
    d.appendChild(h);
    const line = el('div', 'heb', t.word + ' → ' + t.correct);
    d.appendChild(line);
    if (t.tip) d.appendChild(el('div', '', t.tip));
    body.appendChild(d);
  });

  const mistakes = Array.isArray(obj.mistakes) ? obj.mistakes : [];
  mistakes.forEach(m => {
    const d = el('div', 'mistake');
    d.appendChild(el('b', '', 'What you did wrong: ' + (m.problem || 'Mistake')));
    d.appendChild(el('div', '', 'Correct form: ' + (m.fix || '')));
    d.appendChild(el('div', '', m.why || ''));
    body.appendChild(d);
  });
  const vl = obj.verb_lesson;
  if (vl && typeof vl === 'object' && Array.isArray(vl.forms) && vl.forms.length) body.appendChild(verbLesson(vl));
  if (current && current.note) {
    body.appendChild(el('div', 'sec', 'Note'));
    body.appendChild(el('div', 'trans', current.note));
  }
  if (obj.encouragement) body.appendChild(el('div', 'enc', obj.encouragement));

}

/* Binyan lesson shown when the learner got the target verb wrong */
function verbLesson(vl){
  const [bEn, bHe] = binyanOf(current.v.inf);
  const d = el('div', 'vlesson');
  d.appendChild(el('div', 'vlh', `Verb lesson · Binyan ${bEn} (${bHe})`));
  d.appendChild(el('div', 'vlsub', `${current.v.inf} · root ${vl.root || '?'} · ${personLabel(current.p)}, ${current.t} tense`));
  if (vl.correct_form) d.appendChild(el('div', 'vlsub', (vl.learner_form ? `You said ${vl.learner_form} → ` : 'Missing verb → ') + `correct: ${vl.correct_form}`));
  if (vl.rule) d.appendChild(el('div', 'vlrule', vl.rule));
  const tb = el('table');
  const hr = el('tr');
  ['Tense', `Model פ-ע-ל (${bEn})`, current.v.inf].forEach(h => hr.appendChild(el('th', '', h)));
  tb.appendChild(hr);
  vl.forms.forEach(f => {
    const tr = el('tr', String(f.tense).toLowerCase() === current.t ? 'need' : '');
    tr.appendChild(el('td', '', f.tense || ''));
    tr.appendChild(el('td', 'h', f.model || ''));
    tr.appendChild(el('td', 'h', f.verb || ''));
    tb.appendChild(tr);
  });
  d.appendChild(tb);
  if (vl.note) d.appendChild(el('div', 'vlnote', vl.note));
  return d;
}

/* Make the corrected sentence agree with the word-by-word list, and make sure the vowelled copy has the same letters. */
const stripN = s => String(s || '').replace(/[֑-ׇ]/g, '').replace(/[^א-ת\s]/g, '').replace(/\s+/g, ' ').trim();
async function reconcileFix(obj){
  const ws = Array.isArray(obj.your_words) ? obj.your_words : [];
  const miss = Array.isArray(obj.missing_words) ? obj.missing_words : [];
  if (ws.length && !miss.length) {
    const std = {};
    (Array.isArray(obj.spelling_tips) ? obj.spelling_tips : []).forEach(t => { if (t && t.word && t.correct) std[t.word] = t.correct; });
    const fromWords = ws.map(w => (w.ok ? (std[w.word] || w.word) : w.correct) || '').filter(Boolean).join(' ');
    if (stripN(fromWords) && stripN(fromWords) !== stripN(obj.corrected)) { obj.corrected = fromWords; obj.corrected_vowels = ''; }
  }
  if (obj.corrected_vowels && stripN(obj.corrected_vowels) !== stripN(obj.corrected)) obj.corrected_vowels = '';
  if (!obj.corrected_vowels && obj.corrected && claudeSample) {
    try {
      const r = await claudeSample('Add full niqqud (vowel marks) to every word of this Hebrew sentence, exactly as it should be pronounced. Do not add, remove or change any letter. Reply with only the vowelled sentence, nothing else.\n' + obj.corrected, {cache: false});
      const t = String(r.text || '').trim().replace(/^["\'`]+|["\'`]+$/g, '');
      if (stripN(t) === stripN(obj.corrected)) obj.corrected_vowels = t;
    } catch (_) {}
  }
  return obj;
}

async function check(){
  const text = (goal || $('ans').value).trim();
  if (!text) { setStatus('Say or type the Hebrew sentence first.'); return; }
  if (!current || !current.english) { setStatus('Wait for a sentence to appear first.'); return; }
  if (!claudeSample) { setStatus('Grading is not available in this view.'); return; }
  const btn = $('check');
  btn.disabled = true;
  btn.textContent = 'Checking…';
  setStatus('Checking…');
  const myReq = reqId;
  try {
    const r = await claudeSample(gradingPrompt(text));
    if (myReq !== reqId) return; /* learner moved on to a new sentence */
    const obj = parseJSON(r.text);
    await reconcileFix(obj);
    if (myReq !== reqId) return;
    setStatus('');
    setFix(obj);
    $('fixbox').scrollIntoView({behavior: 'smooth', block: 'nearest'});
    $('next').disabled = false;
    const mc = Math.max(0, Math.round(Number(obj.mistake_count) || 0));
    const wc = Math.max(1, Math.round(Number(obj.word_count) || 1));
    totalMistakes += mc; totalWords += wc; graded++;
    $('avg').textContent = `${Math.round(100 * (totalWords - totalMistakes) / totalWords)}% correct`;
    $('tally').textContent = `${graded} graded · ${totalMistakes} mistakes in ${totalWords} words`;
  } catch (e) {
    setStatus(e && e.code === 'not_granted' ? 'Grading needs your permission. Allow it and try again.' : e && e.code === 'rate_limited' ? 'Claude is busy, or a usage limit may have been reached. Wait a bit and try again.' : 'Could not check that one. Try again.');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Check my sentence';
  }
}

function speak(text){
  if (!text) return;
  if (!('speechSynthesis' in window)) { notify('Playing audio is not supported in this app. Open the page in your phone browser to hear it.'); return; }
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'he-IL';
  u.rate = 0.85;
  u.onerror = () => notify('The voice could not play here. Open the page in your phone browser to hear it.');
  speechSynthesis.speak(u);
}

$('ans').addEventListener('input', () => {
  const v = $('ans').value;
  committed = v; goal = v; shown = v; sessionBase = v; sessionPrev = ''; lastPartial = ''; carry = ''; dCarry = '';
  clearInterval(typeTimer); typeTimer = null;
  restartListening();
});
$('check').onclick = check;
$('shapedBtn').onclick = () => {
  const box = $('shaped'), show = box.hidden;
  box.textContent = '';
  if (show) { box.appendChild(el('b', '', 'In Hebrew order')); box.appendChild(document.createTextNode(current.shaped || '')); }
  box.hidden = !show;
  $('shapedBtn').textContent = show ? 'Hide hint' : 'Hint: how Hebrew says it';
};
$('clear').onclick = () => { resetBox(''); setFix(null); $('ans').focus(); };
$('next').onclick = () => nextItem();
/* the small circle on the sentence: a new sentence with the same verb */
$('regen').onclick = () => { if (curVerb) nextItem(curVerb, true); };

/* Topics grouped for the dropdown and the home screen. Every topic id appears once. */
const TOPIC_GROUPS = [
  ["Start here", ["core"]],
  ["Out and about", ["eating out", "shopping", "getting around", "travel", "leisure & sports"]],
  ["Admin, money & work", ["offices & paperwork", "money & bank", "renting & moving", "work", "studies", "phone & tech"]],
  ["Daily life", ["home", "cooking", "personal care", "health", "weather"]],
  ["People & feelings", ["conversation", "relationships & friends", "family & kids", "feelings", "jewish life"]],
  ["Other", ["army", "emergencies & safety"]]
];
function chooseTopic(id){
  if (id === topicId) return;
  if (listening) { pressing = false; micToggle(); }
  topicId = id;
  renderChips();
  renderList();
  if (hasItem) nextItem(); else resetItem();
}
function renderChips(){
  const sel = $('topicSel');
  sel.textContent = '';
  TOPIC_GROUPS.forEach(([label, ids]) => {
    const g = document.createElement('optgroup');
    g.label = label;
    ids.forEach(id => {
      const tp = topics.find(t => t.id === id);
      if (!tp) return;
      const o = document.createElement('option');
      o.value = tp.id;
      o.textContent = tp.name;
      g.appendChild(o);
    });
    sel.appendChild(g);
  });
  sel.value = topicId;
}
$('topicSel').onchange = e => chooseTopic(e.target.value);
function renderLevels(){
  const box = $('levels');
  box.textContent = '';
  [1, 2, 3].forEach(n => {
    const b = el('button', n === level ? 'active' : '', n + ' · ' + levelNames[n - 1]);
    b.onclick = () => {
      if (n === level) return;
      if (listening) { pressing = false; micToggle(); }
      level = n;
      renderLevels();
      renderList();
      if (hasItem) nextItem(curVerb); else resetItem();
    };
    box.appendChild(b);
  });
}
function renderList(){
  $('listTitle').textContent = topic().name + ' · Level ' + level + ' (' + verbsNow().length + ' verbs)';
  const box = $('vlist');
  box.textContent = '';
  const pool = verbsNow();
  pool.forEach((v, i) => {
    if (pool.own && i === pool.own.length && pool.core.length) box.appendChild(el('div', 'listSub', 'Core verbs that fit here'));
    const r = el('div', 'vrow');
    const left = el('span', '', v.en);
    left.appendChild(binyanTag(v.inf));
    r.appendChild(left);
    r.appendChild(el('span', 'he', voweled(v.inf)));
    box.appendChild(r);
  });
}
function syncPractice(){
  const inPractice = view === 'practice';
  $('practiceView').style.display = inPractice && hasItem ? '' : 'none';
  $('emptyView').style.display = inPractice && !hasItem ? '' : 'none';
  $('tally').style.display = inPractice ? '' : 'none';
  $('listView').style.display = view === 'list' ? '' : 'none';
  $('emptyTitle').textContent = topic().name + ' · Level ' + level;
  $('emptyAvg').textContent = graded ? Math.round(100 * (totalWords - totalMistakes) / totalWords) + '% correct' : '';
}
function resetItem(){
  reqId++;
  if (listening) { pressing = false; micToggle(); }
  hasItem = false;
  current = null;
  resetBox('');
  setFix(null);
  setStatus('');
  syncPractice();
}
function showView(v){
  view = v;
  $('tabPractice').classList.toggle('active', v === 'practice');
  $('tabList').classList.toggle('active', v === 'list');
  syncPractice();
}
$('gen').onclick = () => nextItem();
function renderGender(){
  const box = $('genderSel');
  box.textContent = '';
  [['male', 'Man'], ['female', 'Woman']].forEach(([g, name]) => {
    const b = el('button', g === gender ? 'active' : '', name);
    b.onclick = () => {
      if (g === gender) return;
      gender = g;
      try { localStorage.setItem(GENDER_KEY, g); } catch (_) {}
      renderGender();
      if (hasItem) resetItem(); else setStatus('');
    };
    box.appendChild(b);
  });
}
$('tabPractice').onclick = () => showView('practice');
$('tabList').onclick = () => showView('list');


/* ---------- main tabs ---------- */
let vocabReady = false;
/* One way to each place: home has the three choices, every other screen has a Home button. */
const SCREEN_TITLES = {verbs: 'Practice', vocab: 'My vocab', shon: 'Tsav Rishon'};
function showMain(m){
  if (m === 'home') fcReturn = false;
  if (listening) { pressing = false; micToggle(); }
  if (vRec) { try { vRec.stop(); } catch (_) {} }
  $('homeSection').style.display = m === 'home' ? '' : 'none';
  $('verbSection').style.display = m === 'verbs' ? '' : 'none';
  $('vocabSection').style.display = m === 'vocab' ? '' : 'none';
  $('shonSection').style.display = m === 'shon' ? '' : 'none';
  $('topbar').hidden = m === 'home';
  $('topTitle').textContent = SCREEN_TITLES[m] || '';
  window.scrollTo({top: 0});
}
$('backHome').onclick = () => showMain('home');
$('homePractice').onclick = () => showMain('verbs');
$('homeVocab').onclick = () => showMain('vocab');
$('homeShon').onclick = () => showMain('shon');
const blurbs = Object.fromEntries(TOPIC_INFO.map(t => [t.id, t.blurb]));

/* ---------- vocab list ---------- */
const VTYPES = ['noun', 'verb', 'adjective', 'phrase', 'other'];
let vcol = null, vwords = [], vfilter = 'all', vpendingDel = null;
const setV = t => { $('vStatus').textContent = t; };

function loadLocal(){
  try { return JSON.parse(localStorage.getItem('hebrewVocabV1') || '[]'); } catch (_) { return []; }
}
function saveLocal(){
  try { localStorage.setItem('hebrewVocabV1', JSON.stringify(vwords)); } catch (_) {}
}
function useLocal(msg){
  vcol = null;
  vwords = loadLocal();
  setV(msg);
  renderVocab();
}
async function initVocab(){
  let vdb = null, vuser = null, uid = null;
  try { vdb = await window.claude.use('db'); vuser = await window.claude.use('user'); } catch (_) {}
  try { uid = vuser ? await vuser.id() : null; } catch (_) {}
  if (!vdb || !uid) { useLocal('Saved on this device only (cloud saving is not available here).'); return; }
  try {
    vcol = vdb.collection('data/users/' + uid);
    const timer = setTimeout(() => setV('Still loading your words…'), 10000);
    vcol.where('kind', '==', 'vocab').onSnapshot(snap => {
      clearTimeout(timer);
      vwords = snap.docs.map(d => Object.assign({id: d.id}, d.data()));
      if (!$('vStatus').dataset.keep) setV('');
      renderVocab();
    }, () => { clearTimeout(timer); useLocal('Could not reach cloud saving. Saved on this device only.'); });
  } catch (_) { useLocal('Saved on this device only (cloud saving is not available here).'); }
}

/* Saves one word to My vocab. Returns true, or a short message saying why not. */
async function saveVocab(rec){
  if (vwords.some(w => plainHe(w.he) === plainHe(rec.he))) return 'Already in My vocab';
  try {
    if (vcol) await vcol.add(rec);
    else { rec.id = 'l' + Date.now(); vwords.push(rec); saveLocal(); renderVocab(); }
    return true;
  } catch (e) {
    return e && e.code === 'quota_exceeded' ? 'Your list is full.' : 'Could not save. Try again.';
  }
}
async function addWord(){
  const he = $('vHe').value.trim(), en = $('vEn').value.trim();
  if (!he || !en) { setV('Enter both the Hebrew and the English.'); return; }
  if (vwords.some(w => plainHe(w.he) === plainHe(he))) { setV('That Hebrew word is already in your list.'); return; }
  $('vAdd').disabled = true;
  const ok = await saveVocab({kind: 'vocab', he, en, type: $('vType').value, note: $('vNote').value.trim(), createdAt: Date.now()});
  $('vAdd').disabled = false;
  if (ok === true) { $('vHe').value = ''; $('vEn').value = ''; $('vNote').value = ''; setV('Added.'); $('vHe').focus(); }
  else setV(ok === 'Already in My vocab' ? 'That Hebrew word is already in your list.' : ok);
}
async function removeWord(id){
  try {
    if (vcol) await vcol.doc(id).delete();
    else { vwords = vwords.filter(w => w.id !== id); saveLocal(); renderVocab(); }
  } catch (_) { setV('Could not remove that word. Try again.'); }
}

function renderVocab(){
  renderCards();
  $('homeVocabCount').textContent = vwords.length + ' word' + (vwords.length === 1 ? '' : 's') + ' saved';
  const chips = $('vChips');
  chips.textContent = '';
  ['all'].concat(VTYPES).forEach(f => {
    const b = el('button', 'chip' + (f === vfilter ? ' active' : ''), f === 'all' ? 'All' : f[0].toUpperCase() + f.slice(1));
    b.onclick = () => { vfilter = f; renderVocab(); };
    chips.appendChild(b);
  });
  const q = $('vSearch').value.trim().toLowerCase();
  const shown = vwords
    .filter(w => vfilter === 'all' || w.type === vfilter)
    .filter(w => !q || (w.he || '').includes(q) || (w.en || '').toLowerCase().includes(q) || (w.note || '').toLowerCase().includes(q))
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  $('vCount').textContent = vwords.length + ' word' + (vwords.length === 1 ? '' : 's') + ' saved' + (shown.length !== vwords.length ? ' · ' + shown.length + ' shown' : '');
  const list = $('vList');
  list.textContent = '';
  if (!shown.length) { list.appendChild(el('div', 'vempty', vwords.length ? 'No words match.' : 'No words yet. Add your first one above.')); return; }
  shown.forEach(w => {
    const row = el('div', 'wrow');
    const left = el('div', '');
    left.appendChild(el('div', 'en', w.en || ''));
    const meta = el('div', 'meta');
    meta.appendChild(el('span', 'tag', w.type || 'other'));
    const st = srsLevel(w);
    meta.appendChild(el('span', 'srsPill s' + st, SRS_NAMES[st]));
    if (w.note) meta.appendChild(document.createTextNode(w.note));
    left.appendChild(meta);
    const he = el('button', 'he', w.he || '');
    he.onclick = () => speak(w.he || '');
    const rm = el('button', 'rm' + (vpendingDel === w.id ? ' sure' : ''), vpendingDel === w.id ? 'Sure?' : 'Remove');
    rm.onclick = () => {
      if (vpendingDel === w.id) { vpendingDel = null; removeWord(w.id); }
      else { vpendingDel = w.id; renderVocab(); setTimeout(() => { if (vpendingDel === w.id) { vpendingDel = null; renderVocab(); } }, 3000); }
    };
    row.appendChild(left); row.appendChild(he); row.appendChild(rm);
    list.appendChild(row);
  });
}

/* ---------- flashcards with spaced repetition ----------
   Each word keeps srs = {box, due, seen}. Box 0 = don't know yet, 1-2 = getting there, 3+ = mastered.
   Know it: one box up, next review further away. Kind of: box 1 at least, again tomorrow.
   Don't know: back to box 0, seen again this session. */
const SRS_NAMES = ["Don't know", 'Getting there', 'Mastered'];
const SRS_DAYS = [0, 1, 3, 7, 16, 35];
const DAY = 86400000;
const srsOf = w => Object.assign({box: 0, due: 0, seen: 0}, w.srs || {});
const srsLevel = w => { const b = srsOf(w).box; return b >= 3 ? 2 : b >= 1 ? 1 : 0; };
let fcReturn = false, fcQueue = null, fcIdx = 0, fcShown = false, fcDone = 0, srsPick = null, vview = 'list';
const dueWords = () => vwords.filter(w => srsOf(w).due <= Date.now()).sort((a, b) => srsOf(a).due - srsOf(b).due || srsOf(a).box - srsOf(b).box);

async function rateWord(w, r){
  const s = srsOf(w);
  const box = r === 2 ? Math.min(s.box + 1, SRS_DAYS.length - 1) : r === 1 ? Math.max(1, Math.min(s.box, 2)) : 0;
  const srs = {box, due: Date.now() + (r === 0 ? 0 : (r === 1 ? 1 : SRS_DAYS[box]) * DAY), seen: s.seen + 1};
  w.srs = srs;
  try {
    if (vcol) await vcol.doc(w.id).update({srs});
    else saveLocal();
  } catch (_) { setFc('Could not save that answer. It will count next time you review.'); }
}
function setFc(msg){ const b = $('fcBox'); b.textContent = ''; b.appendChild(el('div', 'fcMsg', msg)); }
/* Shown only when a card was opened from a practice sentence ("Review card"), never in a normal review. */
function backToSentence(big){
  const b = el('button', big ? 'primary' : 'backLink', '‹ Back to sentence');
  b.onclick = () => { fcReturn = false; fcQueue = null; showMain('verbs'); };
  return b;
}
function openCard(he){
  const w = vwords.find(v => plainHe(v.he) === plainHe(he));
  if (!w) return;
  hideWord();
  showMain('vocab');
  fcQueue = [w]; fcIdx = 0; fcShown = false; fcDone = 0; fcReturn = true;
  showVocabView('cards');
}
function startReview(all){
  fcReturn = false;
  const list = all ? vwords.slice().sort(() => Math.random() - .5) : dueWords();
  fcQueue = list.slice(0, 20); fcIdx = 0; fcShown = false; fcDone = 0;
  renderCards();
}
function renderCards(){
  if (vview !== 'cards') return;
  /* the three lists */
  const stats = $('srsStats');
  stats.textContent = '';
  [0, 1, 2].forEach(n => {
    const b = el('button', 'srsStat s' + n + (srsPick === n ? ' sel' : ''));
    b.appendChild(el('b', '', String(vwords.filter(w => srsLevel(w) === n).length)));
    b.appendChild(el('span', '', SRS_NAMES[n]));
    b.onclick = () => { srsPick = srsPick === n ? null : n; renderCards(); };
    stats.appendChild(b);
  });
  const sl = $('srsList');
  sl.textContent = '';
  if (srsPick !== null) {
    const words = vwords.filter(w => srsLevel(w) === srsPick);
    sl.appendChild(el('div', 'srsListTitle', SRS_NAMES[srsPick] + ' · ' + words.length));
    const card = el('div', 'card');
    if (!words.length) card.appendChild(el('div', 'vempty', 'No words here yet.'));
    words.forEach(w => {
      const row = el('div', 'wrow');
      const left = el('div', '');
      left.appendChild(el('div', 'en', w.en || ''));
      const meta = el('div', 'meta'); meta.appendChild(el('span', 'tag', w.type || 'other')); left.appendChild(meta);
      const he = el('button', 'he', w.he || ''); he.onclick = () => speak(w.he || '');
      row.appendChild(left); row.appendChild(he); card.appendChild(row);
    });
    sl.appendChild(card);
  }
  /* the card */
  const box = $('fcBox');
  box.textContent = '';
  if (!vwords.length) { setFc('No words yet. Tap a word in a practice sentence and add it, or add one in Word list.'); return; }
  if (!fcQueue || fcIdx >= fcQueue.length) {
    const due = dueWords().length;
    if (fcReturn && fcDone) {
      box.appendChild(el('div', 'fcEn', 'Nice work!'));
      const r = el('div', 'row'); r.appendChild(backToSentence(true)); box.appendChild(r);
      return;
    }
    if (fcQueue && fcDone) box.appendChild(el('div', 'fcEn', 'Nice work!'));
    box.appendChild(el('div', 'fcMsg', due ? due + ' word' + (due === 1 ? '' : 's') + ' ready to review.' : fcDone ? 'You reviewed ' + fcDone + ' card' + (fcDone === 1 ? '' : 's') + '. Nothing else is due right now.' : 'All caught up. Nothing is due right now.'));
    const row = el('div', 'row');
    if (due) { const go = el('button', 'primary', 'Review ' + Math.min(due, 20) + ' card' + (Math.min(due, 20) === 1 ? '' : 's')); go.onclick = () => startReview(false); row.appendChild(go); }
    else { const any = el('button', '', 'Practice all words anyway'); any.onclick = () => startReview(true); row.appendChild(any); }
    box.appendChild(row);
    fcQueue = fcQueue && fcIdx >= fcQueue.length ? null : fcQueue;
    return;
  }
  const w = fcQueue[fcIdx];
  if (fcReturn) box.appendChild(backToSentence());
  const top = el('div', 'fcTop');
  top.appendChild(el('span', '', 'Card ' + (fcIdx + 1) + ' of ' + fcQueue.length));
  top.appendChild(el('span', '', SRS_NAMES[srsLevel(w)]));
  box.appendChild(top);
  box.appendChild(el('div', 'fcEn', w.en || ''));
  box.appendChild(el('span', 'fcType', w.type || 'other'));
  if (!fcShown) {
    box.appendChild(el('div', 'fcMsg', 'Say it in Hebrew, then check.'));
    const show = el('button', 'primary', 'Show Hebrew');
    show.onclick = () => { fcShown = true; renderCards(); };
    box.appendChild(show);
    return;
  }
  box.appendChild(el('div', 'fcHe', w.he || ''));
  const hear = el('button', 'ghost', 'Hear it'); hear.onclick = () => speak(w.he || '');
  box.appendChild(hear);
  const rate = el('div', 'fcRate');
  [["Didn't know", 0], ['Kind of', 1], ['Knew it', 2]].forEach(([label, r]) => {
    const b = el('button', 'r' + r, label);
    b.onclick = async () => {
      rate.querySelectorAll && rate.querySelectorAll('button').forEach(x => x.disabled = true);
      await rateWord(w, r);
      if (r === 0 && fcQueue.indexOf(w, fcIdx + 1) < 0) fcQueue.push(w);
      fcIdx++; fcDone++; fcShown = false;
      renderCards();
    };
    rate.appendChild(b);
  });
  box.appendChild(rate);
}
function showVocabView(v){
  vview = v;
  $('cardsView').style.display = v === 'cards' ? '' : 'none';
  $('listView2').style.display = v === 'list' ? '' : 'none';
  $('vTabCards').classList.toggle('active', v === 'cards');
  $('vTabList').classList.toggle('active', v === 'list');
  renderCards();
}
$('vTabCards').onclick = () => showVocabView('cards');
$('vTabList').onclick = () => showVocabView('list');

/* ---------- vocab microphones ---------- */
let vTarget = null, vBase = '', vRec = null;
const vClean = t => {
  let x = vTarget === 'vHe' ? hebrewOnly(t) : t;
  return x.replace(/[.!?,;]+\s*$/, '');
};
function vSetText(t){ if (vTarget) $(vTarget).value = t; }
function updateVMics(){
  [['vHe', 'vHeMic'], ['vEn', 'vEnMic']].forEach(([t, b]) => {
    $(b).classList.toggle('on', vTarget === t);
    $(b).textContent = vTarget === t ? 'Stop' : 'Speak';
  });
}
function vFinish(msg){ vTarget = null; vRec = null; updateVMics(); setV(msg || ''); }
function vState(state, reason){
  if (state !== 'idle') { updateVMics(); return; }
  vFinish(
    reason === 'not_granted' ? 'Microphone is not allowed for this page. Allow it, then tap Speak again.'
    : reason === 'unavailable' ? 'Speech is not available here. Type instead.'
    : reason === 'rate_limited' ? 'The mic is busy. Wait a moment and try again.'
    : reason === 'upstream_error' ? 'The mic stopped because of an error. Try again or type.'
    : ''
  );
}
function startWebV(lang){
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { vFinish('Speech is not available here. Type instead.'); return; }
  const r = new SR();
  vRec = r;
  r.lang = lang === 'he' ? 'he-IL' : 'en-US';
  r.interimResults = true;
  r.continuous = false;
  r.onresult = e => {
    let full = '';
    for (let i = 0; i < e.results.length; i++) full += e.results[i][0].transcript;
    vSetText(joinText(vBase, vClean(full)));
  };
  r.onerror = e => {
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { const t = vTarget; vFinish('Mic is blocked here. Keyboard opened: tap its microphone.'); kbMode = true; updateMic(); if (t) focusForKeyboard(t); }
    else if (e.error === 'language-not-supported') vFinish('This browser does not support that language. Type instead.');
    else if (e.error === 'network') vFinish('Speech needs an internet connection. Type instead.');
  };
  r.onend = () => { if (vTarget) vFinish(''); };
  try { r.start(); } catch (_) { vFinish('Could not start the mic. Type instead.'); }
}
function vMic(target){
  if (vTarget) {
    if (dict && dict.active()) dict.stop();
    else if (vRec) { try { vRec.stop(); } catch (_) { vFinish(''); } }
    else vFinish('');
    return;
  }
  if (listening) { setV('Stop the other microphone first.'); return; }
  if (kbMode) { focusForKeyboard(target); setV('Keyboard is open. Tap its microphone' + (target === 'vHe' ? ' and pick Hebrew' : '') + ', then speak.'); return; }
  const lang = target === 'vHe' ? 'he' : 'en';
  vTarget = target;
  vBase = $(target).value.trim();
  updateVMics();
  setV(lang === 'he' ? 'Listening… say the Hebrew word.' : 'Listening… say the English meaning.');
  if (dict) {
    dict.start({language: lang}).catch(e => {
      const code = e && e.code;
      if (code === 'unavailable' && (window.SpeechRecognition || window.webkitSpeechRecognition)) { startWebV(lang); return; }
      vFinish(
        code === 'not_granted' ? 'Microphone is not allowed for this page. Allow it, then tap Speak again.'
        : code === 'dismissed' ? 'The permission question was closed. Tap Speak to try again.'
        : code === 'stopped' ? ''
        : code === 'rate_limited' ? 'The mic is busy. Wait a moment and try again.'
        : 'Could not start the mic. Type instead.'
      );
    });
    return;
  }
  startWebV(lang);
}
$('vHeMic').onclick = () => vMic('vHe');
$('vEnMic').onclick = () => vMic('vEn');

/* ---------- hebrew keyboard ---------- */
const KB_ROWS = [["ק","ר","א","ט","ו","ן","ם","פ"],["ש","ד","ג","כ","ע","י","ח","ל","ך","ף"],["ז","ס","ב","ה","נ","מ","צ","ת","ץ"]];
const KB_PUNCT = [".", ",", "?", "!", "'", "-"];
function buildKeyboard(box, inputEl){
  box.textContent = '';
  const put = fn => {
    const v = inputEl.value;
    const s = inputEl.selectionStart == null ? v.length : inputEl.selectionStart;
    const e = inputEl.selectionEnd == null ? v.length : inputEl.selectionEnd;
    const r = fn(v, s, e);
    inputEl.value = r.text;
    inputEl.dispatchEvent(new Event('input', {bubbles: true}));
    inputEl.focus();
    inputEl.setSelectionRange(r.caret, r.caret);
  };
  const key = (label, cls, onclick, aria) => {
    const b = el('button', cls || '', label);
    b.type = 'button';
    if (aria) b.setAttribute('aria-label', aria);
    b.addEventListener('mousedown', ev => ev.preventDefault());
    b.onclick = onclick;
    return b;
  };
  const ins = ch => put((v, s, e) => ({text: v.slice(0, s) + ch + v.slice(e), caret: s + ch.length}));
  KB_ROWS.forEach(row => {
    const r = el('div', 'hkbRow');
    row.forEach(k => r.appendChild(key(k, '', () => ins(k))));
    box.appendChild(r);
  });
  const last = el('div', 'hkbRow');
  KB_PUNCT.forEach(k => last.appendChild(key(k, 'sm', () => ins(k))));
  last.appendChild(key('space', 'wide', () => ins(' ')));
  last.appendChild(key('⌫', 'sm', () => put((v, s, e) => {
    if (s !== e) return {text: v.slice(0, s) + v.slice(e), caret: s};
    if (s === 0) return {text: v, caret: 0};
    return {text: v.slice(0, s - 1) + v.slice(s), caret: s - 1};
  }), 'Backspace'));
  box.appendChild(last);
}
function setupKeyboard(toggleId, boxId, inputId, openByDefault){
  const t = $(toggleId), box = $(boxId), inp = $(inputId);
  buildKeyboard(box, inp);
  const apply = open => { box.style.display = open ? '' : 'none'; t.textContent = open ? 'Hide Hebrew keyboard' : 'Show Hebrew keyboard'; };
  let open = openByDefault;
  apply(open);
  t.onclick = () => { open = !open; apply(open); };
}

$('vAdd').onclick = addWord;
$('vSearch').addEventListener('input', renderVocab);
$('vEn').addEventListener('keydown', e => { if (e.key === 'Enter') addWord(); });


/* ---------- smoothness: press feedback + swap animations ---------- */
document.addEventListener('pointerdown', e => {
  const b = e.target.closest && e.target.closest('button');
  if (!b || b.disabled || b.classList.contains('wordTip')) return;
  b.classList.add('pressed');
  const t0 = performance.now();
  const off = () => {
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(n => b.removeEventListener(n, off));
    setTimeout(() => b.classList.remove('pressed'), Math.max(0, 200 - (performance.now() - t0))); /* stays lit at least 0.2s, even on a quick tap */
  };
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(n => b.addEventListener(n, off));
}, {passive: true});
(function(){
  const eng = $('english');
  new MutationObserver(() => {
    const loading = /^Creating/.test(eng.textContent);
    eng.classList.toggle('loading', loading);
    eng.classList.remove('swap');
    if (!loading) { void eng.offsetWidth; eng.classList.add('swap'); }
  }).observe(eng, {childList: true, characterData: true, subtree: true});
})();

(async () => {
  { const lm = $('loadMsg'); if (lm) lm.remove(); }
  try { dict = await window.claude.use('dictation'); } catch (_) { dict = null; }
  try { claudeSample = await window.claude.use('sample'); } catch (_) { claudeSample = null; }
  webRec = makeWebRecognizer();
  if (dict) setupDictation();
  if (!dict && !webRec) {
    kbMode = true;
    updateMic();
    setStatus('This app cannot listen directly. Tap Speak to open your keyboard, then tap its microphone and pick Hebrew. Or open the page in Chrome for the built-in mic.');
  }
  if (!claudeSample) setStatus('Grading is not available in this view.');
  renderChips();
  renderLevels();
  renderGender();
  renderList();
  syncPractice();
  const hover = !!(window.matchMedia && window.matchMedia('(hover: hover)').matches);
  setupKeyboard('kbToggle', 'hkb', 'ans', hover);
  setupKeyboard('vkbToggle', 'vhkb', 'vHe', false);
  vocabReady = true; initVocab();
})();
