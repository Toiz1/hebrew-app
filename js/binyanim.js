/* ============================================================
   binyanim.js: the Binyanim screen.
   It shows the 7 binyanim (verb patterns). Tap one to see what it means,
   its pattern table, and practice with random verbs from data/verbs.json.
   The tables and the practice box are drawn by conjugations.js.

   The whole screen is drawn by code into <div id="binyanSection"> in index.html.
   ============================================================ */

/* ---------- the 7 binyanim ----------
   id:        the name used in data/verbs.json ("binyan" field)
   en, he:    the binyan's name in English and in Hebrew
   meaning:   one line for the card
   about:     a short explanation for the binyan's own page
   passiveOf: for Pu'al and Huf'al, the active binyan they are the passive of */
const BINYAN_INFO = [
  {id: 'paal', en: "Pa'al", he: 'פָּעַל', meaning: 'The basic pattern: simple actions',
   about: "The most common binyan. Most everyday actions use it: write, eat, go, sit."},
  {id: 'nifal', en: "Nif'al", he: 'נִפְעַל', meaning: "Passive or reflexive of Pa'al",
   about: "Often something that happens to the subject, or that it does to itself. It usually starts with נִ in the past and לְהִי in the infinitive."},
  {id: 'piel', en: "Pi'el", he: 'פִּעֵל', meaning: 'Active, often a stronger action',
   about: "An active binyan. The middle root letter is doubled (a dagesh), and the infinitive starts with לְ followed by a vowel: לְדַבֵּר."},
  {id: 'pual', en: "Pu'al", he: 'פֻּעַל', passiveOf: 'piel', meaning: "Passive of Pi'el",
   about: "The passive of Pi'el: something was done to the subject. It has no infinitive, so the app practices its pattern with the root פ-ע-ל. Example: סִדֵּר (he arranged) → סֻדַּר (it was arranged)."},
  {id: 'hifil', en: "Hif'il", he: 'הִפְעִיל', meaning: 'Causing something to happen',
   about: "Often means making someone or something do an action. The past starts with הִ and the infinitive with לְהַ."},
  {id: 'hufal', en: "Huf'al", he: 'הֻפְעַל', passiveOf: 'hifil', meaning: "Passive of Hif'il",
   about: "The passive of Hif'il: something was done to the subject. It has no infinitive, so the app practices its pattern with the root פ-ע-ל. Example: הִזְמִין (he invited) → הֻזְמַן (he was invited)."},
  {id: 'hitpael', en: "Hitpa'el", he: 'הִתְפַּעֵל', meaning: 'Reflexive: to yourself, or to each other',
   about: "Doing an action to yourself (get dressed) or with each other (meet). The past starts with הִתְ and the infinitive with לְהִתְ."}
];
const binyanById = id => BINYAN_INFO.find(b => b.id === id);

/* The verbs of one binyan that have a conjugation table, most common first
   (from data/verbs.json and data/conjugations.json). */
const verbsInBinyan = id => VERB_DATA.filter(v => v.binyan === id && CONJ[v.inf]).sort((a, b) => a.tier - b.tier);

/* ---------- drawing the screen ---------- */

/* The Binyanim screen: the 7 binyanim. */
function showBinyanList(){
  const box = $('binyanSection');
  box.textContent = '';
  box.appendChild(el('div', 'label bynPick', 'The 7 binyanim · tap one to learn and practice it'));
  const grid = el('div', 'bynGrid');
  BINYAN_INFO.forEach(b => {
    const card = el('button', 'homeCard bynCard');
    card.appendChild(el('span', 'bynHe heb', b.he));
    card.appendChild(el('b', '', b.en));
    card.appendChild(el('span', 'hcSub', b.meaning));
    const count = b.passiveOf ? 'Pattern practice' : verbsInBinyan(b.id).length + ' verbs';
    card.appendChild(el('span', 'bynCount', count));
    card.onclick = () => showBinyanPage(b.id);
    grid.appendChild(card);
  });
  box.appendChild(grid);
  const quiz = el('button', 'primary bynGo', 'Quiz: which binyan is it? →');
  quiz.onclick = showBinyanQuiz;
  box.appendChild(quiz);
  window.scrollTo({top: 0});
}

/* Clears the screen and adds a back button at the top. */
function startScreen(backLabel, onBack){
  const box = $('binyanSection');
  box.textContent = '';
  const back = el('button', 'backLink', backLabel);
  back.onclick = onBack;
  box.appendChild(back);
  window.scrollTo({top: 0});
  return box;
}

/* A row of choices like [Table | Practice]. choices = [[key, label], ...].
   Tapping one calls onPick(key). */
function makeTabs(choices, current, onPick){
  const tabs = el('div', 'tabs bynTabs');
  choices.forEach(([key, label]) => {
    const b = el('button', key === current ? 'active' : '', label);
    b.onclick = () => onPick(key);
    tabs.appendChild(b);
  });
  return tabs;
}

/* One binyan's own page: what it means, then Table / Practice. */
function showBinyanPage(id){
  const b = binyanById(id);
  const box = startScreen('‹ All binyanim', showBinyanList);
  const verbs = b.passiveOf ? [] : verbsInBinyan(id);

  /* 1. what the binyan means */
  const about = el('div', 'card bynAbout');
  about.appendChild(el('div', 'bynHe big heb', b.he));
  about.appendChild(el('div', 'bynTitle', b.en + ' · ' + b.meaning));
  about.appendChild(el('p', '', b.about));
  box.appendChild(about);

  /* 2. the choices. Both panels are built once and only shown or hidden, so switching
     between Table and Practice never resets the question you are working on. */
  const tablePanel = el('div', 'card bynPanel');
  const practicePanel = el('div', 'card bynPanel');
  let current = null;        /* the practice question on screen, so the table can highlight it */
  let practiceStarted = false;
  const drawTable = () => binyanTablePanel(b, tablePanel, current);
  const tabsBox = el('div');
  const pick = key => {
    tabsBox.textContent = '';
    tabsBox.appendChild(makeTabs([['table', 'Table'], ['practice', 'Practice']], key, pick));
    tablePanel.hidden = key !== 'table';
    practicePanel.hidden = key !== 'practice';
    if (key === 'practice' && !practiceStarted) {
      practiceStarted = true;
      binyanPracticePanel(b, verbs, practicePanel, q => { current = q; drawTable(); });
    }
  };
  box.appendChild(tabsBox);
  box.appendChild(tablePanel);
  box.appendChild(practicePanel);
  drawTable();
  pick('table');

  /* Pu'al and Huf'al have no verbs of their own: send the learner to the active binyan. */
  if (b.passiveOf) {
    const active = binyanById(b.passiveOf);
    const go = el('button', 'primary bynGo', 'Go to ' + active.en + ' →');
    go.onclick = () => showBinyanPage(active.id);
    box.appendChild(go);
  }
}

/* Table tab: the binyan's pattern with the model root פ-ע-ל. If a practice question is
   on screen, its row is highlighted and named at the top. */
function binyanTablePanel(b, panel, question){
  panel.textContent = '';
  panel.appendChild(el('div', 'label', b.en + ' pattern · root פ-ע-ל'));
  if (question) {
    const ask = el('div', 'conjAsk', 'Your question: ');
    ask.appendChild(el('bdi', 'heb', question.item.he));
    ask.appendChild(document.createTextNode(' · ' + question.item.en + ' · ' + question.item.tense.toLowerCase() + ' (highlighted below)'));
    panel.appendChild(ask);
  }
  if (MODELS[b.id]) panel.appendChild(conjugationTable(MODELS[b.id], question && question.item));
  else panel.appendChild(el('div', 'fcMsg', "This binyan's pattern table hasn't been made yet."));
}

/* Practice tab: a random verb from this binyan, asked in every tense (past, present,
   future), then a new verb. You can pick the tenses in any order, but once a
   tense is answered it is locked. (Pu'al and Huf'al: their pattern with the root פ-ע-ל.)
   onQuestion is told about each new question. */
function binyanPracticePanel(b, verbs, panel, onQuestion){
  panel.appendChild(el('div', 'label', 'Practice ' + b.en));
  panel.appendChild(el('div', 'fcMsg', b.passiveOf
    ? 'Practice the pattern with the root פ-ע-ל: one person in every tense. Tap a tense to switch; once answered, it is locked. Skip starts a new round.'
    : 'A random ' + b.en + ' verb and person: answer it in every tense, then you get a new one. Tap a tense to switch; once answered, it is locked. Skip verb gives a new verb. Stuck? Switch to Table: your question is highlighted there.'));

  /* the tenses to go through: past, present, future. Command is left out of practice for now
     (it is still in the Table tab); to bring it back, remove the t.key !== 'imperative' check.
     Pu'al and Huf'al only have the tenses in their pattern table. */
  const tenses = TENSES.filter(t => t.key !== 'imperative' && (!b.passiveOf || (MODELS[b.id] && allForms(MODELS[b.id], t.key).length)));
  let verb = null;  /* the verb being practiced (not used for Pu'al and Huf'al) */
  let step = -1;    /* the tense on screen: its place in the tenses list */
  let person = 0;   /* the same person (I, you, he...) through all the tenses of one verb */
  let marks = [];   /* for the current verb: marks[i] = true (right) or false (wrong) */
  let started = false;

  /* does this verb (or pattern) have any form in that tense? */
  const hasTense = key => b.passiveOf ? true : allForms(CONJ[verb.inf], key).length > 0;
  /* a tense you can still go to: not answered yet, and the verb has it */
  const isOpen = i => marks[i] === undefined && hasTense(tenses[i].key);
  const newVerb = () => { verb = b.passiveOf ? null : rand(verbs); person = randomPerson(); marks = []; step = -1; };
  /* the question for the current verb and tense */
  const makeQuestion = () => {
    const key = tenses[step].key;
    drawTenses();
    if (b.passiveOf) return MODELS[b.id] ? questionsFromTable(MODELS[b.id], b.he, b.en + ' pattern', {tense: key, person})() : null;
    return verbQuestion(verb, key, person);
  };
  /* the first open tense after the one on screen, or else any open tense earlier on (-1: none left) */
  const nextOpen = () => {
    for (let i = step + 1; i < tenses.length; i++) if (isOpen(i)) return i;
    for (let i = 0; i < tenses.length; i++) if (isOpen(i)) return i;
    return -1;
  };
  /* Next: the next tense you haven't answered; when all are answered, a new verb */
  const questions = () => {
    if (!tenses.length || (!b.passiveOf && !verbs.length)) return null;
    if (!started) { started = true; newVerb(); }
    let i = nextOpen();
    if (i < 0) { newVerb(); i = nextOpen(); }
    step = i;
    return makeQuestion();
  };
  /* Skip verb: drop this verb completely and start a new one */
  const skipVerb = () => { newVerb(); return questions(); };
  const drill = conjugationPractice(questions, onQuestion, skipVerb, right => { marks[step] = right; drawTenses(); });

  /* The tenses in a row: ✓ right, ✗ wrong, the one on screen, still to do.
     Tap one you haven't answered to switch to it. Answered ones are locked. */
  const tenseRow = el('div', 'bynTense');
  const drawTenses = () => {
    tenseRow.textContent = '';
    const row = el('div', 'tabs bynTabs');
    tenses.forEach((t, i) => {
      const m = marks[i];
      const mark = m === true ? '✓ ' : m === false ? '✗ ' : '';
      const cls = [i === step ? 'active' : '', m === true ? 'done' : m === false ? 'missed' : '', isOpen(i) ? '' : 'locked'].join(' ').trim();
      const btn = el('button', cls, mark + t.name);
      if (isOpen(i) && i !== step) btn.onclick = () => { step = i; drill.ask(makeQuestion()); };
      row.appendChild(btn);
    });
    tenseRow.appendChild(row);
  };
  panel.appendChild(tenseRow);

  panel.appendChild(drill);
  drill.start();
}

/* ---------- quiz: which binyan is it? ----------
   A random verb from data/verbs.json; tap the binyan it belongs to.
   Every verb already has its binyan, so this needs no Claude. */
function showBinyanQuiz(){
  const box = startScreen('‹ All binyanim', showBinyanList);
  /* Pu'al and Huf'al have no infinitive, so no verb in the list uses them */
  const options = BINYAN_INFO.filter(b => !b.passiveOf);
  const score = {right: 0, asked: 0};

  const card = el('div', 'card fcCard drillCard');
  const top = el('div', 'fcTop');
  const verbLine = el('div', 'drillVerb');
  const task = el('div', 'drillTask', 'Which binyan is this verb?');
  const grid = el('div', 'bynQuiz');
  const result = el('div', 'drillResult');
  const next = el('button', '', 'Next →');
  [top, verbLine, task, grid, result, next].forEach(x => card.appendChild(x));
  box.appendChild(el('div', 'label bynPick', 'Quiz: which binyan is it?'));
  box.appendChild(card);
  box.appendChild(el('div', 'fcMsg', "Pu'al and Huf'al are not in the quiz: they have no infinitive, so no verb in the list uses them."));

  function showTop(){
    top.textContent = '';
    top.appendChild(el('span', '', 'Quiz'));
    top.appendChild(el('span', '', score.asked ? score.right + ' / ' + score.asked + ' right' : ''));
  }
  function ask(){
    const v = rand(VERB_DATA.filter(x => binyanById(x.binyan)));
    showTop();
    result.textContent = ''; result.className = 'drillResult';
    next.hidden = true;
    verbLine.textContent = '';
    const he = el('button', 'heb drillInf bynQuizVerb', voweled(v.inf));
    he.title = 'Hear it';
    he.onclick = () => speak(voweled(v.inf));
    verbLine.appendChild(he);
    verbLine.appendChild(el('span', 'drillEn', v.en));
    verbLine.appendChild(vocabButton(v));
    grid.textContent = '';
    options.forEach(b => {
      const btn = el('button', '');
      btn.appendChild(el('span', 'heb', b.he));
      btn.appendChild(el('span', '', b.en));
      btn.dataset.id = b.id;
      btn.onclick = () => answer(v, b.id);
      grid.appendChild(btn);
    });
  }
  function answer(v, picked){
    const right = picked === v.binyan;
    score.asked++; if (right) score.right++;
    showTop();
    /* colour the buttons: the right one green, a wrong pick red */
    grid.querySelectorAll('button').forEach(btn => {
      btn.disabled = true;
      if (btn.dataset.id === v.binyan) btn.classList.add('right');
      else if (btn.dataset.id === picked) btn.classList.add('wrong');
    });
    const b = binyanById(v.binyan);
    result.className = 'drillResult ' + (right ? 'ok' : 'bad');
    result.appendChild(el('div', 'drillMark', right ? '✓ Correct' : '✗ Not quite'));
    result.appendChild(el('div', 'drillPlain', b.en + ': ' + b.meaning));
    /* other verbs with the same root, shown only after answering (before, it would give clues) */
    const family = familyLine(v.inf);
    if (family) result.appendChild(family);
    next.hidden = false;
    next.focus({preventScroll: true});
  }
  next.onclick = ask;
  ask();
}
