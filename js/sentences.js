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
const LEVEL_WORDS = [[6, 9], [10, 14], [16, 24]];
const WORD_SLACK = 2;
const MAX_TRIES = 3;
const CHECK_NAMES = ["Hebrew grammar", "Native phrasing", "Verb conjugation", "Gender and number agreement", "Prepositions", "Logical meaning", "Natural English", "Meaning match", "Difficulty level", "Vocabulary in context", "Target verb clear in English"];
const CONSTITUTION = APP_DATA.constitution; /* from data/constitution.txt */

/* ---------- items ---------- */
function itemPrompt(v, p, t, kind, prevProblems){
  return `${CONSTITUTION}

---

THIS REQUEST
Learner's gender: ${gender === 'female' ? 'female' : 'male'} (the learner is the speaker of every "I" sentence).
Target verb: ${v.inf} (English "${v.en}").
Setting: ${topic().setting}.
Preferred subject: ${p}. Preferred tense: ${t}.
Level: ${levelNames[level - 1]}, which means ${levelRule()}.
Sentence type: ${kind}.${prevProblems ? '\nA previous attempt was rejected for: ' + prevProblems + '. Write a different sentence that fixes this.' : ''}

Respond with ONLY a JSON object, no preamble and no markdown fences, with the fields in this order:
{"skip": false, "skip_reason": "", "context": "<who talks to whom>", "person": "<one of: I, you (masc.), you (fem.), he, she, we, they>", "tense": "<past, present, or future>", "hebrew": "<the Hebrew sentence, written first>", "english": "<what a native English speaker would naturally say>", "hebrew_shaped": "<English that follows the Hebrew word by word>", "words": [{"en": "<a word or short phrase exactly as it appears in the English line>", "he": "<its Hebrew equivalent as used in your Hebrew sentence, in dictionary form (singular noun, infinitive verb, masculine singular adjective), with full niqqud>", "type": "<noun, verb, adjective, phrase, or other>"}], "note": "<short note on formal vs everyday Hebrew, or empty>", "checks": [<11 booleans, one per quality-control check, in order>]}
"words": word help for the learner. Always include the English word for the target verb first, with "type": "verb" and "he" set to the target verb's infinitive. Then list 1 to 3 more words or short phrases from the English line that a learner may not know how to say in Hebrew: nouns first, then useful adjectives or phrases. Leave out pronouns, articles, and tiny words such as "is", "to", "at", "the". Each "en" must appear exactly, letter for letter, in the English line.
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
  if (kind === 'question' && (!heQ || !enQ)) out.push('should be a question ending with "?"');
  if (kind === 'statement' && (heQ || enQ)) out.push('should be a statement, not a question');
  const n = en.split(/\s+/).filter(w => /[A-Za-z0-9]/.test(w)).length;
  const [lo, hi] = LEVEL_WORDS[level - 1];
  if (n < lo - WORD_SLACK || n > hi + WORD_SLACK) out.push(`${n} English words (this level needs ${lo} to ${hi})`);
  const shaped = String((o && o.hebrew_shaped) || '').trim();
  if (!shaped) out.push('missing the Hebrew-style English line');
  else if (/[֐-׿]/.test(shaped)) out.push('Hebrew letters in the Hebrew-style line');
  const checks = Array.isArray(o.checks) ? o.checks : [];
  if (checks.length < CHECK_NAMES.length) out.push('quality checks missing');
  checks.slice(0, CHECK_NAMES.length).forEach((c, i) => { if (c !== true) out.push('failed check: ' + CHECK_NAMES[i].toLowerCase()); });
  return out;
}
/* keepVerb: switching level keeps the same verb and only makes a new sentence. */
function pickIngredients(keepVerb){
  let v, p, t, key, tries = 0;
  do {
    const pool = verbsNow();
    /* 65% the topic's own verbs, 35% core verbs that fit it */
    v = keepVerb || rand(pool.own && pool.own.length && pool.core && pool.core.length ? (Math.random() < 0.65 ? pool.own : pool.core) : pool);
    tries++;
    p = pickPerson(); t = pickTense();
    key = v.en + p + t;
  } while ((key === lastKey && tries < 20) || (v.en === "to be" && t === "present"));
  lastKey = key;
  return {v, p, t, kind: Math.random() < 0.4 ? 'question' : 'statement'};
}
function showIngredients(c){
  hideWord();
  $('verbHe').textContent = voweled(c.v.inf);
  $('verbHe').onclick = () => toggleWord({he: voweled(c.v.inf), en: c.v.en, type: 'verb'}, $('verbHe'), 'verbPop', true);
  $('verbEn').textContent = c.v.en;
  $('verbEn').appendChild(binyanTag(c.v.inf));
  $('who').textContent = `${personLabel(c.p)} · ${c.t} tense` + (c.kind === 'question' ? ' · question' : '');
}
/* ---------- ready-made sentence bank: instant, and uses no Claude allowance ----------
   Written and checked ahead of time against the constitution (male speaker).
   Topics or levels with no bank sentences still generate live, exactly as before. */
const BANK = APP_DATA.bank; /* {topic id: [sentences]}, one file per topic in data/bank/ */
Object.keys(BANK).forEach(k => { BANK[k] = BANK[k].filter(s => VERB_DATA.some(v => v.inf === s.verb)); });
const bankUsed = {};
let lastBank = null;
const bankList = () => gender === 'male' && BANK[topicId] ? BANK[topicId].filter(s => s.level === level) : [];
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
      const r = await claudeSample(itemPrompt(ing.v, ing.p, ing.t, ing.kind, prev), {cache: false});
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
  if (!claudeSample || !gender || pre || Date.now() < preWait || bankList().length) return; /* bank topics need no background loading */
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
  const bs = pickBank(keepVerb, strict); /* a ready-made sentence, if this topic and level have one */
  if (bs) $('count').textContent += ' · instant';
  const ready = !bs && !keepVerb && pre && pre.key === preKey() ? pre : null; /* the sentence we already started making */
  pre = null;
  let ing = bs ? bankIng(bs) : ready ? ready.ing : pickIngredients(keepVerb);
  curVerb = ing.v;
  showIngredients(ing);
  $('english').textContent = 'Creating a sentence…';
  hideWord(); $('wordHint').hidden = true;
  $('ctx').textContent = '';
  $('shapedBtn').hidden = true; $('shaped').hidden = true;
  resetBox('');
  setStatus('');
  setFix(null);
  { const pv = $('practiceView'), top = pv.getBoundingClientRect().top; if (top < 0) window.scrollTo({top: window.scrollY + top - 12, behavior: 'smooth'}); }
  $('next').disabled = false; /* always allowed: a newer request makes older ones ignore their results (reqId) */
  current = Object.assign({english: '', hebrew: '', note: '', context: ''}, ing);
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
    words: cleanWords(o.words, String(o.english || ''))
  };
  showIngredients(current);
  $('ctx').textContent = current.context;
  showEnglish(current.english, current.words);
  if (current.shaped) { $('shapedBtn').textContent = 'Hint: how Hebrew says it'; $('shapedBtn').hidden = false; }
  if (best.problems.length) setStatus('Heads up: this sentence did not pass every check (' + best.problems.join(', ') + '). Treat it with caution, or tap Next sentence after checking.');
  startPrefetch();
}
