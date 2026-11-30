/* ============================================================
   vocab.js: My vocab, the learner's own word list.
   On claude.ai words save to the learner's account (vcol, a cloud collection).
   Anywhere else they save in this browser (localStorage).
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
