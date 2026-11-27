/* ============================================================
   vocab-mic.js: the two Speak buttons on the "Add a word" form
   (one for the Hebrew word, one for the English meaning).
   ============================================================ */

/* ---------- vocab microphones ---------- */
let vTarget = null, vBase = '', vRec = null;
const vClean = t => {
  let x = vTarget === 'vHe' ? hebrewOnly(t) : t;
  return x.replace(/[.!?,;]+\s*$/, '');
};
function vSetText(t){ if (vTarget) $(vTarget).value = t; }
function updateVMics(){
  [['vHe', 'vHeMic'], ['vEn', 'vEnMic']].forEach(([t, b]) => {
    $(b).classList.toggle('on', vTarget === t);
    $(b).textContent = vTarget === t ? 'Stop' : 'Speak';
  });
}
function vFinish(msg){ vTarget = null; vRec = null; updateVMics(); setV(msg || ''); }
function vState(state, reason){
  if (state !== 'idle') { updateVMics(); return; }
  vFinish(
    reason === 'not_granted' ? 'Microphone is not allowed for this page. Allow it, then tap Speak again.'
    : reason === 'unavailable' ? 'Speech is not available here. Type instead.'
    : reason === 'rate_limited' ? 'The mic is busy. Wait a moment and try again.'
    : reason === 'upstream_error' ? 'The mic stopped because of an error. Try again or type.'
    : ''
  );
}
function startWebV(lang){
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { vFinish('Speech is not available here. Type instead.'); return; }
  const r = new SR();
  vRec = r;
  r.lang = lang === 'he' ? 'he-IL' : 'en-US';
  r.interimResults = true;
  r.continuous = false;
  r.onresult = e => {
    let full = '';
    for (let i = 0; i < e.results.length; i++) full += e.results[i][0].transcript;
    vSetText(joinText(vBase, vClean(full)));
  };
  r.onerror = e => {
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { const t = vTarget; vFinish('Mic is blocked here. Keyboard opened: tap its microphone.'); kbMode = true; updateMic(); if (t) focusForKeyboard(t); }
    else if (e.error === 'language-not-supported') vFinish('This browser does not support that language. Type instead.');
    else if (e.error === 'network') vFinish('Speech needs an internet connection. Type instead.');
  };
  r.onend = () => { if (vTarget) vFinish(''); };
  try { r.start(); } catch (_) { vFinish('Could not start the mic. Type instead.'); }
}
function vMic(target){
  if (vTarget) {
    if (dict && dict.active()) dict.stop();
    else if (vRec) { try { vRec.stop(); } catch (_) { vFinish(''); } }
    else vFinish('');
    return;
  }
  if (listening) { setV('Stop the other microphone first.'); return; }
  if (kbMode) { focusForKeyboard(target); setV('Keyboard is open. Tap its microphone' + (target === 'vHe' ? ' and pick Hebrew' : '') + ', then speak.'); return; }
  const lang = target === 'vHe' ? 'he' : 'en';
  vTarget = target;
  vBase = $(target).value.trim();
  updateVMics();
  setV(lang === 'he' ? 'Listening… say the Hebrew word.' : 'Listening… say the English meaning.');
  if (dict) {
    dict.start({language: lang}).catch(e => {
      const code = e && e.code;
      if (code === 'unavailable' && (window.SpeechRecognition || window.webkitSpeechRecognition)) { startWebV(lang); return; }
      vFinish(
        code === 'not_granted' ? 'Microphone is not allowed for this page. Allow it, then tap Speak again.'
        : code === 'dismissed' ? 'The permission question was closed. Tap Speak to try again.'
        : code === 'stopped' ? ''
        : code === 'rate_limited' ? 'The mic is busy. Wait a moment and try again.'
        : 'Could not start the mic. Type instead.'
      );
    });
    return;
  }
  startWebV(lang);
}
