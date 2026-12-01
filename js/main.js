/* ============================================================
   main.js: loaded last. Connects every button and key to the code
   in the other files, then starts the app.
   If you wonder "what happens when I tap X?", search this file for X's id
   (the id is in index.html), then find the function it calls.
   ============================================================ */

/* ---------- practice: mic button and space bar (hold to talk) ---------- */
const micBtn = $('mic');
micBtn.addEventListener('pointerdown', e => { e.preventDefault(); try { micBtn.setPointerCapture(e.pointerId); } catch (_) {} pressMic(); });
micBtn.addEventListener('pointerup', releaseMic);
micBtn.addEventListener('pointercancel', releaseMic);
micBtn.addEventListener('contextmenu', e => e.preventDefault());
micBtn.addEventListener('click', () => { if (kbMode) { focusForKeyboard('ans'); setStatus('Keyboard is open. Tap the microphone on it and pick Hebrew, then speak.'); } });
micBtn.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); pressMic(); } });
micBtn.addEventListener('keyup', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); releaseMic(); } });
/* Space inside the answer box: a quick tap types a space as usual. Held for a moment,
   it becomes hold-to-talk: the stray space is removed and the box is deselected,
   so nothing more is typed while you speak. Tap the box again to type. */
let ansSpace = null;
$('ans').addEventListener('keydown', e => {
  if (e.key !== ' ') return;
  if (e.repeat) { e.preventDefault(); return; } /* never auto-repeat spaces */
  const box = $('ans');
  const before = box.value, caret = box.selectionStart, caretEnd = box.selectionEnd;
  ansSpace = {before, caret, caretEnd, held: false, timer: setTimeout(() => {
    if (!ansSpace) return;
    ansSpace.held = true;
    box.value = before;
    committed = goal = shown = before;
    box.blur();
    pressMic();
  }, 350)};
});
$('ans').addEventListener('keyup', e => {
  if (e.key !== ' ' || !ansSpace) return;
  clearTimeout(ansSpace.timer);
  const held = ansSpace.held;
  ansSpace = null;
  if (held) releaseMic();
});
document.addEventListener('keyup', e => {
  /* the box was deselected while holding, so its own keyup never comes */
  if (e.key === ' ' && ansSpace && ansSpace.held) { clearTimeout(ansSpace.timer); ansSpace = null; e.preventDefault(); releaseMic(); }
}, true);
/* Space bar anywhere on the practice screen, unless you are typing in a box */
document.addEventListener('keydown', e => {
  if (e.key !== ' ' || e.repeat || typingIn(e.target) || e.target === micBtn) return;
  if ($('verbSection').style.display === 'none' || $('practiceView').style.display === 'none') return;
  e.preventDefault(); pressMic();
});
document.addEventListener('keyup', e => {
  if (e.key !== ' ' || typingIn(e.target) || e.target === micBtn) return;
  if (pressing) { e.preventDefault(); releaseMic(); }
});

/* ---------- practice: answer box and buttons ---------- */
$('ans').addEventListener('input', () => {
  const v = $('ans').value;
  committed = v; goal = v; shown = v; sessionBase = v; sessionPrev = ''; lastPartial = ''; carry = ''; dCarry = '';
  clearInterval(typeTimer); typeTimer = null;
  restartListening();
});
$('check').onclick = check;
$('shapedBtn').onclick = () => {
  const box = $('shaped'), show = box.hidden;
  box.textContent = '';
  if (show) { noteHint('Hebrew word order'); box.appendChild(el('b', '', 'In Hebrew order')); box.appendChild(document.createTextNode(current.shaped || '')); }
  box.hidden = !show;
  $('shapedBtn').textContent = show ? 'Hide hint' : 'Hint: how Hebrew says it';
};
$('clear').onclick = () => { resetBox(''); setFix(null); $('ans').focus(); };
$('next').onclick = () => { noteSkip(); nextItem(); }; /* not checked = skipped, so it comes back in the review */
/* the small circle on the sentence: a new sentence with the same verb */
$('regen').onclick = () => { if (curVerb) nextItem(curVerb, true); };
$('gen').onclick = () => nextItem();
$('tabPractice').onclick = () => showView('practice');
$('tabList').onclick = () => showView('list');

/* ---------- home screen and Back button ---------- */
$('backHome').onclick = goBack;
/* Continue: start right away at your saved level and focus. Change level or focus: the setup screen. */
$('homePractice').onclick = () => startSession();
$('homeSetup').onclick = () => { renderTopics(); renderLevels(); showMain('setup'); };
$('homeReview').onclick = () => { showMain('vocab'); showVocabView('cards'); if (dueItems().length) startReview(false); };

/* ---------- practice sessions ---------- */
$('startSession').onclick = () => startSession();
$('homeHistory').onclick = () => openHistory(null, 'home');
$('topicSel').onchange = e => { topicId = e.target.value; renderSetupSummary(); renderLevels(); }; /* progress shows the focus's own words */
$('sessEnd').onclick = endSession;
$('homeVocab').onclick = () => showMain('vocab');
$('homeShon').onclick = () => showMain('shon');
$('homeBinyanim').onclick = () => { showMain('binyan'); showBinyanList(); };

/* ---------- My words ---------- */
$('vTabCards').onclick = () => showVocabView('cards');
$('vTabList').onclick = () => showVocabView('list');
$('vHeMic').onclick = () => vMic('vHe');
$('vEnMic').onclick = () => vMic('vEn');
$('vAdd').onclick = addWord;
$('vSearch').addEventListener('input', renderVocab);
$('vEn').addEventListener('keydown', e => { if (e.key === 'Enter') addWord(); });

/* ---------- background loading ---------- */
/* Keeper: whenever a sentence is on screen and none is loading in the background, start one. */
setInterval(() => {
  if (!hasItem || pre || busyMain || document.hidden) return;
  if ($('verbSection').style.display === 'none' || $('practiceView').style.display === 'none') return;
  if ($('english').textContent.startsWith('Creating')) return;
  startPrefetch();
}, 1500);

/* ---------- smoothness: press feedback + swap animations ---------- */
document.addEventListener('pointerdown', e => {
  const b = e.target.closest && e.target.closest('button');
  if (!b || b.disabled || b.classList.contains('wordTip')) return;
  b.classList.add('pressed');
  const t0 = performance.now();
  const off = () => {
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(n => b.removeEventListener(n, off));
    setTimeout(() => b.classList.remove('pressed'), Math.max(0, 200 - (performance.now() - t0))); /* stays lit at least 0.2s, even on a quick tap */
  };
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(n => b.addEventListener(n, off));
}, {passive: true});
(function(){
  const eng = $('english');
  new MutationObserver(() => {
    const loading = /^Creating/.test(eng.textContent);
    eng.classList.toggle('loading', loading);
    eng.classList.remove('swap');
    if (!loading) { void eng.offsetWidth; eng.classList.add('swap'); }
  }).observe(eng, {childList: true, characterData: true, subtree: true});
})();

/* ---------- start the app ---------- */
(async () => {
  { const lm = $('loadMsg'); if (lm) lm.remove(); }
  try { dict = await window.claude.use('dictation'); } catch (_) { dict = null; }
  try { claudeSample = await window.claude.use('sample'); } catch (_) { claudeSample = null; }
  webRec = makeWebRecognizer();
  if (dict) setupDictation();
  if (!dict && !webRec) {
    kbMode = true;
    updateMic();
    setStatus('This app cannot listen directly. Tap Speak to open your keyboard, then tap its microphone and pick Hebrew. Or open the page in Chrome for the built-in mic.');
  }
  if (!claudeSample) setStatus('Grading is not available in this view.');
  setupRating();
  storeWatch('session', onSessions); /* storage.js tells these when saved data arrives */
  storeWatch('progress', onProgress);
  renderTopics();
  renderLevels();
  renderGender();
  renderList();
  syncPractice();
  const hover = !!(window.matchMedia && window.matchMedia('(hover: hover)').matches);
  setupKeyboard('kbToggle', 'hkb', 'ans', hover);
  setupKeyboard('vkbToggle', 'vhkb', 'vHe', false);
  vocabReady = true; initVocab();
  renderHome();
})();
