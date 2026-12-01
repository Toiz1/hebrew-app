/* ============================================================
   sentences.js: getting the next practice sentence.

   Where a sentence comes from:
     1. the ready-made bank (data/bank/), instant and free, if the topic has one;
     2. otherwise Claude writes one. The app checks it in code (codeProblems)
        and asks again, up to MAX_TRIES times, if it breaks a rule.
   While you work on one sentence, the next one is already being made
   in the background ("prefetch").
   ============================================================ */

/* ---------- quality rules ---------- */
const WORD_SLACK = 2;
const MAX_TRIES = 3;
const CHECK_NAMES = ["Hebrew grammar", "Native phrasing", "Verb conjugation", "Gender and number agreement", "Prepositions", "Logical meaning", "Natural English", "Meaning match", "Difficulty level", "Vocabulary in context", "Target verb clear in English"];
const CONSTITUTION = APP_DATA.constitution; /* from data/constitution.txt */

/* ---------- items ---------- */
/* ing: the sentence's ingredients; ing.wordIds are the practice word ids (target verb first), ing.extra the other practice words. */
function itemPrompt(v, p, t, kind, prevProblems, ing){
  const extra = (ing && ing.extra) || [];
  const ids = ((ing && ing.wordIds) || []).map(id => wordById(id)).filter(Boolean);
  const known = WORDS.length ? knownWords(topicId, level, 30).filter(w => !ids.includes(w)) : [];
  return `${CONSTITUTION}

---

THIS REQUEST
Learner's gender: ${gender === 'female' ? 'female' : 'male'} (the learner is the speaker of every "I" sentence).
Target verb: ${v.inf} (English "${v.en}").${extra.length && wordFocus() ? `
At this level the practice words below matter as much as the verb: build the sentence so each one has a clear, natural job in it.` : ''}${extra.length ? `
Also use ${extra.length === 1 ? 'this word' : 'these words'} naturally, in whatever form fits (any gender, number, tense or prefix): ${extra.map(w => `${w.vowels || w.he} ("${w.en}")`).join(', ')}.` : ''}${known.length ? `
Where it sounds natural, build the rest of the sentence from words the learner already knows: ${known.map(w => w.he).join(', ')}. Every other word should be very common.` : ''}
Setting: ${topic().setting}.
Preferred subject: ${p}. Preferred tense: ${t}.
Level: ${level} of 5, ${levelNames[level - 1]} (CEFR ${LEVELS[level - 1].cefr}), which means ${levelRule()}.
Tenses allowed at this level: ${levelTenses().join(', ')}. Never switch to any other tense.
Sentence type: ${kind}.${prevProblems ? '\nA previous attempt was rejected for: ' + prevProblems + '. Write a different sentence that fixes this.' : ''}

Respond with ONLY a JSON object, no preamble and no markdown fences, with the fields in this order:
{"skip": false, "skip_reason": "", "context": "<who talks to whom>", "person": "<one of: I, you (masc.), you (fem.), he, she, we, they>", "tense": "<past, present, or future>", "hebrew": "<the Hebrew sentence, written first>", "english": "<what a native English speaker would naturally say>", "hebrew_shaped": "<English that follows the Hebrew word by word>", "words": [{"en": "<a word or short phrase exactly as it appears in the English line>", "he": "<its Hebrew equivalent as used in your Hebrew sentence, in dictionary form (singular noun, infinitive verb, masculine singular adjective), with full niqqud>", "type": "<noun, verb, adjective, phrase, or other>"}], "word_ids": [<the ids of the practice words below that your Hebrew sentence really uses>], "note": "<short note on formal vs everyday Hebrew, or empty>", "checks": [<11 booleans, one per quality-control check, in order>]}
"words": word help for the learner. Always include the English word for the target verb first, with "type": "verb" and "he" set to the target verb's infinitive. Then list 1 to 3 more words or short phrases from the English line that a learner may not know how to say in Hebrew: nouns first, then useful adjectives or phrases. Leave out pronouns, articles, and tiny words such as "is", "to", "at", "the". Each "en" must appear exactly, letter for letter, in the English line.
Practice words and their ids: ${ids.length ? ids.map(w => `${w.he} = "${w.id}"`).join(', ') : 'none'}.
If you skip, return the same JSON with "skip": true and a short "skip_reason"; the other fields may be empty.`;
}
/* Rules the app checks itself, without asking Claude. Returns a list of problems (empty = passed). */
function codeProblems(o, kind){
  const out = [];
  const he = String((o && o.hebrew) || '').trim(), en = String((o && o.english) || '').trim();
  if (!he || !en) return ['missing sentence'];
  if (!/[א-ת]/.test(he)) out.push('no Hebrew letters in the Hebrew');
  if (/[A-Za-z]/.test(he)) out.push('English letters in the Hebrew');
  if (/[֐-׿]/.test(en)) out.push('Hebrew letters in the English');
  const heQ = /\?["'”׳]*\s*$/.test(he), enQ = /\?["'”]*\s*$/.test(en);
  if (o.tense && !levelTenses().includes(o.tense)) out.push(`${o.tense} tense (this level uses only ${levelTenses().join(' and ')})`);
  if (kind === 'question' && (!heQ || !enQ)) out.push('should be a question ending with "?"');
  if (kind === 'statement' && (heQ || enQ)) out.push('should be a statement, not a question');
  const n = en.split(/\s+/).filter(w => /[A-Za-z0-9]/.test(w)).length;
  const [lo, hi] = LEVELS[level - 1].words;
  if (n < lo - WORD_SLACK || n > hi + WORD_SLACK) out.push(`${n} English words (this level needs ${lo} to ${hi})`);
  const shaped = String((o && o.hebrew_shaped) || '').trim();
  if (!shaped) out.push('missing the Hebrew-style English line');
  else if (/[֐-׿]/.test(shaped)) out.push('Hebrew letters in the Hebrew-style line');
  const checks = Array.isArray(o.checks) ? o.checks : [];
  if (checks.length < CHECK_NAMES.length) out.push('quality checks missing');
  checks.slice(0, CHECK_NAMES.length).forEach((c, i) => { if (c !== true) out.push('failed check: ' + CHECK_NAMES[i].toLowerCase()); });
  return out;
}
/* The next sentence's ingredients: verb, subject, tense, kind, and the practice words.
   The words come from progress.js (pickTargets): mostly words due for review, some new, some known.
   keepVerb: keep that verb (the "new sentence, same verb" button). */
let lastWords = [];
function pickIngredients(keepVerb){
  /* "to be" has no present-tense form in Hebrew, so it sits out levels that use only the present */
  const beOk = levelTenses().some(t => t !== 'present');
  const usable = a => beOk ? a : a.filter(v => v.en !== 'to be');
  if (keepVerb && !usable([keepVerb]).length) keepVerb = null;
  const tg = WORDS.length ? pickTargets(topicId, level, lastWords) : {verb: null, others: []};
  let v = keepVerb;
  if (!v && tg.verb) v = VERB_DATA.find(x => x.inf === tg.verb.he) || {inf: tg.verb.he, en: tg.verb.en, binyan: '', tier: 3, tags: tg.verb.topics, fits: '*'};
  if (!v) { /* no word list: the topic's verbs, 65% its own and 35% core verbs that fit it */
    const pool = verbsNow(), own = usable(pool.own || []), core = usable(pool.core || []);
    v = rand(own.length && core.length ? (Math.random() < 0.65 ? own : core) : usable(pool));
  }
  const vw = findWord(v.inf);
  const extra = (tg.others || []).filter(w => !vw || w.id !== vw.id);
  let p, t, key, tries = 0;
  do {
    tries++;
    p = pickPerson(); t = pickTense();
    key = v.en + p + t;
  } while ((key === lastKey && tries < 20) || (v.en === "to be" && t === "present" && tries < 60));
  lastKey = key;
  lastWords = [vw && vw.id].concat(extra.map(w => w.id)).filter(Boolean);
  return {v, p, t, kind: Math.random() < 0.4 ? 'question' : 'statement', wordIds: lastWords.slice(), extra};
}
function showIngredients(c){
  hideWord();
  const ids = (c.wordIds || []).filter(id => wordById(id));
  const words = wordFocus() && ids.length > 0;
  /* Grammar levels (1-3): the big target verb with its binyan. */
  $('verbHe').hidden = words; $('verbEn').hidden = words;
  $('verbHe').textContent = voweled(c.v.inf);
  $('verbHe').onclick = () => toggleWord({he: voweled(c.v.inf), en: c.v.en, type: 'verb'}, $('verbHe'), 'verbPop', true);
  $('verbEn').textContent = c.v.en;
  $('verbEn').appendChild(binyanTag(c.v.inf));
  /* Word levels (4-5): the sentence's practice words. */
  showWordChips(words ? ids : []);
  $('who').textContent = `${personLabel(c.p)} · ${c.t} tense` + (c.kind === 'question' ? ' · question' : '');
}
/* "Words in this sentence": a new word shows its Hebrew (you're learning it);
   a word you've met shows only its English: recall it, or tap to peek (counts as a hint). */
function showWordChips(ids){
  const box = $('wordChips');
  box.textContent = '';
  box.hidden = !ids.length;
  if (!ids.length) return;
  box.appendChild(el('div', 'wcLabel', 'Words in this sentence'));
  const row = el('div', 'wcRow');
  ids.forEach(id => {
    const w = wordById(id);
    const chip = el('button', 'wcChip');
    chip.type = 'button';
    const isNew = !isSeen(id);
    if (isNew) chip.appendChild(el('span', 'wcNew', 'New'));
    chip.appendChild(el('span', 'wcEn', w.en));
    const he = el('span', 'wcHe heb', w.vowels || w.he);
    he.hidden = !isNew;
    chip.appendChild(he);
    const peek = el('span', 'wcPeek', 'tap to peek');
    peek.hidden = isNew;
    chip.appendChild(peek);
    chip.onclick = () => {
      if (he.hidden) { he.hidden = false; peek.hidden = true; noteHint(`peeked at "${w.en}"`, w.he); }
      speak(w.vowels || w.he);
    };
    row.appendChild(chip);
  });
  box.appendChild(row);
}
/* ---------- ready-made sentence bank: instant, and uses no Claude allowance ----------
   Written and checked ahead of time against the constitution (male speaker).
   Topics or levels with no bank sentences still generate live, exactly as before. */
const BANK = APP_DATA.bank; /* {topic id: [sentences]}, one file per topic in data/bank/ */
Object.keys(BANK).forEach(k => { BANK[k] = BANK[k].filter(s => VERB_DATA.some(v => v.inf === s.verb)); });
const bankUsed = {};
let lastBank = null;
/* A level needs at least BANK_MIN ready-made sentences, or they would repeat too often; with fewer, Claude writes them live. */
const BANK_MIN = 10;
/* Ready-made sentences are switched off for now: every sentence is written by Claude.
   Set this back to true once the new 5-level sentence bank is ready. */
const USE_BANK = false;
const bankList = () => {
  if (!USE_BANK) return [];
  const list = gender === 'male' && BANK[topicId] ? BANK[topicId].filter(s => s.level === level && levelTenses().includes(s.tense)) : [];
  return list.length >= BANK_MIN ? list : [];
};
/* keepVerb: prefer that verb. strict: only that verb (the "new sentence, same verb" button); none left means live. */
function pickBank(keepVerb, strict){
  const list = bankList();
  if (!list.length) return null;
  const key = topicId + '|' + level;
  const used = bankUsed[key] || (bankUsed[key] = new Set());
  const fresh = list.filter(s => !used.has(s) && s !== lastBank);
  let pool = keepVerb ? fresh.filter(s => s.verb === keepVerb.inf) : [];
  if (!pool.length) {
    if (strict) return null;
    pool = fresh;
  }
  if (!pool.length) { used.clear(); pool = list.filter(s => s !== lastBank); } /* every sentence seen: start a new round */
  if (!pool.length) pool = list;
  const s = rand(pool);
  used.add(s); lastBank = s;
  return s;
}
const bankIng = s => ({v: VERB_DATA.find(v => v.inf === s.verb), p: s.person, t: s.tense, kind: s.kind});
const bankReply = s => ({person: s.person, tense: s.tense, context: s.context, english: s.english, hebrew: s.hebrew, hebrew_shaped: s.hebrew_shaped, note: s.note || '', words: s.words});

/* ---------- background loading: the next sentence is made while you work on this one ---------- */
let pre = null; /* {key, ing, promise}: the next sentence for this topic, level and gender */
const preKey = () => [topicId, level, gender].join('|');
/* Up to MAX_TRIES attempts. A skip gets new ingredients; a failed check retries with the reason. */
async function makeItem(keepVerb, startIng, stale, onSkip){
  let ing = startIng, best = null, prev = '', lastErr = null, skipped = 0;
  for (let i = 0; i < MAX_TRIES; i++) {
    let o;
    try {
      const r = await claudeSample(itemPrompt(ing.v, ing.p, ing.t, ing.kind, prev, ing), {cache: false});
      if (stale()) return null;
      o = parseJSON(r.text);
    } catch (err) {
      if (stale()) return null;
      lastErr = err;
      if (err && (err.code === 'rate_limited' || err.code === 'not_granted')) break;
      continue;
    }
    if (o && o.skip) { skipped++; ing = pickIngredients(keepVerb && skipped < 2 ? keepVerb : null); if (onSkip) onSkip(ing); prev = ''; continue; }
    const problems = codeProblems(o, ing.kind);
    if (!best || problems.length < best.problems.length) best = {o, ing, problems};
    if (!problems.length) break;
    prev = problems.join('; ');
  }
  return {best, skipped, lastErr};
}
let preWait = 0, busyMain = 0;
function startPrefetch(){
  if (reviewQueue || !claudeSample || !gender || pre || Date.now() < preWait || bankList().length) return; /* bank topics need no background loading */
  const key = preKey(), ing = pickIngredients(null);
  const entry = {key, ing, promise: null};
  const timeout = new Promise(res => setTimeout(() => res(null), 45000)); /* never wait on a stuck call */
  entry.promise = Promise.race([makeItem(null, ing, () => preKey() !== key, null), timeout]).catch(() => null).then(res => {
    if (!res || !res.best) { /* failed: forget it, wait a moment, and the keeper below will try again */
      if (pre === entry) pre = null;
      preWait = Date.now() + (res && res.lastErr && res.lastErr.code === 'rate_limited' ? 30000 : 3000);
    }
    return res;
  });
  pre = entry;
}
let curVerb = null;
async function nextItem(keepVerb, strict){
  busyMain++;
  try { return await nextItemInner(keepVerb, strict); } finally { busyMain--; }
}
async function nextItemInner(keepVerb, strict){
  if (!gender) { setStatus('First choose Man or Woman under "You speak as", so the Hebrew matches you.'); return; }
  count++;
  const myReq = ++reqId;
  hasItem = true; syncPractice();
  $('count').textContent = `${topic().name} · Level ${level}`;
  /* In a review session the sentences are the saved ones; when they run out, the session ends. */
  const rv = reviewQueue ? nextReviewItem() : null;
  if (reviewQueue && !rv) { endSession(); return; }
  if (rv) $('count').textContent = 'Review';
  const bs = rv ? null : pickBank(keepVerb, strict); /* a ready-made sentence, if this topic and level have one */
  if (bs) $('count').textContent += ' · instant';
  const ready = !rv && !bs && !keepVerb && pre && pre.key === preKey() ? pre : null; /* the sentence we already started making */
  pre = null;
  let ing = rv ? rv.ing : bs ? bankIng(bs) : ready ? ready.ing : pickIngredients(keepVerb);
  curVerb = ing.v;
  showIngredients(ing);
  $('english').textContent = 'Creating a sentence…';
  hideRating();
  hideWord(); $('wordHint').hidden = true;
  $('ctx').textContent = '';
  $('shapedBtn').hidden = true; $('shaped').hidden = true;
  resetBox('');
  setStatus('');
  setFix(null);
  { const pv = $('practiceView'), top = pv.getBoundingClientRect().top; if (top < 0) window.scrollTo({top: window.scrollY + top - 12, behavior: 'smooth'}); }
  $('next').disabled = false; /* always allowed: a newer request makes older ones ignore their results (reqId) */
  current = Object.assign({english: '', hebrew: '', note: '', context: ''}, ing);
  if (rv) { applyItem({o: rv.o, ing, problems: []}); return; }
  if (bs) { applyItem({o: bankReply(bs), ing, problems: []}); return; }
  if (!claudeSample) { $('english').textContent = 'Practice sentences need permission to use Claude. Allow it and try again.'; $('next').disabled = false; return; }

  let res = null;
  if (ready) { try { res = await ready.promise; } catch (_) { res = null; } if (myReq !== reqId) return; if (res && !res.best) res = null; }
  if (!res) {
    res = await makeItem(keepVerb, ing, () => myReq !== reqId, g => { ing = g; curVerb = g.v; showIngredients(g); });
    if (!res || myReq !== reqId) return;
  }
  const {best, skipped, lastErr} = res;

  if (!best) {
    const code = lastErr && lastErr.code;
    $('english').textContent = code === 'rate_limited' ? 'Claude is busy, or a usage limit may have been reached. Wait a bit, then tap Next sentence.'
      : code === 'not_granted' ? 'Sentences need your permission to use Claude. Allow it, then tap Next sentence.'
      : skipped ? 'No sentence passed every quality check this time. Tap Next sentence to try again.'
      : 'The sentence did not come through' + (code ? ' (' + code + ')' : '') + '. Tap Next sentence to try again.';
    $('next').disabled = false;
    return;
  }
  applyItem(best);
}
/* The practice words this sentence really uses: the target verb, plus any other
   practice word Claude says it used (word_ids). */
function sentenceWordIds(g, o){
  const vw = g.v && findWord(g.v.inf);
  const planned = g.wordIds || (vw ? [vw.id] : []);
  const used = Array.isArray(o.word_ids) ? o.word_ids.map(String) : null;
  return planned.filter((id, i) => i === 0 && vw && id === vw.id || !used || used.includes(id));
}
/* Show a finished sentence, whether it came from the bank or from Claude. */
function applyItem(best){
  const o = best.o, g = best.ing;
  current = {
    v: g.v, kind: g.kind,
    p: persons.includes(o.person) ? o.person : g.p,
    t: tenses.includes(o.tense) ? o.tense : g.t,
    context: String(o.context || ''),
    english: String(o.english || '').trim(),
    hebrew: String(o.hebrew || '').trim(),
    note: String(o.note || '').trim(),
    shaped: String(o.hebrew_shaped || '').trim(),
    words: cleanWords(o.words, String(o.english || '')),
    wordIds: sentenceWordIds(g, o)
  };
  showIngredients(current);
  $('ctx').textContent = current.context;
  showEnglish(current.english, current.words);
  if (current.shaped) { $('shapedBtn').textContent = 'Hint: how Hebrew says it'; $('shapedBtn').hidden = false; }
  showRating(); /* 👍 / 👎 in the corner, on a computer running locally */
  if (best.problems.length) setStatus('Heads up: this sentence did not pass every check (' + best.problems.join(', ') + '). Treat it with caution, or tap Next sentence after checking.');
  startPrefetch();
}
