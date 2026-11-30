/* ============================================================
   ratings.js: rating practice sentences, to build a sentence database.

   On a computer running the app locally (node local/server.js), a small
   👍 / 👎 pair sits in the corner of each sentence. A rating is sent to the
   local helper, which saves it in data/sentence-ratings.json with everything
   about the sentence (level, category, English, Hebrew, verb, practice words...).
   A 👎 can carry a short note on what is wrong.
   Rating the same sentence again replaces its rating.

   The buttons never show on a phone, or on claude.ai (there is no helper there).
   Good sentences are copied into the "Hebrew sentence bank" Claude Sheet when the
   owner asks Claude to sync them.
   ============================================================ */

/* window.localRating comes from local/claude-local.js, only when the app runs on this computer. */
const canRate = () => typeof window.localRating === 'function' && !!(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches);
/* A sentence's rating id: the same sentence always gets the same id. */
function ratingId(c){
  const s = c.english + '|' + c.hebrew;
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return 'r' + h.toString(36);
}
const myRatings = {}; /* rating id -> 'good' / 'bad', for this page visit */

function ratingRecord(c, rating, note){
  const L = LEVELS[level - 1];
  return {
    rid: ratingId(c), rating, note: note || '', ratedAt: new Date().toISOString(),
    level, cefr: L.cefr, topic: topicId, topicName: topic().name,
    english: c.english, hebrew: c.hebrew, shaped: c.shaped || '', context: c.context || '', note_he: c.note || '',
    verb: c.v.inf, verbEn: c.v.en, person: c.p, tense: c.t, kind: c.kind,
    wordIds: c.wordIds || [], words: (c.wordIds || []).map(id => { const w = wordById(id); return w ? `${w.he} (${w.en})` : id; })
  };
}
async function sendRating(rating, note){
  const c = current;
  if (!c || !c.english) return;
  const box = $('rateBox');
  box.dataset.state = 'saving';
  try {
    await window.localRating(ratingRecord(c, rating, note));
    myRatings[ratingId(c)] = rating;
    box.dataset.state = '';
    showRating();
  } catch (e) {
    box.dataset.state = '';
    setStatus('Could not save the rating: ' + ((e && e.message) || 'the local helper did not answer') + '. Is node local/server.js running?');
  }
}
/* Shows the buttons for the sentence on screen (called when a sentence appears). */
function showRating(){
  const box = $('rateBox'), note = $('rateNote');
  if (!canRate() || !current || !current.english) { box.hidden = true; note.hidden = true; box.parentNode.classList.remove('withRate'); return; }
  const r = myRatings[ratingId(current)] || '';
  box.hidden = false;
  box.parentNode.classList.add('withRate'); /* room for the buttons beside the sentence */
  $('rateGood').classList.toggle('on', r === 'good');
  $('rateBad').classList.toggle('on', r === 'bad');
  $('rateGood').title = r === 'good' ? 'Saved as a good sentence' : 'Good sentence: save it to the sentence bank';
  $('rateBad').title = r === 'bad' ? 'Saved as a bad sentence' : 'Bad sentence: say what is wrong';
}
function hideRating(){ $('rateBox').hidden = true; $('rateNote').hidden = true; $('rateBox').parentNode.classList.remove('withRate'); }
function setupRating(){
  $('rateGood').onclick = () => { $('rateNote').hidden = true; sendRating('good', ''); };
  $('rateBad').onclick = () => {
    const n = $('rateNote');
    n.hidden = !n.hidden;
    if (!n.hidden) { $('rateText').value = ''; $('rateText').focus(); }
  };
  const saveBad = () => { const t = $('rateText').value.trim(); $('rateNote').hidden = true; sendRating('bad', t); };
  $('rateSave').onclick = saveBad;
  $('rateText').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); saveBad(); } if (e.key === 'Escape') $('rateNote').hidden = true; });
  /* typing a note never triggers the space-bar mic */
  $('rateText').addEventListener('keyup', e => e.stopPropagation());
}
