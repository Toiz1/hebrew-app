/* ============================================================
   screens.js: moving around the app. The topic menu, the level buttons,
   which card shows on the practice screen, and switching between the
   Home, Practice, My vocab and Tsav Rishon screens.
   ============================================================ */

function chooseTopic(id){
  if (id === topicId) return;
  if (listening) { pressing = false; micToggle(); }
  topicId = id;
  renderChips();
  renderList();
  if (hasItem) nextItem(); else resetItem();
}
function renderChips(){
  const sel = $('topicSel');
  sel.textContent = '';
  TOPIC_GROUPS.forEach(([label, ids]) => {
    const g = document.createElement('optgroup');
    g.label = label;
    ids.forEach(id => {
      const tp = topics.find(t => t.id === id);
      if (!tp) return;
      const o = document.createElement('option');
      o.value = tp.id;
      o.textContent = tp.name;
      g.appendChild(o);
    });
    sel.appendChild(g);
  });
  sel.value = topicId;
}
function renderLevels(){
  const box = $('levels');
  box.textContent = '';
  [1, 2, 3].forEach(n => {
    const b = el('button', n === level ? 'active' : '', n + ' · ' + levelNames[n - 1]);
    b.onclick = () => {
      if (n === level) return;
      if (listening) { pressing = false; micToggle(); }
      level = n;
      renderLevels();
      renderList();
      if (hasItem) nextItem(curVerb); else resetItem();
    };
    box.appendChild(b);
  });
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
const SCREEN_TITLES = {verbs: 'Practice', vocab: 'My vocab', shon: 'Tsav Rishon', binyan: 'Binyanim'};
function showMain(m){
  if (m === 'home') fcReturn = false;
  if (listening) { pressing = false; micToggle(); }
  if (vRec) { try { vRec.stop(); } catch (_) {} }
  $('homeSection').style.display = m === 'home' ? '' : 'none';
  $('verbSection').style.display = m === 'verbs' ? '' : 'none';
  $('vocabSection').style.display = m === 'vocab' ? '' : 'none';
  $('shonSection').style.display = m === 'shon' ? '' : 'none';
  $('binyanSection').style.display = m === 'binyan' ? '' : 'none';
  $('topbar').hidden = m === 'home';
  $('topTitle').textContent = SCREEN_TITLES[m] || '';
  window.scrollTo({top: 0});
}
