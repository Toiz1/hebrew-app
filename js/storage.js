/* ============================================================
   storage.js: the one place that saves the learner's practice data:
   sessions (Session history) and word progress (word strengths).
   (My vocab still saves itself, in vocab.js.)

   Each record has a "kind" ('session' or 'progress') and a "key" that is
   unique within its kind. Two places it can live:
     - on claude.ai: the learner's cloud collection (the same one My vocab uses);
     - anywhere else: this browser (localStorage), one list per kind.
   To move to another backend later, only this file needs to change.

   storeWatch(kind, fn)   fn(list) is called with every saved record now and after each change
   storeSave(kind, rec)   adds or replaces the record with rec.key
   storeDelete(kind, key) removes it
   storeStart(col)        called once, from initVocab, with the cloud collection or null
   ============================================================ */

/* localStorage names (sessions keep the name they already had) */
const STORE_LOCAL = {session: 'hebrewSessionsV1', progress: 'hebrewWordProgressV1'};
let storeCol = null, storeStarted = false;
const storeFns = {};      /* kind -> [listeners] */
const storeIds = {};      /* kind -> {key: cloud document id} */
const storePending = {};  /* kind|key -> {promise, again}: a first cloud save still on its way */

const storeKeyOf = rec => rec.key || rec.sid; /* older saved sessions have only "sid" */
function storeWatch(kind, fn){
  (storeFns[kind] || (storeFns[kind] = [])).push(fn);
  if (storeStarted) storeListen(kind);
}
function storeStart(col){
  storeCol = col;
  storeStarted = true;
  Object.keys(storeFns).forEach(storeListen);
}
const storeTell = (kind, list) => (storeFns[kind] || []).forEach(fn => { try { fn(list); } catch (_) {} });

/* ---------- this browser ---------- */
function storeLocalList(kind){
  try { const a = JSON.parse(localStorage.getItem(STORE_LOCAL[kind] || 'hebrewStore_' + kind) || '[]'); return Array.isArray(a) ? a : []; } catch (_) { return []; }
}
/* Writes the list. If the browser is full, the oldest records are dropped until it fits. */
function storeLocalWrite(kind, list){
  const name = STORE_LOCAL[kind] || 'hebrewStore_' + kind;
  list = list.slice().sort((a, b) => (b.updated || 0) - (a.updated || 0));
  while (list.length) {
    try { localStorage.setItem(name, JSON.stringify(list)); return list; } catch (_) { list.pop(); }
  }
  try { localStorage.removeItem(name); } catch (_) {}
  return list;
}

/* ---------- listening ---------- */
function storeListen(kind){
  if (!storeCol) { storeTell(kind, storeLocalList(kind)); return; }
  try {
    storeCol.where('kind', '==', kind).onSnapshot(snap => {
      const ids = storeIds[kind] || (storeIds[kind] = {});
      const list = snap.docs.map(d => { const r = d.data(); ids[storeKeyOf(r)] = d.id; return r; });
      storeTell(kind, list);
    }, () => { storeCol = null; storeListen(kind); }); /* cloud unreachable: fall back to this browser */
  } catch (_) { storeCol = null; storeListen(kind); }
}

/* ---------- saving ---------- */
async function storeSave(kind, rec){
  rec = Object.assign({}, rec, {kind, key: storeKeyOf(rec), updated: rec.updated || Date.now()});
  if (!storeCol) {
    const list = storeLocalList(kind).filter(r => storeKeyOf(r) !== rec.key);
    list.push(rec);
    storeTell(kind, storeLocalWrite(kind, list));
    return;
  }
  const ids = storeIds[kind] || (storeIds[kind] = {});
  const pk = kind + '|' + rec.key;
  if (ids[rec.key]) { await storeCol.doc(ids[rec.key]).update(rec); return; }
  /* the first save is still on its way: save again with the newest copy once it lands */
  if (storePending[pk]) { storePending[pk].again = rec; return storePending[pk].promise; }
  const p = storePending[pk] = {again: null, promise: null};
  p.promise = (async () => {
    try {
      const ref = await storeCol.add(rec);
      if (ref && ref.id) ids[rec.key] = ref.id;
    } finally { delete storePending[pk]; }
    if (p.again) await storeSave(kind, p.again);
  })();
  return p.promise;
}
async function storeDelete(kind, key){
  if (!storeCol) { storeTell(kind, storeLocalWrite(kind, storeLocalList(kind).filter(r => storeKeyOf(r) !== key))); return; }
  const ids = storeIds[kind] || {};
  if (ids[key]) { await storeCol.doc(ids[key]).delete(); delete ids[key]; }
}
