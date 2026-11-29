/*
  Makes the full conjugation table of every verb in data/verbs.json and saves them to
  data/conjugations.json. It also makes the 7 binyan pattern tables (root פ-ע-ל) in
  data/binyan-models.json.

  Run it from the project folder:
    node tools/make-conjugations.js --limit 10      try the first 10 verbs that are missing
    node tools/make-conjugations.js                 every verb that is still missing
    node tools/make-conjugations.js --only לדבר,לשלם   just these verbs (remakes them)
    node tools/make-conjugations.js --models        the 7 binyan pattern tables
    node tools/make-conjugations.js --roots         the root (שורש) of every verb, into data/roots.json

  It asks Claude through Claude Code on your Claude login (like local/server.js), so it uses
  some of your plan's usage and needs no API key. It saves after every batch, so you can stop it
  with Ctrl+C and run it again later: it carries on with the verbs that are still missing.

  Every table is checked with grammar rules (checkTable below). Tables that fail are asked
  for again, telling Claude what was wrong. Any that still fail are listed in
  tools/conjugation-problems.json for a person to look at, and are not saved.
*/
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const VERBS_FILE = path.join(ROOT, 'data', 'verbs.json');
const OUT_FILE = path.join(ROOT, 'data', 'conjugations.json');
const MODELS_FILE = path.join(ROOT, 'data', 'binyan-models.json');
const PROBLEMS_FILE = path.join(__dirname, 'conjugation-problems.json');
const ROOTS_FILE = path.join(ROOT, 'data', 'roots.json');

const BATCH = 8;          /* verbs per Claude request */
const AT_ONCE = 3;        /* requests running at the same time */
const RETRIES = 2;        /* extra tries for a table that fails the checks */
const TIME_LIMIT_MS = 300000;

/* ---------- the table format (js/conjugations.js reads the same order) ----------
   Each form is [with vowels, everyday spelling], e.g. ["דִּבַּרְתִּי", "דיברתי"].
   A form that modern Hebrew does not use is ["", ""]. */
const PAST_FUTURE_PEOPLE = 'אני, אתה, את, הוא, היא, אנחנו, אתם, אתן, הם, הן';
const PRESENT_PEOPLE = 'masculine singular, feminine singular, masculine plural, feminine plural';
const IMPERATIVE_PEOPLE = 'אתה, את, אתם, אתן';

function prompt(items, extra){
  const list = items.map(i => `- ${i.hebrew} (${i.english}), binyan ${i.binyan}`).join('\n');
  return `Write the complete modern Israeli Hebrew conjugation table of each verb below. Be exact: this is for a learner's reference table, so double-check every form, especially weak, guttural and doubled roots.

${list}
${extra ? '\n' + extra + '\n' : ''}
For every form give two spellings: "v" with full niqqud, exactly as pronounced, and "p" in standard everyday spelling without niqqud (ktiv male, with the extra yod and vav, as Israelis type it, for example דיברתי, סידרתי, אוכל).
Use the colloquial standard: future אתן and הן use the -וּ form (תְּדַבְּרוּ, יְדַבְּרוּ), and the imperative אתן is the same -וּ form as אתם (דַּבְּרוּ), never the -נָה form. Give the formal feminine plural future (-נָה, used for both אתן and הן) separately in "future_formal".
If a form is not used in modern Hebrew, give ["", ""] and say so in "note". Otherwise "note" is "" or one short sentence about anything irregular.

Respond with ONLY a JSON array, no preamble and no markdown fences, one object per verb in the same order:
[{"verb": "<the verb exactly as given above, without niqqud>",
  "inf": ["<infinitive with niqqud>", "<infinitive, everyday spelling>"],
  "past": [10 pairs, in this order: ${PAST_FUTURE_PEOPLE}],
  "present": [4 pairs, in this order: ${PRESENT_PEOPLE}],
  "future": [10 pairs, in this order: ${PAST_FUTURE_PEOPLE}],
  "future_formal": ["<formal feminine plural future, with niqqud>", "<everyday spelling>"],
  "imperative": [4 pairs, in this order: ${IMPERATIVE_PEOPLE}],
  "note": ""}]
Every pair is ["<with niqqud>", "<everyday spelling>"].`;
}

/* ---------- checking a table with grammar rules ---------- */
const NIQQUD = /[֑-ׇ]/g;
const letters = s => String(s || '').replace(NIQQUD, '');
const noYodVav = s => letters(s).replace(/[יו]/g, '');
const ends = (form, end) => !form[0] || letters(form[0]).endsWith(end);
const starts = (form, start) => !form[0] || start.test(letters(form[0]));

function checkTable(t, verb, binyan, isModel){
  const out = [];
  const isPair = f => Array.isArray(f) && f.length === 2 && f.every(x => typeof x === 'string');
  const shape = {past: 10, present: 4, future: 10, imperative: 4};
  for (const [k, n] of Object.entries(shape)) {
    if (!Array.isArray(t[k]) || t[k].length !== n || !t[k].every(isPair)) out.push(`"${k}" must be ${n} pairs`);
  }
  if (!isPair(t.inf)) out.push('"inf" must be a pair');
  if (!isPair(t.future_formal)) out.push('"future_formal" must be a pair');
  if (out.length) return out;

  const all = [t.inf, t.future_formal].concat(t.past, t.present, t.future, t.imperative);
  all.forEach(([v, p]) => {
    if (!v && !p) return;
    if (!v || !p) out.push(`one spelling is missing next to "${v || p}"`);
    if (v && !/[ְ-ּ]/.test(v)) out.push(`"${v}" has no niqqud`);
    if (/[^֑-ׇא-ת\s־'׳-]/.test(v + p)) out.push(`"${v} / ${p}" has characters that are not Hebrew`);
    if (/[\u0591-\u05C7]/.test(p)) out.push(`everyday spelling "${p}" has niqqud`);
    if (v && p && noYodVav(v) !== noYodVav(p)) out.push(`"${v}" and "${p}" are not the same word`);
  });

  if (!isModel && t.inf[0] && noYodVav(t.inf[0]) !== noYodVav(verb)) out.push(`infinitive "${t.inf[0]}" is not ${verb}`);

  const [pI, pYouM, , pHe, , pWe, pYouPlM, pYouPlF] = t.past;
  if (!ends(pI, 'תי')) out.push('past אני should end in ־תי');
  if (!ends(pYouM, 'ת')) out.push('past אתה should end in ־ת');
  if (!ends(pWe, 'נו')) out.push('past אנחנו should end in ־נו');
  if (!ends(pYouPlM, 'תם')) out.push('past אתם should end in ־תם');
  if (!ends(pYouPlF, 'תן')) out.push('past אתן should end in ־תן');

  const [fI, fYouM, fYouF, fHe, fShe, fWe, fYouPlM, , fTheyM] = t.future;
  if (!starts(fI, /^א/)) out.push('future אני should start with א');
  if (!starts(fYouM, /^ת/) || !starts(fShe, /^ת/)) out.push('future אתה/היא should start with ת');
  if (!starts(fYouF, /^ת/) || !ends(fYouF, 'י')) out.push('future את should be ת…י');
  if (!starts(fHe, /^י/)) out.push('future הוא should start with י');
  if (!starts(fWe, /^נ/)) out.push('future אנחנו should start with נ');
  if (!starts(fYouPlM, /^ת/) || !ends(fYouPlM, 'ו')) out.push('future אתם should be ת…ו');
  if (!starts(fTheyM, /^י/) || !ends(fTheyM, 'ו')) out.push('future הם should be י…ו');
  if (!ends(t.future_formal, 'נה')) out.push('future_formal should end in ־נה');
  const [, , impYouPlM, impYouPlF] = t.imperative;
  if (impYouPlM[0] && impYouPlF[0] !== impYouPlM[0]) out.push('imperative אתן should be the everyday -וּ form, the same as אתם (not the -נָה form)');

  const presentStart = {piel: /^מ/, pual: /^מ/, hifil: /^מ/, hufal: /^מ/, hitpael: /^מ/, nifal: /^נ/}[binyan];
  if (presentStart && !t.present.every(f => starts(f, presentStart))) out.push(`present of ${binyan} should start with ${binyan === 'nifal' ? 'נ' : 'מ'}`);
  const pastStart = {hifil: /^ה/, hitpael: /^ה/, nifal: /^נ/, hufal: /^ה/}[binyan];
  if (pastStart && !starts(pHe, pastStart)) out.push(`past הוא of ${binyan} should start with ${binyan === 'nifal' ? 'נ' : 'ה'}`);
  return out;
}

/* ---------- asking Claude (same way as local/server.js) ---------- */
const EMPTY = fs.mkdtempSync(path.join(os.tmpdir(), 'hebrew-conj-'));
const modelArg = (() => { const i = process.argv.indexOf('--model'); return i > 0 ? ['--model', process.argv[i + 1]] : []; })();
function askClaude(text){
  return new Promise((resolve, reject) => {
    const env = Object.assign({}, process.env);
    delete env.ANTHROPIC_API_KEY; delete env.ANTHROPIC_AUTH_TOKEN;
    const child = spawn(process.platform === 'win32' ? 'claude.exe' : 'claude', [
      '-p', '--output-format', 'json', '--tools', '', '--strict-mcp-config', '--disable-slash-commands',
      '--no-session-persistence', '--system-prompt', 'You are a meticulous expert in modern Hebrew grammar. Reply with only what is asked.'
    ].concat(modelArg), {cwd: EMPTY, env});
    let out = '', err = '';
    const timer = setTimeout(() => { child.kill(); reject(new Error('timed out')); }, TIME_LIMIT_MS);
    child.stdout.on('data', d => { out += d; });
    child.stderr.on('data', d => { err += d; });
    child.on('error', e => { clearTimeout(timer); reject(e); });
    child.on('close', () => {
      clearTimeout(timer);
      try {
        const r = JSON.parse(out);
        if (r.is_error) throw new Error(r.result || 'Claude error');
        const t = r.result, a = t.indexOf('['), b = t.lastIndexOf(']');
        resolve(JSON.parse(t.slice(a, b + 1)));
      } catch (e) { reject(new Error((err || e.message).slice(0, 300))); }
    });
    child.stdin.end(text);
  });
}

/* Makes tables for some verbs. Returns {good: {verb: table}, bad: {verb: problems}}. */
async function makeTables(items, isModel){
  const good = {}, bad = {};
  let todo = items, extra = '';
  for (let attempt = 0; attempt <= RETRIES && todo.length; attempt++) {
    let replies = [];
    try { replies = await askClaude(prompt(todo, extra)); }
    catch (e) { todo.forEach(i => { bad[i.hebrew] = ['request failed: ' + e.message]; }); if (/limit|usage/i.test(e.message)) throw e; continue; }
    const retry = [], notes = [];
    todo.forEach((item, n) => {
      const t = (Array.isArray(replies) ? replies : []).find(r => r && r.verb && noYodVav(r.verb) === noYodVav(item.hebrew)) || replies[n];
      const problems = t ? checkTable(t, item.hebrew, item.binyan, isModel) : ['missing from the reply'];
      if (!problems.length) { delete t.verb; good[item.hebrew] = t; delete bad[item.hebrew]; }
      else { bad[item.hebrew] = problems; retry.push(item); notes.push(`${item.hebrew}: ${problems.join('; ')}`); }
    });
    todo = retry;
    extra = 'A previous attempt had these problems. Fix them, and check every other form again too:\n' + notes.join('\n');
  }
  return {good, bad};
}

/* ---------- roots (שורש) ----------
   A root is 3 or 4 letters joined by hyphens, like "ד-ב-ר". The check: every root letter must
   appear in the verb, except the weak letters א ה ו י נ, which often disappear (לָלֶכֶת from ה-ל-כ). */
const FINALS = {'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ'};
const baseLetters = s => letters(s).replace(/[ךםןףץ]/g, c => FINALS[c]);
function checkRoot(root, verb){
  if (!/^[א-ת](-[א-ת]){2,3}$/.test(root || '')) return 'root should look like ד-ב-ר';
  if (/[ךםןףץ]/.test(root)) return 'root should use regular letters, not final forms';
  const inVerb = baseLetters(verb);
  const missing = root.split('-').filter(c => !inVerb.includes(c) && !'אהוינ'.includes(c));
  return missing.length ? `root letters ${missing.join(', ')} are not in ${verb}` : '';
}
async function makeRoots(){
  const verbs = readJSON(VERBS_FILE, []);
  const roots = readJSON(ROOTS_FILE, {});
  const problems = {};
  const todo = verbs.filter(v => !roots[v.hebrew]);
  console.log(`${Object.keys(roots).length} roots already done. Finding ${todo.length} now…`);
  for (let i = 0; i < todo.length; i += 50) {
    const batch = todo.slice(i, i + 50);
    const text = `Give the root (שורש) of each modern Hebrew verb below, as its root letters joined by hyphens, with regular (not final) letters, for example ד-ב-ר, ה-ל-כ, נ-ת-נ, ק-ו-מ, ב-ו-א. Use the standard dictionary root, including weak letters that disappear in the infinitive.

${batch.map(v => `- ${v.hebrew} (${v.english}), binyan ${v.binyan}`).join('\n')}

Respond with ONLY a JSON array, no preamble and no markdown fences: [{"verb": "<the verb exactly as given>", "root": "<root>"}]`;
    let reply = [];
    try { reply = await askClaude(text); } catch (e) { console.log('Stopping: ' + e.message); break; }
    batch.forEach(v => {
      const r = (Array.isArray(reply) ? reply : []).find(x => x && x.verb === v.hebrew);
      const problem = r ? checkRoot(r.root, v.hebrew) : 'missing from the reply';
      if (problem) problems[v.hebrew] = (r && r.root ? r.root + ': ' : '') + problem;
      else roots[v.hebrew] = r.root;
    });
    writeJSON(ROOTS_FILE, roots);
    console.log(`  ${Object.keys(roots).length} of ${verbs.length} roots saved`);
  }
  if (Object.keys(problems).length) console.log('To check by hand:\n' + Object.entries(problems).map(([v, p]) => `  ${v}: ${p}`).join('\n'));
}

/* ---------- main ---------- */
const readJSON = (f, empty) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (_) { return empty; } };
const writeJSON = (f, obj) => fs.writeFileSync(f, JSON.stringify(obj, null, 0).replace(/\],"/g, '],\n"').replace(/^\{/, '{\n') + '\n');

async function main(){
  const args = process.argv.slice(2);
  const arg = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
  const problems = readJSON(PROBLEMS_FILE, {});

  if (args.includes('--roots')) { await makeRoots(); return; }

  if (args.includes('--models')) {
    const ids = ['paal', 'nifal', 'piel', 'pual', 'hifil', 'hufal', 'hitpael'];
    const models = readJSON(MODELS_FILE, {});
    const items = ids.map(id => ({hebrew: id, english: `the model root פ-ע-ל in binyan ${id}` + (id === 'pual' || id === 'hufal' ? ' (no infinitive and no imperative: give ["", ""] for those)' : ''), binyan: id}));
    const {good, bad} = await makeTables(items, true);
    Object.assign(models, good);
    writeJSON(MODELS_FILE, models);
    Object.assign(problems, bad); writeJSON(PROBLEMS_FILE, problems);
    console.log(`Binyan pattern tables: ${Object.keys(good).length} saved, ${Object.keys(bad).length} with problems.`);
    return;
  }

  const verbs = readJSON(VERBS_FILE, []);
  const saved = readJSON(OUT_FILE, {});
  const only = arg('--only') ? arg('--only').split(',').map(s => s.trim()) : null;
  let todo = verbs.filter(v => only ? only.includes(v.hebrew) : !saved[v.hebrew]);
  if (arg('--limit')) todo = todo.slice(0, Number(arg('--limit')));
  console.log(`${Object.keys(saved).length} verbs already done. Making ${todo.length} now…`);

  const batches = [];
  for (let i = 0; i < todo.length; i += BATCH) batches.push(todo.slice(i, i + BATCH));
  let done = 0, failed = 0, stop = false;
  async function worker(){
    while (batches.length && !stop) {
      const batch = batches.shift();
      try {
        const {good, bad} = await makeTables(batch, false);
        Object.assign(saved, good);
        batch.forEach(v => { if (good[v.hebrew]) delete problems[v.hebrew]; });
        Object.assign(problems, bad);
        done += Object.keys(good).length; failed += Object.keys(bad).length;
        writeJSON(OUT_FILE, saved); writeJSON(PROBLEMS_FILE, problems);
        console.log(`  ${done} saved, ${failed} with problems, ${batches.length} batches left`);
      } catch (e) {
        console.log('Stopping: ' + e.message); stop = true;
      }
    }
  }
  await Promise.all(Array.from({length: AT_ONCE}, worker));
  console.log(`Done. ${Object.keys(saved).length} of ${verbs.length} verbs have tables.` + (failed ? ` See tools/conjugation-problems.json for ${failed} to check.` : ''));
}
main().catch(e => { console.error(e.message); process.exit(1); });
