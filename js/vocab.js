/* ============================================================
   vocab.js: My words, the Word list tab, and adding words.
   A word from the master list (data/words.json) is tracked by progress.js:
   "adding" it just starts its reviews. A word that is not in the master list
   is your own word, saved here (vwords):
   on claude.ai to the learner's account (vcol, a cloud collection),
   anywhere else in this browser (localStorage).
   The list itself (myWordItems) and the reviews are in flashcards.js.
   ============================================================ */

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
  storeStart(null);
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
    storeStart(vcol);
    const timer = setTimeout(() => setV('Still loading your words…'), 10000);
    vcol.where('kind', '==', 'vocab').onSnapshot(snap => {
      clearTimeout(timer);
      vwords = snap.docs.map(d => Object.assign({id: d.id}, d.data()));
      if (!$('vStatus').dataset.keep) setV('');
      renderVocab();
    }, () => { clearTimeout(timer); useLocal('Could not reach cloud saving. Saved on this device only.'); });
  } catch (_) { useLocal('Saved on this device only (cloud saving is not available here).'); }
}

/* Saves one word to My words. Returns true, or a short message saying why not.
   A master-list word joins My words as Learning, first review tomorrow. */
async function saveVocab(rec){
  if (vwords.some(w => plainHe(w.he) === plainHe(rec.he))) return 'Already in My words';
  const m = findWord(rec.he);
  if (m) {
    if (isSeen(m.id)) return 'Already in My words';
    updateWord(m.id, 'hint');
    try { await saveProgress(); } catch (_) {}
    renderVocab();
    return true;
  }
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
  if (inVocab(he)) { setV('That Hebrew word is already in your list.'); return; }
  $('vAdd').disabled = true;
  const ok = await saveVocab({kind: 'vocab', he, en, type: $('vType').value, note: $('vNote').value.trim(), createdAt: Date.now()});
  $('vAdd').disabled = false;
  if (ok === true) { $('vHe').value = ''; $('vEn').value = ''; $('vNote').value = ''; setV('Added.'); $('vHe').focus(); }
  else setV(ok === 'Already in My words' ? 'That Hebrew word is already in your list.' : ok);
}
async function removeWord(id){
  try {
    if (vcol) await vcol.doc(id).delete();
    else { vwords = vwords.filter(w => w.id !== id); saveLocal(); renderVocab(); }
  } catch (_) { setV('Could not remove that word. Try again.'); }
}

/* Redraws everything that shows My words: the flashcards, the Word list and the home counts. */
function renderVocab(){
  renderCards();
  renderVocabList();
  const n = myWordItems().length;
  $('homeVocabCount').textContent = n + ' word' + (n === 1 ? '' : 's');
  if (typeof renderHome === 'function' && $('homeSection').style.display !== 'none') renderHome();
}
function renderVocabList(){
  const items = myWordItems();
  const chips = $('vChips');
  chips.textContent = '';
  ['all'].concat(VTYPES).forEach(f => {
    const b = el('button', 'chip' + (f === vfilter ? ' active' : ''), f === 'all' ? 'All' : f[0].toUpperCase() + f.slice(1));
    b.onclick = () => { vfilter = f; renderVocabList(); };
    chips.appendChild(b);
  });
  const typeOf = it => VTYPES.includes(it.type) ? it.type : 'other';
  const q = $('vSearch').value.trim().toLowerCase();
  const when = it => it.custom ? (it.custom.createdAt || 0) : ((progOf(it.wid) || {}).last || 0);
  const shown = items
    .filter(it => vfilter === 'all' || typeOf(it) === vfilter)
    .filter(it => !q || plainHe(it.he).includes(plainHe(q)) || (it.en || '').toLowerCase().includes(q) || (it.note || '').toLowerCase().includes(q))
    .sort((a, b) => when(b) - when(a));
  $('vCount').textContent = items.length + ' word' + (items.length === 1 ? '' : 's') + (shown.length !== items.length ? ' · ' + shown.length + ' shown' : '');
  const list = $('vList');
  list.textContent = '';
  if (!shown.length) { list.appendChild(el('div', 'vempty', items.length ? 'No words match.' : 'No words yet. Every word you practice joins this list, or add your own above.')); return; }
  shown.forEach(it => {
    const row = el('div', 'wrow');
    const left = el('div', '');
    left.appendChild(el('div', 'en', it.en || ''));
    const meta = el('div', 'meta');
    meta.appendChild(el('span', 'tag', it.type || 'other'));
    const st = itemStrength(it);
    meta.appendChild(el('span', 'srsPill s' + st, STRENGTHS[st]));
    if (it.custom) meta.appendChild(el('span', 'tag own', 'your word'));
    if (it.note) meta.appendChild(document.createTextNode(it.note));
    left.appendChild(meta);
    const he = el('button', 'he', it.he || '');
    he.onclick = () => speak(it.he || '');
    row.appendChild(left); row.appendChild(he);
    if (it.custom) { /* only your own words can be removed; practiced words keep their progress */
      const id = it.custom.id;
      const rm = el('button', 'rm' + (vpendingDel === id ? ' sure' : ''), vpendingDel === id ? 'Sure?' : 'Remove');
      rm.onclick = () => {
        if (vpendingDel === id) { vpendingDel = null; removeWord(id); }
        else { vpendingDel = id; renderVocabList(); setTimeout(() => { if (vpendingDel === id) { vpendingDel = null; renderVocabList(); } }, 3000); }
      };
      row.appendChild(rm);
    }
    list.appendChild(row);
  });
}
