/* ============================================================
   conjugations.js: conjugation tables and conjugation practice.

   The tables come from data/conjugations.json (one per verb) and
   data/binyan-models.json (one per binyan, with the root פ-ע-ל). Both are
   made by tools/make-conjugations.js. Each form is a pair:
   [with vowels, everyday spelling], e.g. ["דִּבַּרְתִּי", "דיברתי"].
   ["", ""] means modern Hebrew does not use that form.

   Every verb has its own table, so checking an answer is instant and needs no Claude.
   (A verb without a table is simply left out of practice: see verbsInBinyan in binyanim.js.)

   binyanim.js decides when to show a table or practice; this file draws them.
   ============================================================ */

const CONJ = APP_DATA.conjugations;    /* {infinitive without vowels: table} */
const MODELS = APP_DATA.binyanModels;  /* {binyan id: table} */
const ROOTS = APP_DATA.roots;          /* {infinitive without vowels: "ד-ב-ר"}, from data/roots.json */

/* Who each form belongs to, in the same order as the lists in the table files. */
const PEOPLE = [
  ['אני', 'I'], ['אתה', 'you (m)'], ['את', 'you (f)'], ['הוא', 'he'], ['היא', 'she'],
  ['אנחנו', 'we'], ['אתם', 'you (m, pl)'], ['אתן', 'you (f, pl)'], ['הם', 'they (m)'], ['הן', 'they (f)']
];
const PRESENT_PEOPLE = [
  ['אני / אתה / הוא', 'masculine'], ['אני / את / היא', 'feminine'],
  ['אנחנו / אתם / הם', 'masculine plural'], ['אנחנו / אתן / הן', 'feminine plural']
];
const COMMAND_PEOPLE = [['אתה', 'you (m)'], ['את', 'you (f)'], ['אתם', 'you (m, pl)'], ['אתן', 'you (f, pl)']];

/* The sections of a table, in order. key = the list's name in the table file. */
const TENSES = [
  {key: 'past', name: 'Past', people: PEOPLE},
  {key: 'present', name: 'Present', people: PRESENT_PEOPLE},
  {key: 'future', name: 'Future', people: PEOPLE},
  {key: 'imperative', name: 'Command', people: COMMAND_PEOPLE}
];

/* Every slot of a table as a flat list: {key, idx, tense, he (pronoun), en (who), form}.
   key + idx say where it sits (e.g. "future", 3 = הוא), so a table can highlight that row.
   Forms that modern Hebrew does not use are left out.
   tenseKey (optional): only that tense, e.g. 'future'. Leave it out, or 'all', for every tense. */
function allForms(table, tenseKey){
  const out = [];
  TENSES.forEach(t => t.people.forEach((person, i) => {
    if (tenseKey && tenseKey !== 'all' && t.key !== tenseKey) return;
    const form = (table[t.key] || [])[i];
    if (!(form && form[0])) return;
    out.push({key: t.key, idx: i, tense: t.name, he: person[0], en: person[1], form});
  }));
  return out;
}

/* ---------- the table ---------- */
/* highlight (optional): {key, idx} of the row to mark, e.g. the one practice is asking about. */
function conjugationTable(table, highlight){
  const box = el('div', 'conj');
  const formCell = form => {
    if (!form || !form[0]) return el('span', 'conjNone', 'not used');
    const b = el('button', 'conjForm heb', form[0]);
    b.title = 'Hear it';
    b.onclick = () => speak(form[0]);
    return b;
  };
  if (table.inf && table.inf[0]) {
    const row = el('div', 'conjRow conjInf');
    row.appendChild(el('span', 'conjWho', 'Infinitive'));
    row.appendChild(formCell(table.inf));
    box.appendChild(row);
  }
  TENSES.forEach(t => {
    box.appendChild(el('div', 'listSub', t.name));
    (table[t.key] || []).forEach((form, i) => {
      const row = el('div', 'conjRow' + (highlight && highlight.key === t.key && highlight.idx === i ? ' conjNow' : ''));
      const who = el('span', 'conjWho');
      who.appendChild(el('span', 'heb conjPro', t.people[i][0]));
      who.appendChild(el('span', 'conjEn', t.people[i][1]));
      row.appendChild(who);
      row.appendChild(formCell(form));
      box.appendChild(row);
    });
    /* the formal feminine plural future (אתן / הן תְּדַבֵּרְנָה) sits under the future */
    if (t.key === 'future' && table.future_formal && table.future_formal[0]) {
      const row = el('div', 'conjRow');
      const who = el('span', 'conjWho');
      who.appendChild(el('span', 'heb conjPro', 'אתן / הן'));
      who.appendChild(el('span', 'conjEn', 'formal, written Hebrew'));
      row.appendChild(who);
      row.appendChild(formCell(table.future_formal));
      box.appendChild(row);
    }
  });
  if (table.note) box.appendChild(el('div', 'conjNote', table.note));
  box.appendChild(el('div', 'conjHint', 'Tap a form to hear it.'));
  return box;
}

/* ---------- practice ----------
   questions(): returns a new random question {verbHe, verbEn, root, binyan, item}, or null.
   onQuestion(q) (optional) is told about each new question, so the page can highlight
   that row in the pattern table.
   The learner types the form; it is right if it matches the form with or without vowels,
   or the everyday spelling. */
/* "Root (שורש): ד-ב-ר" with the Hebrew in its own piece, so mixing English and Hebrew
   on one line cannot flip the punctuation around. */
function rootLine(root){
  const line = el('div', 'drillRoot', 'Root ');
  line.appendChild(el('bdi', 'heb', '(שורש)'));
  line.appendChild(document.createTextNode(': '));
  line.appendChild(el('bdi', 'heb', root));
  return line;
}
/* The verb's "family": the other verbs in data/verbs.json with the same root,
   usually in other binyanim (ללמוד to learn → ללמד to teach). Most common first. */
function rootFamily(inf){
  const root = ROOTS[inf];
  if (!root) return [];
  return VERB_DATA.filter(v => v.inf !== inf && ROOTS[v.inf] === root).sort((a, b) => a.tier - b.tier);
}
/* "Same root: לְלַמֵּד to teach (Pi'el)". Tap a verb to hear it. Null if there is no family. */
function familyLine(inf){
  const family = rootFamily(inf);
  if (!family.length) return null;
  const line = el('div', 'drillFamily', 'Same root: ');
  family.forEach((v, i) => {
    if (i) line.appendChild(document.createTextNode(' · '));
    const he = el('bdi', 'heb drillFamilyHe', voweled(v.inf));
    he.title = 'Hear it';
    he.onclick = () => speak(voweled(v.inf));
    line.appendChild(he);
    const b = binyanById(v.binyan);
    line.appendChild(document.createTextNode(' ' + v.en + (b ? ' (' + b.en + ')' : '')));
  });
  return line;
}
/* ---------- comparing your answer with the right one ----------
   Lines the two up letter by letter (vowels ignored) and marks the differences:
   in your answer, letters that should not be there; in the right answer, letters you missed.
   It finds the longest run of letters the two share in the same order ("longest common
   subsequence"); every letter outside it is a difference. */
function compareLetters(mine, right){
  const a = [...mine], b = [...right];
  /* len[i][j] = how many letters a (from i on) and b (from j on) share in order */
  const len = Array.from({length: a.length + 1}, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      len[i][j] = a[i] === b[j] ? len[i + 1][j + 1] + 1 : Math.max(len[i + 1][j], len[i][j + 1]);
  const mineMarks = [], rightMarks = [];
  let i = 0, j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { mineMarks.push([a[i++], true]); rightMarks.push([b[j++], true]); }
    else if (j < b.length && (i >= a.length || len[i][j + 1] >= len[i + 1][j])) rightMarks.push([b[j++], false]);
    else mineMarks.push([a[i++], false]);
  }
  return {mine: mineMarks, right: rightMarks, shared: len[0][0]};
}
/* "Your answer" and "Right answer" under each other, with the differing letters coloured. */
function compareBox(answer, form, isRight){
  const mine = lettersOnly(answer);
  /* compare with whichever spelling (with or without vowel letters) is closer to yours */
  const spellings = [lettersOnly(form[1]), lettersOnly(form[0])].filter(Boolean);
  let best = null;
  spellings.forEach(sp => { const c = compareLetters(mine, sp); if (!best || c.shared - sp.length > best.shared - best.length) { best = c; best.length = sp.length; } });
  const box = el('div', 'drillCompare');
  const line = (label, marks, cls) => {
    const row = el('div', 'drillCmpRow');
    row.appendChild(el('span', 'drillCmpLabel', label));
    const word = el('bdi', 'heb drillCmpWord');
    marks.forEach(([ch, same]) => word.appendChild(el('span', same || isRight ? '' : cls, ch)));
    row.appendChild(word);
    box.appendChild(row);
  };
  line('Your answer', best.mine, 'cmpExtra');
  line('Right answer', best.right, 'cmpMissing');
  if (!isRight) box.appendChild(el('div', 'drillCmpKey', 'Red: letters that should not be there · Green: letters you missed'));
  return box;
}
/* "+ Add to My vocab" for a verb you don't know yet. It goes into your word list and
   flashcards (vocab.js), like words added from sentence practice. */
function vocabButton(v){
  const he = voweled(v.inf);
  const btn = el('button', 'drillVocab', '+ Add to My vocab');
  const added = () => { btn.textContent = '✓ In My vocab'; btn.classList.add('added'); btn.onclick = null; };
  btn.onclick = async () => {
    btn.disabled = true;
    const b = binyanById(v.binyan);
    const ok = await saveVocab({kind: 'vocab', he, en: v.en, type: 'verb', note: 'From Binyanim' + (b ? ': ' + b.en : ''), createdAt: Date.now()});
    btn.disabled = false;
    if (ok === true || ok === 'Already in My vocab') added();
    else btn.textContent = ok;
  };
  if (inVocab(he)) added();
  return btn;
}
const lettersOnly = s => String(s || '').replace(/[֑-ׇ]/g, '').replace(/[^א-ת]/g, '');
function isRightForm(answer, form){
  const a = lettersOnly(answer);
  return !!a && (a === lettersOnly(form[0]) || a === lettersOnly(form[1]));
}

let drillCount = 0; /* gives each practice box its own element ids */
/* onSkip (optional): what Skip does. It returns the next question (e.g. a whole new verb).
   Without it, Skip just asks a new random question.
   onGraded (optional) is told true or false after each Check. */
function conjugationPractice(questions, onQuestion, onSkip, onGraded){
  const box = el('div', 'drill');
  const score = {right: 0, asked: 0};
  const id = 'drill' + (++drillCount);
  let q = null, answered = false;

  const top = el('div', 'fcTop');
  const task = el('div', 'drillTask');
  const verbLine = el('div', 'drillVerb');
  const input = el('input', 'v drillIn heb');
  input.id = id + 'In';
  input.dir = 'rtl'; input.lang = 'he'; input.autocomplete = 'off';
  input.placeholder = 'Type the Hebrew';
  const kbToggle = el('button', 'kbtoggle'); kbToggle.type = 'button'; kbToggle.id = id + 'KbT';
  const kb = el('div', 'hkb'); kb.id = id + 'Kb';
  const check = el('button', 'primary', 'Check');
  const skip = el('button', 'ghost drillSkip', onSkip ? 'Skip verb →' : 'Skip →'); /* not counted in the score */
  const buttons = el('div', 'row drillButtons');
  buttons.appendChild(skip); buttons.appendChild(check);
  const result = el('div', 'drillResult');
  const next = el('button', '', 'Next →');

  /* the line above the card: the tense, and the score so far */
  function showTop(){
    top.textContent = '';
    top.appendChild(el('span', '', q.item.tense));
    top.appendChild(el('span', '', score.asked ? score.right + ' / ' + score.asked + ' right' : ''));
  }
  /* given (optional): a ready-made question, e.g. the same verb in another tense.
     Without it, a new random question. */
  function ask(given){
    q = given || questions();
    answered = false;
    input.value = ''; input.disabled = false;
    result.textContent = '';
    check.hidden = false; skip.hidden = false; next.hidden = true;
    const none = !q;
    [input, kbToggle, check, skip].forEach(x => { x.hidden = none; });
    if (none) { kb.style.display = 'none'; task.textContent = 'Nothing to practice here yet.'; verbLine.textContent = ''; return; }
    showTop();
    verbLine.textContent = '';
    verbLine.appendChild(el('span', 'heb drillInf', q.verbHe));
    verbLine.appendChild(el('span', 'drillEn', q.verbEn));
    if (q.root) verbLine.appendChild(rootLine(q.root));
    const family = q.verb && familyLine(q.verb.inf);
    if (family) verbLine.appendChild(family);
    if (q.verb) verbLine.appendChild(vocabButton(q.verb));
    task.textContent = '';
    task.appendChild(el('span', 'heb drillPro', q.item.he));
    task.appendChild(el('span', 'drillWho', q.item.en + ' · ' + q.item.tense.toLowerCase()));
    input.focus({preventScroll: true});
    if (onQuestion) onQuestion(q);
  }
  function grade(){
    if (!q || answered) return;
    if (!input.value.trim()) { result.textContent = 'Type the form first.'; return; }
    answered = true;
    const right = isRightForm(input.value, q.item.form);
    score.asked++; if (right) score.right++;
    showTop();
    result.textContent = '';
    result.className = 'drillResult ' + (right ? 'ok' : 'bad');
    result.appendChild(el('div', 'drillMark', right ? '✓ Correct' : '✗ Not quite'));
    result.appendChild(compareBox(input.value, q.item.form, right));
    const ans = el('button', 'conjForm heb drillAnswer', q.item.form[0]);
    ans.onclick = () => speak(q.item.form[0]);
    result.appendChild(ans);
    if (q.item.form[1] && q.item.form[1] !== lettersOnly(q.item.form[0])) result.appendChild(el('div', 'drillPlain', 'Everyday spelling: ' + q.item.form[1]));
    if (q.item.note) result.appendChild(el('div', 'drillPlain', q.item.note));
    speak(q.item.form[0]);
    if (onGraded) onGraded(right);
    check.hidden = true; skip.hidden = true; next.hidden = false;
    next.focus({preventScroll: true});
  }
  check.onclick = grade;
  skip.onclick = () => ask(onSkip ? onSkip() : undefined);
  next.onclick = () => ask();
  input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); answered ? ask() : grade(); } });

  const card = el('div', 'card fcCard drillCard');
  [top, verbLine, task, input, kbToggle, kb, buttons, result, next].forEach(x => card.appendChild(x));
  box.appendChild(card);
  /* the on-screen Hebrew keyboard (keyboard.js) needs the elements on the page first */
  box.start = () => { setupKeyboard(kbToggle.id, kb.id, input.id, false); ask(); };
  box.ask = ask; /* lets the page ask a new question, e.g. after the tense changes */
  return box;
}

/* filter (optional) = {tense: 'all' | 'past' | 'present' | 'future' | 'imperative'}.
   The page can change filter.tense at any time; the next question follows it. */

/* Keeping one person through all the tenses. person = a number 0-9 (its place in PEOPLE).
   Past and future have all 10 people. Present and command only go by gender and number, so
   each person gets the closest row there: e.g. הם (they, m) → masculine plural / אתם.
   Command only exists for "you", so אני and הוא get אתה, היא gets את, and so on. */
const SAME_PERSON_ROW = [0, 0, 1, 0, 1, 2, 2, 3, 2, 3];
const randomPerson = () => Math.floor(Math.random() * PEOPLE.length);
/* One form from the list for that person (or any form if person is not given, or not used). */
function pickForm(forms, person){
  if (person == null) return rand(forms);
  const row = f => (f.key === 'past' || f.key === 'future') ? person : SAME_PERSON_ROW[person];
  const match = forms.filter(f => f.idx === row(f));
  return rand(match.length ? match : forms);
}

/* Questions about one binyan pattern (the root פ-ע-ל). filter.person (optional) keeps the person. */
const questionsFromTable = (table, verbHe, verbEn, filter) => () => {
  const forms = allForms(table, filter && filter.tense);
  return forms.length ? {verbHe, verbEn, item: pickForm(forms, filter && filter.person)} : null;
};
/* A question about one real verb, from its table in data/conjugations.json.
   If the table has nothing in that tense, it falls back to any tense.
   person (optional): keep this person (see SAME_PERSON_ROW). */
function verbQuestion(v, tense, person){
  const table = CONJ[v.inf];
  const forms = allForms(table, tense);
  const pickFrom = forms.length ? forms : allForms(table);
  return {verb: v, verbHe: voweled(v.inf), verbEn: v.en, root: ROOTS[v.inf] || '', binyan: v.binyan, item: Object.assign({}, pickForm(pickFrom, person))};
}
