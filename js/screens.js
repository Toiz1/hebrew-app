/* ============================================================
   screens.js: moving around the app. The topic menu, the level buttons,
   which card shows on the practice screen, and switching between the
   Home, Practice, My words, Binyanim and Session history screens.
   ============================================================ */

/* The level path on the setup screen: five steps, grammar first, then words. */
function renderLevels(){
  const box = $('levels');
  box.textContent = '';
  const open = unlockedLevel(); /* the same in every category */
  LEVELS.forEach((L, i) => {
    const n = i + 1, locked = n > open;
    const b = el('button', 'pathStep' + (n === level ? ' active' : '') + (locked ? ' locked' : ''));
    b.type = 'button';
    b.appendChild(el('span', 'psNum', String(n)));
    const txt = el('span', 'psText');
    txt.appendChild(el('b', '', L.title));
    txt.appendChild(el('span', '', L.info));
    b.appendChild(txt);
    b.appendChild(el('span', 'psFocus ' + L.focus, L.focus === 'words' ? 'Words' : 'Grammar'));
    b.title = `Level ${n} · ${L.title} (roughly CEFR ${L.cefr})` + (locked ? ' (locked)' : '');
    b.onclick = () => { level = n; renderLevels(); renderSetupSummary(); };
    box.appendChild(b);
  });
  const L = LEVELS[level - 1];
  $('levelInfo').textContent = '';
  $('levelInfo').appendChild(el('b', '', levelTitle(level)));
  $('levelInfo').appendChild(el('div', '', L.who));
  $('levelInfo').appendChild(el('div', 'cefrNote', `Roughly CEFR ${L.cefr}, the international scale, as a guide only.`));
  renderLevelProgress();
  /* a locked level can be looked at, not practiced */
  const locked = level > open;
  $('startSession').disabled = locked;
  $('startSession').textContent = locked ? `Locked: know ${Math.round(LEVEL_UP * 100)}% of the Level ${open} words first` : 'Start session';
}
function renderList(){
  $('listTitle').textContent = topic().name + ' · Level ' + level + ' (' + verbsNow().length + ' verbs)';
  const box = $('vlist');
  box.textContent = '';
  const pool = verbsNow();
  pool.forEach((v, i) => {
    if (pool.own && i === pool.own.length && pool.core.length) box.appendChild(el('div', 'listSub', 'Core verbs that fit here'));
    const r = el('div', 'vrow');
    const left = el('span', '', v.en);
    left.appendChild(binyanTag(v.inf));
    r.appendChild(left);
    r.appendChild(el('span', 'he', voweled(v.inf)));
    box.appendChild(r);
  });
}
function syncPractice(){
  const inPractice = view === 'practice';
  $('practiceView').style.display = inPractice && hasItem ? '' : 'none';
  $('emptyView').style.display = inPractice && !hasItem ? '' : 'none';
  $('tally').style.display = inPractice ? '' : 'none';
  $('listView').style.display = view === 'list' ? '' : 'none';
  $('emptyTitle').textContent = topic().name + ' · Level ' + level;
  $('emptyAvg').textContent = graded ? Math.round(100 * (totalWords - totalMistakes) / totalWords) + '% correct' : '';
}
function resetItem(){
  reqId++;
  if (listening) { pressing = false; micToggle(); }
  hasItem = false;
  current = null;
  resetBox('');
  setFix(null);
  setStatus('');
  syncPractice();
}
function showView(v){
  view = v;
  $('tabPractice').classList.toggle('active', v === 'practice');
  $('tabList').classList.toggle('active', v === 'list');
  syncPractice();
}
function renderGender(){
  const box = $('genderSel');
  box.textContent = '';
  [['male', 'Man'], ['female', 'Woman']].forEach(([g, name]) => {
    const b = el('button', g === gender ? 'active' : '', name);
    b.onclick = () => {
      if (g === gender) return;
      gender = g;
      try { localStorage.setItem(GENDER_KEY, g); } catch (_) {}
      renderGender();
      if (hasItem) resetItem(); else setStatus('');
    };
    box.appendChild(b);
  });
}

/* ---------- main tabs ---------- */
/* One way to each place: home has the three choices, every other screen has a Home button. */
const SCREEN_TITLES = {setup: 'Level & focus', verbs: 'Practice', history: 'Session history', vocab: 'My words', shon: 'Tsav Rishon', binyan: 'Binyanim'};

/* ---------- home screen ---------- */
/* The Continue card (your level, focus and progress) and the review count. */
function renderHome(){
  if (!$('homeContinue')) return;
  const st = levelStats(level), pct = st.total ? Math.round(100 * st.known / st.total) : 0;
  $('hcLevel').textContent = levelTitle(level);
  $('hcFocus').textContent = (wordFocus(level) ? 'Words focus' : 'Grammar focus') + ' · ' + topicName(topicId);
  $('hcFill').style.width = pct + '%';
  $('hcProg').textContent = st.total ? `${st.known} of ${st.total} level ${level} words known` : '';
  const today = dailyCount(), done = today >= DAILY_GOAL;
  const dots = $('hcDots');
  dots.textContent = '';
  for (let i = 0; i < DAILY_GOAL; i++) dots.appendChild(el('i', i < today ? 'on' : ''));
  $('hcDailyText').textContent = done ? `Daily goal done: ${today} sentences today` : `Today: ${today} of ${DAILY_GOAL} sentences`;
  $('hcDaily').classList.toggle('done', done);
  const due = typeof dueItems === 'function' ? dueItems().length : 0;
  $('homeReviewCount').textContent = due ? `${due} word${due === 1 ? '' : 's'} ready to review` : 'Nothing due right now';
  $('homeReview').classList.toggle('hasDue', due > 0);
}
let mainNow = 'home'; /* the screen showing now */
let binyanReturn = false; /* Binyanim opened from a verb lesson: Back returns to the sentence */
/* Where the Back button goes from each screen (anything not listed goes Home). */
function backTarget(){
  if (mainNow === 'verbs') return 'setup';
  if (mainNow === 'binyan' && binyanReturn && session) return 'verbs';
  if (mainNow === 'history') return histReturn === 'ended' ? 'home' : histView && histReturn !== 'verbs' ? 'historyList' : histReturn;
  return 'home';
}
function goBack(){
  const t = backTarget();
  if (t === 'historyList') { histView = null; renderHistory(); window.scrollTo({top: 0}); syncBack(); return; }
  if (t === 'setup') { renderTopics(); renderLevels(); }
  showMain(t);
}
const BACK_NAMES = {home: 'Home', setup: 'Setup', verbs: 'Practice', historyList: 'All sessions'};
function syncBack(){ $('backHome').innerHTML = '&#8249; ' + BACK_NAMES[backTarget()]; }
function showMain(m){
  mainNow = m;
  if (m === 'home') { fcReturn = false; binyanReturn = false; renderHome(); }
  if (m === 'verbs') binyanReturn = false;
  if (listening) { pressing = false; micToggle(); }
  if (vRec) { try { vRec.stop(); } catch (_) {} }
  $('homeSection').style.display = m === 'home' ? '' : 'none';
  $('verbSection').style.display = m === 'verbs' ? '' : 'none';
  $('vocabSection').style.display = m === 'vocab' ? '' : 'none';
  $('shonSection').style.display = m === 'shon' ? '' : 'none';
  $('binyanSection').style.display = m === 'binyan' ? '' : 'none';
  $('setupSection').style.display = m === 'setup' ? '' : 'none';
  $('historySection').style.display = m === 'history' ? '' : 'none';
  $('topbar').hidden = m === 'home';
  $('topTitle').textContent = SCREEN_TITLES[m] || '';
  syncBack();
  window.scrollTo({top: 0});
}
