/* ============================================================
   progress.js: how well the learner knows each word, and moving up levels.

   Every word has a strength: New → Learning → Getting there → Known.
   After each checked sentence (only the first check counts):
     - a word you got right moves up one step, if it was due for review
       (right again before it is due changes nothing, so cramming can't fake it);
     - a word you got wrong goes back to the start and comes back soon;
     - a word you tapped for help counts as not known yet (Learning, back tomorrow).
   The timing is the same as the flashcards: 1, 3, 7, 16, 35 days (SRS_DAYS).
   A word is Known once it has climbed to the 16-day step.

   Picking the next sentence's words (pickTargets), each word is drawn:
     about 60% from words due for review,
     about 20% from new words (lowest level first),
     about 20% from words you already know.

   Every category practices all the words. Its own words (the ones tagged with
   it) come first: about OWN_SHARE (2 of 3) practice words are the category's
   own, and the rest come from the whole list.
   Progress is shared: a word learned in one category counts everywhere.
   The next level unlocks when the learner knows LEVEL_UP (85%) of all the
   words in every lower level. The leftover words keep coming back in reviews.
   Saved through storage.js (kind "progress", key "words").
   ============================================================ */

const LEVEL_UP = 0.85;
const LOCK_LEVELS = false; /* false = every level open, handy for testing */
const STRENGTHS = ['New', 'Learning', 'Getting there', 'Known'];
/* wordProg: word id -> {box, due, seen, right, wrong, hints, last} */
let wordProg = {};

/* ---------- loading and saving ---------- */
function onProgress(list){
  const r = list.find(x => x.key === 'words');
  wordProg = Object.assign({}, (r && r.words) || {});
  if (typeof renderLevels === 'function' && $('levels')) renderLevels();
  if (typeof renderVocab === 'function') renderVocab(); /* My words includes every word you've practiced */
  if (typeof renderHome === 'function') renderHome();
}
function saveProgress(){
  return storeSave('progress', {key: 'words', words: wordProg, updated: Date.now()}).catch(() => {});
}

/* ---------- strengths ---------- */
const progOf = id => wordProg[id] || null;
/* 0 New, 1 Learning, 2 Getting there, 3 Known */
function strength(id){
  const p = progOf(id);
  if (!p || !p.seen) return 0;
  return p.box >= 4 ? 3 : p.box >= 2 ? 2 : 1;
}
const isSeen = id => !!(progOf(id) && progOf(id).seen);
const isDue = id => isSeen(id) && progOf(id).due <= Date.now();
/* result: 'right', 'wrong' or 'hint'. */
function updateWord(id, result){
  if (!wordById(id)) return;
  const now = Date.now();
  const p = Object.assign({box: 0, due: 0, seen: 0, right: 0, wrong: 0, hints: 0}, wordProg[id] || {});
  if (result === 'right') {
    p.right++;
    if (!p.seen || p.due <= now) { p.box = Math.min(p.box + 1, SRS_DAYS.length - 1); p.due = now + SRS_DAYS[p.box] * DAY; }
  } else if (result === 'wrong') {
    p.wrong++; p.box = 0; p.due = now;
  } else {
    p.hints++; p.box = Math.min(p.box, 1); p.due = now + DAY;
  }
  p.seen++; p.last = now;
  wordProg[id] = p;
}

/* ---------- levels ---------- */
/* The words in level n (or, with a topic, only that category's own words there):
   how many are New, Learning, Getting there, Known. */
function levelStats(n, topic){
  const list = topic ? wordsInTopic(topic, n) : wordsInLevel(n);
  const st = {total: list.length, counts: [0, 0, 0, 0], byType: {}};
  list.forEach(w => {
    const s = strength(w.id);
    st.counts[s]++;
    const t = st.byType[w.type] || (st.byType[w.type] = {total: 0, known: 0});
    t.total++; if (s === 3) t.known++;
  });
  st.known = st.counts[3];
  st.pct = st.total ? st.known / st.total : 1; /* a level with no words yet never blocks the next one */
  return st;
}
/* The highest level the learner may practice (the same in every category). */
function unlockedLevel(){
  if (!LOCK_LEVELS) return LEVELS.length;
  let u = 1;
  while (u < LEVELS.length && levelStats(u).pct >= LEVEL_UP) u++;
  return u;
}

/* ---------- picking the words for the next sentence ---------- */
/* Verbs for a sentence: the category's own verbs. A category with only a few
   at this level borrows Everyday verbs that "fit" it (verbs.json). */
const MIN_VERBS = 5;
function verbWordsFor(topic, lvl){
  const own = wordsFor(topic, lvl).filter(w => w.type === 'verb');
  if (own.length >= MIN_VERBS || topic === 'core') return own;
  const fits = wordsFor('core', lvl).filter(w => {
    if (w.type !== 'verb' || own.includes(w)) return false;
    const v = VERB_DATA.find(x => x.inf === w.he);
    return !v || v.fits === '*' || (Array.isArray(v.fits) ? v.fits : String(v.fits)).includes(topic);
  });
  return own.concat(fits);
}
/* One word from the pool (falls back to whatever exists):
     55% due for review (the most overdue few),
     25% new from YOUR level (or the highest level below it that still has new words),
     10% check-up: a word from a lower level you haven't met yet, to catch gaps,
     10% a word you already know.
   Picking a level means you know the levels below, so lower words are check-ups, not new words.
   (App 3 took new words from the lowest level first, so level 5 kept serving level 1 words.) */
function drawWord(pool, lvl){
  if (!pool.length) return null;
  const due = pool.filter(w => isDue(w.id)).sort((a, b) => progOf(a.id).due - progOf(b.id).due).slice(0, 5);
  const unseen = pool.filter(w => !isSeen(w.id));
  const topLevel = unseen.reduce((m, w) => Math.max(m, w.level), 0);
  const fresh = unseen.filter(w => w.level === Math.min(lvl, topLevel));
  const checkup = unseen.filter(w => w.level < Math.min(lvl, topLevel));
  const known = pool.filter(w => isSeen(w.id) && !isDue(w.id));
  const r = Math.random();
  const order = r < .55 ? [due, fresh, checkup, known] : r < .8 ? [fresh, due, checkup, known]
    : r < .9 ? [checkup, fresh, due, known] : [known, due, fresh, checkup];
  return rand(order.find(l => l.length));
}
/* The words for the next sentence: a verb (the target verb) and more words that are not verbs
   (nouns, adjectives, adverbs, phrases or small words): one more at grammar levels, two more at
   word levels (LEVELS[].practice counts the verb too). Each is the category's own word OWN_SHARE
   of the time, otherwise any word up to this level. "Mix" has no own words: every word is equal.
   avoid: word ids to skip if possible (the last sentence's words). */
const OWN_SHARE = 2 / 3;
function pickTargets(topic, lvl, avoid){
  const presentOnly = !LEVELS[lvl - 1].tenses.some(t => t !== 'present');
  const ok = w => !(presentOnly && w.en === 'to be'); /* "to be" has no present tense in Hebrew */
  const fresh = list => { const a = list.filter(w => ok(w) && !(avoid || []).includes(w.id)); return a.length ? a : list.filter(ok); };
  const upTo = WORDS.filter(w => w.level <= lvl);
  const mix = topic === 'mix';
  const pickPool = (own, all) => (!mix && own.length && Math.random() < OWN_SHARE ? own : all);
  const verb = drawWord(fresh(pickPool(mix ? [] : verbWordsFor(topic, lvl), upTo.filter(w => w.type === 'verb'))), lvl);
  const others = [];
  const n = Math.max(1, (LEVELS[lvl - 1].practice || 2) - 1);
  for (let i = 0; i < n; i++) {
    const taken = [verb, ...others].filter(Boolean).map(w => w.id);
    const pool = fresh(pickPool(wordsFor(topic, lvl).filter(w => w.type !== 'verb'), upTo.filter(w => w.type !== 'verb')))
      .filter(w => !taken.includes(w.id));
    const w = drawWord(pool, lvl);
    if (w) others.push(w);
  }
  return {verb, others, other: others[0] || null};
}
/* Up to n words the learner already knows (from any category), to build the rest of a sentence from.
   The category's own words come first. */
function knownWords(topic, lvl, n){
  const ok = WORDS.filter(w => w.level <= lvl && strength(w.id) >= 2).sort(() => Math.random() - .5);
  return ok.filter(w => inTopic(w, topic)).concat(ok.filter(w => !inTopic(w, topic))).slice(0, n);
}

/* ---------- after a sentence is checked ---------- */
/* results: [{id, ok}] from grading. hintIds: words the learner tapped for help.
   Returns what happened to each word, for the corrections and Session history. */
function applyWordResults(wordIds, results, hintIds){
  const before = unlockedLevel();
  const out = [];
  const okOf = new Map((Array.isArray(results) ? results : []).filter(r => r && r.id).map(r => [String(r.id), r.ok === true]));
  new Set([...(wordIds || []), ...(hintIds || [])]).forEach(id => {
    if (!wordById(id)) return;
    const res = (hintIds || []).includes(id) ? 'hint' : okOf.has(id) ? (okOf.get(id) ? 'right' : 'wrong') : null;
    if (!res) return;
    updateWord(id, res);
    out.push({id, result: res, strength: strength(id)});
  });
  if (out.length) { saveProgress(); if (typeof renderVocab === 'function') renderVocab(); }
  const after = unlockedLevel();
  if (after > before) showLevelUp(after);
  return out;
}

/* ---------- screens ---------- */
/* The progress bar and breakdown for the level picked on the setup screen. */
function renderLevelProgress(){
  const box = $('levelProg');
  if (!box) return;
  box.textContent = '';
  const st = levelStats(level), L = LEVELS[level - 1];
  const head = el('div', 'lpHead');
  head.appendChild(el('b', '', levelTitle(level)));
  head.appendChild(el('span', '', st.total ? `${st.known} of ${st.total} word${st.total === 1 ? '' : 's'} known` : 'No words in this level yet'));
  box.appendChild(head);
  const bar = el('div', 'lpBar');
  const fill = el('div', 'lpFill');
  fill.style.width = (st.total ? Math.round(100 * st.known / st.total) : 0) + '%';
  bar.appendChild(fill);
  const mark = el('div', 'lpMark');
  mark.style.left = (LEVEL_UP * 100) + '%';
  mark.title = `Next level opens at ${Math.round(LEVEL_UP * 100)}%`;
  bar.appendChild(mark);
  box.appendChild(bar);
  if (!st.total) return;
  const strip = el('div', 'lpStrip');
  STRENGTHS.forEach((name, i) => strip.appendChild(el('span', 'lpS' + i, `${name} ${st.counts[i]}`)));
  box.appendChild(strip);
  const types = el('div', 'lpTypes');
  WORD_TYPES.forEach(([t, name]) => { const x = st.byType[t]; if (x) types.appendChild(el('span', '', `${name} ${x.known}/${x.total}`)); });
  box.appendChild(types);
  /* the chosen category's own words in this level (Mix uses every word equally) */
  if (topicId === 'mix') return;
  const own = levelStats(level, topicId);
  box.appendChild(el('div', 'lpOwn', own.total
    ? `${topic().name} words: ${own.known} of ${own.total} known · they come up most in ${topic().name} sessions`
    : `${topic().name} has no Level ${level} words of its own, so its sessions use words from the whole list.`));
}
function showLevelUp(n){
  const L = LEVELS[n - 1];
  const wrap = el('div', 'lvUp');
  const card = el('div', 'card lvUpCard');
  card.appendChild(el('div', 'lvUpBig', levelTitle(n)));
  card.appendChild(el('b', '', 'Unlocked!'));
  card.appendChild(el('div', 'lvUpText', `You know ${Math.round(LEVEL_UP * 100)}% of the Level ${n - 1} words. ${L.who}`));
  card.appendChild(el('div', 'lvUpText', `The Level ${n - 1} words you're still learning will keep coming back in reviews.`));
  const ok = el('button', 'primary', 'Nice!');
  ok.onclick = () => wrap.remove();
  card.appendChild(ok);
  wrap.appendChild(card);
  document.body.appendChild(wrap);
  ok.focus();
}
