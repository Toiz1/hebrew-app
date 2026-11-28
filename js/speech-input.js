/* ============================================================
   speech-input.js: the answer box and the "Hold to talk" mic.

   Two ways to hear speech:
     dict   = claude.ai's dictation (when the app runs on claude.ai)
     webRec = Chrome's own speech recognition (fallback, and on your computer)
   kbMode   = neither works here, so Speak opens the phone keyboard and its mic.

   Words appear in the box with a typewriter effect: "goal" is the text we
   want to show, "shown" is what is on screen now, "committed" is the speech
   that is final (will not change any more).
   The buttons and keys that start and stop the mic are wired up in main.js.
   ============================================================ */

/* ---------- what the mic remembers ---------- */
let committed = "", goal = "", shown = "", typeTimer = null;
let listening = false; /* is a speech engine running right now? */
let kbMode = false; /* no speech API in this view (e.g. phone app): Speak buttons open the keyboard and its mic instead */
/* dictRestart / webIgnore: the learner edited the box mid-speech, so ignore what the engine still sends. */
let dictRestart = false, webIgnore = false;
/* lastPartial: dictation's words not yet final. sessionBase / sessionPrev: Chrome's text before
   and during this listening session. */
let lastPartial = '', sessionBase = '', sessionPrev = '';

function switchToKeyboard(){ kbMode = true; pressing = false; listening = false; updateMic(); focusForKeyboard('ans'); setStatus('This phone blocks the mic for this page. The keyboard is open: tap the microphone on it and pick Hebrew.'); }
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
/* No punctuation is added to spoken answers (grading ignores punctuation anyway). */
const withQ = t => t.replace(/[\s?!.,;:\u05BE]+$/, '');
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
    sessionBase = committed; sessionPrev = ''; carry = '';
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
  goal = committed; shown = committed; lastPartial = ''; dCarry = ''; carry = '';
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
