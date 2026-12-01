/* ============================================================
   grading.js: "Check my sentence". Asks Claude to grade the answer,
   tidies the reply (reconcileFix), and shows the corrections (setFix),
   with a binyan lesson when the target verb was wrong.
   ============================================================ */

/* ---------- grading (only on click) ---------- */
function gradingPrompt(text){
  return `You are a patient Hebrew teacher. The learner was given this English sentence and had to say it in Hebrew:
English: "${current.english}"
Target verb: ${current.v.inf} (English "${current.v.en}"), subject ${personLabel(current.p)}, tense ${current.t}.
The learner is ${gender === 'female' ? 'a woman' : 'a man'}, so first-person forms must use ${gender === 'female' ? 'feminine' : 'masculine'} agreement.
Setting: ${topic().setting}. Context: ${current.context || 'a conversation'}.
Sentence type: ${current.kind}.
A reference translation is: "${current.hebrew}". Accept any correct Hebrew that carries the same meaning.

Learner's Hebrew (it came from speech recognition, so ignore missing niqqud, punctuation and small slips that are clearly from speech): "${text}"

The target verb ${current.v.inf} is in binyan ${binyanOf(current.v.inf)[0]}. Use this binyan name.
VERB LESSON: if the learner left out the target verb, or conjugated it wrongly (wrong binyan, wrong tense, wrong person, wrong gender or number, or a wrong form), fill "verb_lesson" to teach how the binyan works. If the learner's target verb form was fully correct (or they used another verb that is correct and natural), set "verb_lesson" to null.
In the verb lesson:
- "rule": two or three plain-English sentences on how ${binyanOf(current.v.inf)[0]} builds the ${current.t} tense for ${personLabel(current.p)} (its prefix, vowel pattern and ending) and how that differs from the other two tenses.
- "forms": the past, present and future of BOTH the model root פ-ע-ל in ${binyanOf(current.v.inf)[0]} and the target verb, for ${personLabel(current.p)} (for present tense use the form that matches that subject's gender and number), all with full niqqud.
- "note": if the target verb's root is irregular (a guttural letter, a weak letter like י ו נ ה, or a doubled letter) and so does not follow the model exactly, say in one sentence what changes. Otherwise use an empty string.
Double-check every form in the lesson. Never invent a form.

Go word by word through the learner's sentence. A word is wrong if it is ungrammatical, has the wrong verb form for the person and tense, has wrong gender or agreement, has a spelling that changes the word or how it is pronounced, or does not fit the meaning. Count every wrong word, and every word that is missing from the learner's sentence, as a mistake.
CONSISTENCY: "corrected" must be built from exactly the "correct" spellings you give in your_words (standard full spelling, for example צילמתי with a yod), same letters, same order. "corrected_vowels" must be that same sentence with niqqud added and no letter changed.
SPELLING TIPS: if a word is right in meaning, grammar and pronunciation and differs from the standard spelling ONLY by a missing or extra yod or vav (full vs. short spelling) or by missing niqqud, it is NOT a mistake. Set "ok": true for it, do not count it in mistake_count, and add an entry to "spelling_tips" with the learner's word, the standard spelling, and a one-sentence tip. Use an empty array if there are none.

${practiceWordsBlock()}
Respond with ONLY a JSON object, no preamble and no markdown fences, in exactly this shape:
{"mistake_count": <integer>, "word_count": <integer, number of words in the correct sentence>, "your_words": [{"word": "<each word the learner wrote, in order>", "ok": true or false, "correct": "<the correct word, or the same word if ok>"}], "missing_words": ["<any correct words the learner left out>"], "corrected": "<the correct Hebrew sentence>", "corrected_vowels": "<the same correct sentence written with full niqqud (vowel marks) on every word, exactly as it should be pronounced, for example מַיִם (mayim) and never מים>", "corrected_translation": "<English meaning>", "mistakes": [{"problem": "<what the learner did wrong>", "fix": "<the correct form>", "why": "<the grammar rule in one or two sentences>"}], "verb_lesson": null or {"root": "<root letters of the target verb, separated by hyphens>", "learner_form": "<the verb form the learner used, or an empty string if they left it out>", "correct_form": "<the correct form with niqqud>", "rule": "<see above>", "forms": [{"tense": "past", "model": "<פ-ע-ל form>", "verb": "<target verb form>"}, {"tense": "present", "model": "...", "verb": "..."}, {"tense": "future", "model": "...", "verb": "..."}], "note": "<irregular root note or empty string>"}, "spelling_tips": [{"word": "<the learner's spelling>", "correct": "<the standard spelling>", "tip": "<one short sentence>"}], "word_results": [{"id": "<practice word id>", "ok": true or false}], "encouragement": "<one short sentence>"}
Use an empty array for mistakes if there are none. Write all explanations in English.`;
}

/* The words this sentence practices (progress.js keeps their strength). */
function practiceWordsBlock(){
  const ws = (current.wordIds || []).map(wordById).filter(Boolean);
  if (!ws.length) return 'PRACTICE WORDS: none. Set "word_results" to an empty array.\n';
  return `PRACTICE WORDS: for each of these words, say whether the learner used it correctly: the right word, correctly formed for this sentence (any form is fine if it is right here). A word that is missing, wrong, or replaced by a different word is "ok": false. Spelling slips that the spelling-tip rule forgives are fine.
${ws.map(w => `- id "${w.id}": ${w.vowels || w.he} ("${w.en}")`).join('\n')}
`;
}

function setFix(obj){
  const body = $('fixbody');
  body.textContent = '';
  if (!obj) { body.className = 'placeholder'; body.textContent = 'Your corrections will appear here after you check your sentence.'; return; }
  body.className = '';
  fixView(obj, current ? {inf: current.v.inf, p: current.p, t: current.t, note: current.note} : null, body);
  if (current && current.english) body.appendChild(sayAgainBox());
}
/* "Say it again": right after the corrections, say the correct sentence yourself, from memory.
   The corrections hide until you check again. This try is practice: it never changes the
   sentence's score, its word strengths or whether it comes back in a review. */
function sayAgainBox(){
  const box = el('div', 'sayAgain');
  box.appendChild(el('div', 'saText', 'Now say the corrected sentence yourself. Saying it right, right away, is what makes it stick.'));
  const b = el('button', 'primary', 'Say it again');
  b.type = 'button';
  b.onclick = () => {
    current.retryMode = true;
    resetBox('');
    const body = $('fixbody');
    body.textContent = '';
    body.className = 'placeholder';
    body.textContent = 'Say the corrected sentence from memory, then tap Check my sentence.';
    setStatus('');
    $('practiceView').scrollIntoView({behavior: 'smooth', block: 'start'});
    setTimeout(() => $('ans').focus({preventScroll: true}), 300);
  };
  box.appendChild(b);
  return box;
}

/* Draws the corrections for one checked sentence into "body".
   it: the sentence's target verb, person, tense and note. Used on the practice
   screen and again in Session history. */
function fixView(obj, it, body){

  const mc = Math.max(0, Math.round(Number(obj.mistake_count) || 0));
  const wc = Math.max(1, Math.round(Number(obj.word_count) || 1));
  const ratio = (wc - mc) / wc;
  body.appendChild(el('div', 'sum ' + (ratio >= .85 ? 'good' : ratio >= .6 ? 'mid' : 'low'), `Score ${Math.max(1, 10 - mc)}/10 · ${mc} mistake${mc === 1 ? '' : 's'} out of ${wc} words`));

  const words = Array.isArray(obj.your_words) ? obj.your_words : [];
  body.appendChild(el('div', 'sec', 'Your sentence (wrong words in red)'));
  const old = el('div', 'line');
  words.forEach((w, i) => {
    const span = el('span', w.ok ? '' : 'wrong', w.word || '');
    old.appendChild(span);
    if (i < words.length - 1) old.appendChild(document.createTextNode(' '));
  });
  body.appendChild(old);

  body.appendChild(el('div', 'sec', 'Corrected sentence'));
  body.appendChild(el('div', 'line', obj.corrected_vowels || obj.corrected || ''));
  body.appendChild(el('div', 'trans', obj.corrected_translation || ''));
  const say = obj.corrected_vowels || obj.corrected || '';
  const hearRow = el('div', 'row hearRow');
  const hear = el('button', '', 'Hear correction');
  hear.onclick = () => speak(say);
  const slow = el('button', '', 'Hear slowly');
  slow.onclick = () => speak(say, SLOW_RATE);
  hearRow.appendChild(hear); hearRow.appendChild(slow);
  body.appendChild(hearRow);

  body.appendChild(el('div', 'sec', 'Word by word (arrow points to the correct word)'));
  const pairs = el('div', 'pairs');
  words.forEach(w => {
    const p = el('div', 'pair');
    if (w.ok) {
      p.appendChild(el('span', 'ok', '✓ ' + (w.word || '')));
    } else {
      p.appendChild(el('span', 'wrong', w.word || ''));
      p.appendChild(el('span', 'arrow', '→'));
      p.appendChild(el('span', 'fixed', w.correct || '(remove)'));
    }
    pairs.appendChild(p);
  });
  (Array.isArray(obj.missing_words) ? obj.missing_words : []).forEach(m => {
    const p = el('div', 'pair');
    p.appendChild(el('span', 'arrow', '+'));
    p.appendChild(el('span', 'fixed', m));
    pairs.appendChild(p);
  });
  body.appendChild(pairs);

  (Array.isArray(obj.spelling_tips) ? obj.spelling_tips : []).forEach(t => {
    if (!t || !t.word || !t.correct) return;
    const d = el('div', 'tip');
    const h = el('b', '', 'Spelling tip (not counted as a mistake)');
    d.appendChild(h);
    const line = el('div', 'heb', t.word + ' → ' + t.correct);
    d.appendChild(line);
    if (t.tip) d.appendChild(el('div', '', t.tip));
    body.appendChild(d);
  });

  const mistakes = Array.isArray(obj.mistakes) ? obj.mistakes : [];
  mistakes.forEach(m => {
    const d = el('div', 'mistake');
    d.appendChild(el('b', '', 'What you did wrong: ' + (m.problem || 'Mistake')));
    d.appendChild(el('div', '', 'Correct form: ' + (m.fix || '')));
    d.appendChild(el('div', '', m.why || ''));
    body.appendChild(d);
  });
  const vl = obj.verb_lesson;
  if (it && vl && typeof vl === 'object' && Array.isArray(vl.forms) && vl.forms.length) body.appendChild(verbLesson(vl, it));
  if (it && it.note) {
    body.appendChild(el('div', 'sec', 'Note'));
    body.appendChild(el('div', 'trans', it.note));
  }
  if (obj.encouragement) body.appendChild(el('div', 'enc', obj.encouragement));

}

/* Binyan lesson shown when the learner got the target verb wrong */
function verbLesson(vl, it){
  const [bEn, bHe] = binyanOf(it.inf);
  const d = el('div', 'vlesson');
  d.appendChild(el('div', 'vlh', `Verb lesson · Binyan ${bEn} (${bHe})`));
  d.appendChild(el('div', 'vlsub', `${it.inf} · root ${vl.root || '?'} · ${personLabel(it.p)}, ${it.t} tense`));
  if (vl.correct_form) d.appendChild(el('div', 'vlsub', (vl.learner_form ? `You said ${vl.learner_form} → ` : 'Missing verb → ') + `correct: ${vl.correct_form}`));
  if (vl.rule) d.appendChild(el('div', 'vlrule', vl.rule));
  const tb = el('table');
  const hr = el('tr');
  ['Tense', `Model פ-ע-ל (${bEn})`, it.inf].forEach(h => hr.appendChild(el('th', '', h)));
  tb.appendChild(hr);
  vl.forms.forEach(f => {
    const tr = el('tr', String(f.tense).toLowerCase() === it.t ? 'need' : '');
    tr.appendChild(el('td', '', f.tense || ''));
    tr.appendChild(el('td', 'h', f.model || ''));
    tr.appendChild(el('td', 'h', f.verb || ''));
    tb.appendChild(tr);
  });
  d.appendChild(tb);
  if (vl.note) d.appendChild(el('div', 'vlnote', vl.note));
  /* the loop: a verb mistake leads straight to practicing its binyan, then back */
  const bid = Object.keys(BINYANIM).find(k => BINYANIM[k][0] === bEn);
  if (bid && binyanById(bid)) {
    const go = el('button', 'ghost vlGo', `Practice ${bEn} →`);
    go.type = 'button';
    go.onclick = () => { binyanReturn = true; showMain('binyan'); showBinyanPage(bid); };
    d.appendChild(go);
  }
  return d;
}

/* Make the corrected sentence agree with the word-by-word list, and make sure the vowelled copy has the same letters. */
const stripN = s => String(s || '').replace(/[֑-ׇ]/g, '').replace(/[^א-ת\s]/g, '').replace(/\s+/g, ' ').trim();
async function reconcileFix(obj){
  const ws = Array.isArray(obj.your_words) ? obj.your_words : [];
  const miss = Array.isArray(obj.missing_words) ? obj.missing_words : [];
  if (ws.length && !miss.length) {
    const std = {};
    (Array.isArray(obj.spelling_tips) ? obj.spelling_tips : []).forEach(t => { if (t && t.word && t.correct) std[t.word] = t.correct; });
    const fromWords = ws.map(w => (w.ok ? (std[w.word] || w.word) : w.correct) || '').filter(Boolean).join(' ');
    if (stripN(fromWords) && stripN(fromWords) !== stripN(obj.corrected)) { obj.corrected = fromWords; obj.corrected_vowels = ''; }
  }
  if (obj.corrected_vowels && stripN(obj.corrected_vowels) !== stripN(obj.corrected)) obj.corrected_vowels = '';
  if (!obj.corrected_vowels && obj.corrected && claudeSample) {
    try {
      const r = await claudeSample('Add full niqqud (vowel marks) to every word of this Hebrew sentence, exactly as it should be pronounced. Do not add, remove or change any letter. Reply with only the vowelled sentence, nothing else.\n' + obj.corrected, {cache: false});
      const t = String(r.text || '').trim().replace(/^["\'`]+|["\'`]+$/g, '');
      if (stripN(t) === stripN(obj.corrected)) obj.corrected_vowels = t;
    } catch (_) {}
  }
  return obj;
}

async function check(){
  const text = (goal || $('ans').value).trim();
  if (!text) { setStatus('Say or type the Hebrew sentence first.'); return; }
  if (!current || !current.english) { setStatus('Wait for a sentence to appear first.'); return; }
  if (!claudeSample) { setStatus('Grading is not available in this view.'); return; }
  const btn = $('check');
  btn.disabled = true;
  btn.textContent = 'Checking…';
  setStatus('Checking…');
  const myReq = reqId;
  try {
    const r = await claudeSample(gradingPrompt(text));
    if (myReq !== reqId) return; /* learner moved on to a new sentence */
    const obj = parseJSON(r.text);
    await reconcileFix(obj);
    if (myReq !== reqId) return;
    setStatus('');
    setFix(obj);
    /* word strengths: only the first check of a sentence counts */
    const firstCheck = !current.wordsDone && !current.retryMode;
    if (!current.wordsDone) {
      current.wordsDone = true;
      current.wordOutcome = applyWordResults(current.wordIds, obj.word_results, current.hintIds);
      showWordOutcome(current.wordOutcome);
    }
    recordCheck(text, obj); /* saved to this session's history */
    $('fixbox').scrollIntoView({behavior: 'smooth', block: 'nearest'});
    $('next').disabled = false;
    const mc = Math.max(0, Math.round(Number(obj.mistake_count) || 0));
    const wc = Math.max(1, Math.round(Number(obj.word_count) || 1));
    if (!current.retryMode) { totalMistakes += mc; totalWords += wc; graded++; } /* "Say it again" tries are practice */
    const sc = session ? sessionScore(session) : null;
    $('avg').textContent = sc == null ? '' : `Session ${sc}/10`;
    const before = dailyCount();
    if (firstCheck) bumpDaily();
    $('tally').textContent = `${graded} checked · ${totalMistakes} mistakes in ${totalWords} words · today ${Math.min(dailyCount(), DAILY_GOAL)} of ${DAILY_GOAL}`;
    if (before < DAILY_GOAL && dailyCount() >= DAILY_GOAL) setStatus(`Daily goal reached: ${DAILY_GOAL} sentences today. Nice work!`);
  } catch (e) {
    setStatus(e && e.code === 'not_granted' ? 'Grading needs your permission. Allow it and try again.' : e && e.code === 'rate_limited' ? 'Claude is busy, or a usage limit may have been reached. Wait a bit and try again.' : 'Could not check that one. Try again.');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Check my sentence';
  }
}

/* Under the corrections: what happened to each practice word. */
const OUTCOME = {right: '✓ right', wrong: '✗ not yet', hint: 'used help'};
function wordOutcomeView(list){
  const box = el('div', 'wordOutcome');
  box.appendChild(el('div', 'sec', 'Words you practiced'));
  const row = el('div', 'woRow');
  list.forEach(r => {
    const w = wordById(r.id);
    if (!w) return;
    const chip = el('span', 'woChip wo-' + r.result);
    chip.appendChild(el('b', 'heb', w.vowels || w.he));
    chip.appendChild(el('span', '', `${OUTCOME[r.result]} · ${STRENGTHS[r.strength]}`));
    row.appendChild(chip);
  });
  box.appendChild(row);
  return box;
}
function showWordOutcome(list){
  if (!list || !list.length) return;
  const body = $('fixbody'), sa = body.querySelector('.sayAgain'); /* keep "Say it again" last */
  body.insertBefore(wordOutcomeView(list), sa);
}
