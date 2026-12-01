/* ============================================================
   flashcards.js: My words, and reviewing them with spaced repetition.

   My words is ONE list (App 4). It holds:
     - every word from the master list you have practiced (progress.js keeps its strength), and
     - words you added yourself that are not in the master list (vocab.js saves them).
   Both use the same strength scale (STRENGTHS: New, Learning, Getting there, Known)
   and the same timing (SRS_DAYS), and both come up in the same review.
   ============================================================ */

/* ---------- spaced repetition ----------
   Each word keeps {box, due, seen}. Knew it: one box up, next review further away.
   Kind of: back to Learning, again tomorrow. Didn't know: back to the start, seen again this session. */
const SRS_DAYS = [0, 1, 3, 7, 16, 35];
const DAY = 86400000;
const srsOf = w => Object.assign({box: 0, due: 0, seen: 0}, w.srs || {});
/* 0 New, 1 Learning, 2 Getting there, 3 Known (the same as strength() in progress.js) */
const strengthOf = s => !s.seen ? 0 : s.box >= 4 ? 3 : s.box >= 2 ? 2 : 1;
let fcReturn = false, fcQueue = null, fcIdx = 0, fcShown = false, fcDone = 0, srsPick = null, vview = 'list';

/* Every word in My words, in one shape:
   {key, he, en, type, note, custom (your own word) or wid (a master-list id), s: {box, due, seen}} */
function myWordItems(){
  const out = vwords.map(w => ({key: 'c:' + w.id, he: w.he, en: w.en, type: w.type, note: w.note, custom: w, s: srsOf(w)}));
  Object.keys(wordProg).forEach(id => {
    const w = wordById(id);
    if (!w || !isSeen(id)) return;
    out.push({key: 'm:' + id, he: w.vowels || w.he, en: w.en, type: w.type, note: '', wid: id, s: Object.assign({box: 0, due: 0, seen: 0}, progOf(id))});
  });
  return out;
}
const itemStrength = it => strengthOf(it.s);
const dueItems = () => myWordItems().filter(it => it.s.due <= Date.now()).sort((a, b) => a.s.due - b.s.due || a.s.box - b.s.box);
async function rateItem(it, r){
  if (it.custom) { await rateWord(it.custom, r); it.s = srsOf(it.custom); return; }
  updateWord(it.wid, r === 2 ? 'right' : r === 1 ? 'hint' : 'wrong');
  it.s = Object.assign({}, progOf(it.wid));
  try { await saveProgress(); } catch (_) {}
}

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
/* Opens one word as a card (from "Review card" on a practice sentence). */
const sameWord = (it, he) => plainHe(it.he) === plainHe(he) || (it.wid && findWord(he) && findWord(he).id === it.wid);
function openCard(he){
  const it = myWordItems().find(x => sameWord(x, he));
  if (!it) return;
  hideWord();
  showMain('vocab');
  fcQueue = [it]; fcIdx = 0; fcShown = false; fcDone = 0; fcReturn = true;
  showVocabView('cards');
}
function startReview(all){
  fcReturn = false;
  const list = all ? myWordItems().sort(() => Math.random() - .5) : dueItems();
  fcQueue = list.slice(0, 20); fcIdx = 0; fcShown = false; fcDone = 0;
  renderCards();
}
function renderCards(){
  if (vview !== 'cards') return;
  const items = myWordItems();
  /* the four strengths: tap one to list its words */
  const stats = $('srsStats');
  stats.textContent = '';
  STRENGTHS.forEach((name, n) => {
    const b = el('button', 'srsStat s' + n + (srsPick === n ? ' sel' : ''));
    b.appendChild(el('b', '', String(items.filter(it => itemStrength(it) === n).length)));
    b.appendChild(el('span', '', name));
    b.onclick = () => { srsPick = srsPick === n ? null : n; renderCards(); };
    stats.appendChild(b);
  });
  const sl = $('srsList');
  sl.textContent = '';
  if (srsPick !== null) {
    const words = items.filter(it => itemStrength(it) === srsPick);
    sl.appendChild(el('div', 'srsListTitle', STRENGTHS[srsPick] + ' · ' + words.length));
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
  if (!items.length) { setFc('No words yet. Practice a few sentences: every word you practice joins My words. You can also add your own in Word list.'); return; }
  if (!fcQueue || fcIdx >= fcQueue.length) {
    const due = dueItems().length;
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
  top.appendChild(el('span', '', STRENGTHS[itemStrength(w)]));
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
      await rateItem(w, r);
      if (r === 0 && fcQueue.indexOf(w, fcIdx + 1) < 0) fcQueue.push(w);
      fcIdx++; fcDone++; fcShown = false;
      renderCards();
      renderVocabList();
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
