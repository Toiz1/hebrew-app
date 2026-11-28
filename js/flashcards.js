/* ============================================================
   flashcards.js: reviewing My vocab words with spaced repetition.
   ============================================================ */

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
