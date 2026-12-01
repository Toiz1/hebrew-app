/* ============================================================
   word-help.js: tap a word in the English sentence to see its Hebrew,
   hear it, and add it to My words. Words already in My words stay
   hidden (you should recall them) and offer "Review card" instead.
   ============================================================ */

/* ---------- word help: tap a word in the English line ---------- */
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
/* In My words: one of your own words, or a master-list word you have practiced. */
const inVocab = he => vwords.some(v => plainHe(v.he) === plainHe(he)) || (() => { const m = findWord(he); return !!(m && isSeen(m.id)); })();
/* A word already in My words no longer shows its Hebrew: the learner should recall it. */
function lockWord(btn){
  btn.onclick = () => {
    if (openTip === btn) { hideWord(); return; }
    hideWord();
    openTip = btn; btn.classList.add('on');
    /* a small floating pill just under the word, like an app tooltip */
    const box = $('english');
    const pill = el('button', 'reviewPill', 'Review card →');
    pill.id = 'reviewPill';
    pill.onclick = e => { e.stopPropagation(); noteHint(`reviewed "${btn.textContent}"`, btn.dataset.he); openCard(btn.dataset.he); };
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
    noteHint(`looked up "${w.en}"`, w.he); /* a hint, not a mistake */
    pop.appendChild(el('div', 'wpHe', w.he));
    pop.appendChild(el('div', 'wpEn', w.en + (w.type ? ' · ' + w.type : '')));
  }
  const row = el('div', 'wpRow');
  const hear = el('button', '', 'Hear it');
  hear.onclick = () => speak(w.he);
  const add = el('button', 'primary', '+ Add to My words');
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
