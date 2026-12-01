/* ============================================================
   history.js: practice sessions, scores, review, and Session history.

   Tapping "Start practicing" opens the setup screen: pick a category
   and a level, then Start session. Every sentence in the session is
   saved: your answer, the full corrections, its score and any hints.

   Score: each checked sentence starts at 10 and loses 1 point per
   mistake (lowest 1). Looking up a word or using the Hebrew-order hint
   is not a mistake: it costs no points, but the sentence is marked
   "used a hint".

   End session shows the session's summary. Review session replays the
   sentences you got wrong, skipped, or needed a hint for.

   Sessions are saved through storage.js (kind "session").
   ============================================================ */

const SESS_KEY = 'hebrewSessionsV1';
const SESS_MAX = 30; /* only the newest 30 sessions are kept */
/* session: the one you are practicing in now (null when none is running).
   reviewQueue: during a review session, the sentences still to go (null otherwise).
   sessions: every saved session, newest first.
   histView: what Session history shows: null = the list, or a session's sid.
   histFilter: 'all' sentences, or only the ones 'review' (to go over again).
   histReturn: where Back goes from Session history ('home', 'verbs' or 'ended'). */
let session = null, reviewQueue = null, sessions = [], histView = null, histFilter = 'all', histReturn = 'home';

/* ---------- scores ---------- */
/* The last real try. Tries after "Say it again" (retry) are practice and never change the score. */
const lastTry = it => { const a = it.attempts.filter(x => !x.retry); return a.length ? a[a.length - 1] : it.attempts[it.attempts.length - 1]; };
const tryScore = a => Math.max(1, 10 - (a.mistakes || 0));
const itemScore = it => it.attempts.length ? tryScore(lastTry(it)) : null; /* null = skipped */
const itemHints = it => it.attempts.length ? (lastTry(it).hints || []) : [];
/* A sentence to go over again: skipped, not perfect, or a hint was needed. */
const needsReview = it => !it.attempts.length || itemScore(it) < 10 || itemHints(it).length > 0;
/* Average score of the checked sentences, out of 10 (null if none were checked). */
function sessionScore(s){
  const sc = s.items.map(itemScore).filter(x => x != null);
  return sc.length ? Math.round(10 * sc.reduce((a, b) => a + b, 0) / sc.length) / 10 : null;
}
const scoreClass = sc => sc == null ? '' : sc >= 9 ? 'good' : sc >= 6 ? 'mid' : 'low';
const fmtScore = sc => sc == null ? '–' : sc + '/10';

/* ---------- the setup screen: category + level ---------- */
function renderTopics(){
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
  renderSetupSummary();
}
/* The line under the category menu, and the session count on the home screen. */
function renderSetupSummary(){
  const info = TOPIC_INFO.find(t => t.id === topicId);
  $('topicBlurb').textContent = info && info.blurb ? info.blurb : '';
  const n = sessions.length;
  $('homeHistoryCount').textContent = n ? `${n} session${n === 1 ? '' : 's'} saved` : 'No sessions yet';
}

/* ---------- running a session ---------- */
/* review: the past session whose sentences to go over again (or nothing, for a normal session). */
function startSession(review){
  const items = review ? review.items.filter(needsReview) : null;
  if (review) { topicId = review.topic; level = review.level; }
  session = {sid: 's' + Date.now(), kind: 'session', topic: topicId, level, started: Date.now(), updated: Date.now(), items: []};
  if (review) session.reviewOf = review.sid;
  reviewQueue = items ? items.slice() : null;
  session.reviewTotal = items ? items.length : 0;
  if (!review) savePath(); /* remember this level and focus for the home screen's Continue card */
  count = 0; totalMistakes = 0; totalWords = 0; graded = 0;
  $('avg').textContent = ''; $('tally').textContent = '';
  $('regen').hidden = !!review; /* a review uses the saved sentences, so no "new sentence, same verb" */
  pre = null;
  renderSessionBar();
  showMain('verbs');
  nextItem();
}
function renderSessionBar(){
  if (!session) return;
  const name = `${topicName(session.topic)} · ${levelTitle(session.level)}`;
  if (session.reviewOf) {
    const done = session.reviewTotal - (reviewQueue ? reviewQueue.length : 0);
    $('sessTitle').textContent = `Review: ${name} · ${Math.min(done, session.reviewTotal)} of ${session.reviewTotal}`;
  } else $('sessTitle').textContent = name;
}
/* The next sentence of a review session, in the same shape as a reply from Claude.
   Returns null when the review is finished. */
function nextReviewItem(){
  const it = reviewQueue && reviewQueue.shift();
  renderSessionBar();
  if (!it) return null;
  const v = VERB_DATA.find(x => x.inf === it.inf) || {inf: it.inf, en: it.verbEn, binyan: '', tier: 3, tags: [], fits: '*'};
  return {
    ing: {v, p: it.p, t: it.t, kind: it.kind || 'statement', wordIds: it.wordIds || []},
    o: {word_ids: it.wordIds || [], person: it.p, tense: it.t, context: it.context, english: it.english, hebrew: it.hebrew, hebrew_shaped: it.shaped || '', note: it.note || '', words: it.words || []}
  };
}
function endSession(){
  const s = session;
  if (listening) { pressing = false; micToggle(); }
  session = null; reviewQueue = null;
  $('regen').hidden = false;
  resetItem();
  if (!s || !s.items.length) { showMain('home'); return; }
  s.ended = Date.now();
  saveSession(s);
  openHistory(s.sid, 'ended');
}

/* ---------- what gets saved for each sentence ---------- */
function newItem(){
  const it = {english: current.english, hebrew: current.hebrew, context: current.context, note: current.note,
    shaped: current.shaped || '', words: current.words || [], kind: current.kind,
    inf: current.v.inf, verbEn: current.v.en, p: current.p, t: current.t, wordIds: current.wordIds || [], attempts: []};
  current.histItem = it;
  session.items.push(it);
  return it;
}
/* Called after every "Check my sentence". Checking the same sentence again adds a try to its entry. */
function recordCheck(answer, obj){
  if (!session || !current) return;
  const it = current.histItem || newItem();
  it.skipped = false;
  const mistakes = Math.max(0, Math.round(Number(obj.mistake_count) || 0));
  it.attempts.push({answer, retry: !!current.retryMode, mistakes, words: Math.max(1, Math.round(Number(obj.word_count) || 1)),
    score: Math.max(1, 10 - mistakes), hints: (current.hints || []).slice(), fix: obj, at: Date.now(),
    wordOutcome: it.attempts.length ? null : (current.wordOutcome || null)});
  session.updated = Date.now();
  renderSessionBar();
  saveSession(session);
}
/* Next sentence without checking this one: saved as skipped, so it comes up in the review. */
function noteSkip(){
  if (!session || !current || !current.english || current.histItem) return;
  newItem().skipped = true;
  session.updated = Date.now();
  saveSession(session);
}
/* A word looked up, a vocab card reviewed, or the Hebrew-order hint opened.
   Not a mistake, but remembered with the sentence. */
function noteHint(label, he){
  if (!current || !current.english) return;
  const h = current.hints || (current.hints = []);
  if (!h.includes(label)) h.push(label);
  /* a word from the word list counts as "not known yet" for its strength */
  const w = he && findWord(he);
  if (w) { const ids = current.hintIds || (current.hintIds = []); if (!ids.includes(w.id)) ids.push(w.id); }
}

/* ---------- daily goal ----------
   How many sentences you checked today (the first check of each sentence), on this device.
   Shown on the home screen's Continue card. */
const DAILY_GOAL = 10, DAILY_KEY = 'hebrewDailyV1';
const todayKey = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
function dailyCount(){
  try { const r = JSON.parse(localStorage.getItem(DAILY_KEY) || 'null'); return r && r.day === todayKey() ? r.n || 0 : 0; } catch (_) { return 0; }
}
function bumpDaily(){ try { localStorage.setItem(DAILY_KEY, JSON.stringify({day: todayKey(), n: dailyCount() + 1})); } catch (_) {} }

/* ---------- saving (through storage.js) ---------- */
const sortSessions = () => sessions.sort((a, b) => b.started - a.started);
/* The saved sessions, from storage.js: once at the start and after every change. */
function onSessions(list){
  /* keep the open session's live copy, so a slow save never rolls it back */
  sessions = list.map(x => session && x.sid === session.sid ? session : x);
  if (session && session.items.length && !sessions.includes(session)) sessions.push(session);
  sortSessions();
  refreshHistory();
}
async function saveSession(s){
  if (!sessions.includes(s)) { sessions.unshift(s); sortSessions(); }
  const extra = sessions.slice(SESS_MAX);
  sessions = sessions.slice(0, SESS_MAX);
  refreshHistory();
  extra.forEach(o => storeDelete('session', o.sid).catch(() => {}));
  try {
    await storeSave('session', {key: s.sid, sid: s.sid, topic: s.topic, level: s.level, started: s.started, updated: s.updated,
      ended: s.ended || null, reviewOf: s.reviewOf || null, reviewTotal: s.reviewTotal || 0, items: s.items});
  } catch (e) {
    setStatus(e && e.code === 'quota_exceeded' ? 'Your saved space is full, so this session was not saved. Delete some old sessions in Session history.' : 'This check could not be saved to Session history.');
  }
}
async function deleteSession(s){
  sessions = sessions.filter(x => x !== s);
  histView = null;
  if (histReturn === 'ended') histReturn = 'home';
  refreshHistory();
  try { await storeDelete('session', s.sid); } catch (_) {}
}

/* ---------- Session history screen ---------- */
function openHistory(sid, from){
  histReturn = from || 'home';
  histView = sid || null;
  histFilter = 'all';
  showMain('history');
  renderHistory();
}
/* Redraw whatever is showing after the saved sessions change. */
function refreshHistory(){
  renderSetupSummary();
  if ($('historySection').style.display !== 'none') renderHistory();
}
const fmtDate = t => new Date(t).toLocaleString(undefined, {weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'});
const topicName = id => { const t = topics.find(x => x.id === id); return t ? t.name : id; };
const levelLabel = n => LEVELS[n - 1] ? levelTitle(n) : `Level ${n}`;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
function renderHistory(){
  const box = $('historyBody');
  box.textContent = '';
  const s = histView && sessions.find(x => x.sid === histView);
  if (histView && !s) histView = null;
  $('topTitle').textContent = s ? (histReturn === 'ended' ? 'Session summary' : 'Session') : 'Session history';
  syncBack();
  if (s) return renderSessionDetail(s, box);

  if (!sessions.length) {
    const c = el('div', 'card');
    c.appendChild(el('div', 'emptyMsg', 'No sessions yet. Start practicing and check a few sentences: each one is saved here so you can go back over your mistakes.'));
    box.appendChild(c);
    return;
  }
  box.appendChild(el('div', 'sub', 'Tap a session to see its sentences, or to review the ones you missed.'));
  sessions.forEach(x => {
    const b = el('button', 'histRow');
    b.type = 'button';
    const left = el('div', 'hrMain');
    left.appendChild(el('b', '', topicName(x.topic) + (x.reviewOf ? ' · review' : '')));
    left.appendChild(el('span', '', `${levelLabel(x.level)} · ${fmtDate(x.started)}`));
    b.appendChild(left);
    const right = el('div', 'hrStats');
    const sc = sessionScore(x);
    right.appendChild(el('b', scoreClass(sc), fmtScore(sc)));
    right.appendChild(el('span', '', `${plural(x.items.length, 'sentence')} · ${x.items.filter(needsReview).length} to review`));
    b.appendChild(right);
    b.onclick = () => { histView = x.sid; histFilter = 'all'; renderHistory(); window.scrollTo({top: 0}); };
    box.appendChild(b);
  });
}
function renderSessionDetail(s, box){
  const checked = s.items.filter(it => it.attempts.length);
  const skipped = s.items.length - checked.length;
  const hinted = checked.filter(it => itemHints(it).length).length;
  const toReview = s.items.filter(needsReview);
  const sc = sessionScore(s);

  const head = el('div', 'card histHead');
  head.appendChild(el('b', '', topicName(s.topic) + (s.reviewOf ? ' · review' : '')));
  head.appendChild(el('div', 'hhSub', `${levelLabel(s.level)} · ${fmtDate(s.started)}`));
  head.appendChild(el('div', 'hhScore ' + scoreClass(sc), fmtScore(sc)));
  head.appendChild(el('div', 'hhSub', sc == null ? 'No sentences checked' : 'average score per sentence'));
  const facts = [plural(checked.length, 'sentence') + ' checked'];
  if (skipped) facts.push(skipped + ' skipped');
  if (hinted) facts.push(plural(hinted, 'sentence') + ' with hints');
  head.appendChild(el('div', 'hhFacts', facts.join(' · ')));
  if (toReview.length) {
    const rb = el('button', 'primary hhReview', `Review session (${plural(toReview.length, 'sentence')})`);
    rb.type = 'button';
    rb.onclick = () => startSession(s);
    head.appendChild(rb);
    head.appendChild(el('div', 'hhNote', 'Go over the sentences you got wrong, skipped, or needed a hint for.'));
  } else if (checked.length) head.appendChild(el('div', 'hhNote', 'Every sentence was right with no hints. Nice work!'));
  box.appendChild(head);

  const chips = el('div', 'chips histChips');
  [['all', `All (${s.items.length})`], ['review', `To review (${toReview.length})`]].forEach(([k, label]) => {
    const c = el('button', 'chip' + (histFilter === k ? ' active' : ''), label);
    c.type = 'button';
    c.onclick = () => { histFilter = k; renderHistory(); };
    chips.appendChild(c);
  });
  box.appendChild(chips);

  const list = histFilter === 'review' ? toReview : s.items;
  if (!list.length) box.appendChild(el('div', 'sub', histFilter === 'review' ? 'Nothing to review in this session.' : 'Nothing saved yet.'));
  list.forEach(it => box.appendChild(historyItem(it, s.items.indexOf(it) + 1)));

  const del = el('button', 'ghost histDel', 'Delete this session');
  del.type = 'button';
  del.onclick = () => {
    if (del.dataset.sure) { deleteSession(s); return; }
    del.dataset.sure = '1';
    del.textContent = 'Tap again to delete it for good';
  };
  box.appendChild(del);
}
function historyItem(it, n){
  const a = it.attempts.length ? lastTry(it) : null;
  const sc = itemScore(it);
  const c = el('div', 'card histItem');
  const top = el('div', 'top');
  top.appendChild(el('span', '', `#${n} · ${it.verbEn} · ${personLabel(it.p)} · ${it.t}`));
  top.appendChild(el('span', 'hiScore ' + (a ? scoreClass(sc) : 'skip'), a ? fmtScore(sc) : 'Skipped'));
  c.appendChild(top);
  c.appendChild(el('div', 'hiEnglish', it.english));
  const hints = itemHints(it);
  if (hints.length) c.appendChild(el('div', 'hiHints', 'Used a hint (no points off): ' + hints.join(', ')));
  if (a) {
    c.appendChild(el('div', 'label', 'You said'));
    c.appendChild(el('div', 'line', a.answer));
  }
  const right = a && a.fix ? (a.fix.corrected_vowels || a.fix.corrected) : it.hebrew;
  if (right) {
    c.appendChild(el('div', 'label', 'Correct'));
    c.appendChild(el('div', 'line hiCorrect', right));
  }
  const real = it.attempts.filter(x => !x.retry).length, again = it.attempts.filter(x => x.retry);
  if (real > 1) c.appendChild(el('div', 'trans', `Checked ${real} times; showing your last try.`));
  if (again.length) { const g = again[again.length - 1]; c.appendChild(el('div', 'trans', `Said it again from memory: ${fmtScore(tryScore(g))}`)); }
  const wo = it.attempts.length && it.attempts[0].wordOutcome;
  if (wo && wo.length) c.appendChild(wordOutcomeView(wo));
  if (a && a.fix) {
    const more = el('button', 'ghost', 'Show full corrections');
    more.type = 'button';
    const fx = el('div', 'fixbox');
    fx.hidden = true;
    more.onclick = () => {
      if (fx.hidden && !fx.childNodes.length) fixView(a.fix, {inf: it.inf, p: it.p, t: it.t, note: it.note}, fx);
      fx.hidden = !fx.hidden;
      more.textContent = fx.hidden ? 'Show full corrections' : 'Hide corrections';
    };
    c.appendChild(more);
    c.appendChild(fx);
  }
  return c;
}
