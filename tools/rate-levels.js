/*
  Gives every word in data/words.json a CEFR level, A1 to C1 (the app's levels 1 to 5),
  and saves them to data/word-levels.json as {word id: level}.

  Run it from the project folder:
    node tools/rate-levels.js            every word that has no level yet
    node tools/rate-levels.js --redo     rate every word again

  It asks Claude through Claude Code on your Claude login (like local/server.js), so it uses
  some of your plan's usage and needs no API key. It saves after every batch, so you can stop
  it with Ctrl+C and run it again later: it carries on with the words still missing.
  The sheet's "How common" rank (the word's current level 1-3) is given to Claude as a hint.
  The levels then go into the sheet's "Level" column, which make-words.js reads.
*/
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const WORDS = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'words.json'), 'utf8'));
const OUT = path.join(ROOT, 'data', 'word-levels.json');
const BATCH = 100, AT_ONCE = 3, RETRIES = 2, TIME_LIMIT_MS = 5 * 60 * 1000;
const TIER = {1: 'top 100', 2: 'common', 3: 'useful later'};

const levels = !process.argv.includes('--redo') && fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};
const todo = WORDS.filter(w => !levels[w.id]);
const save = () => {
  const sorted = Object.fromEntries(WORDS.filter(w => levels[w.id]).map(w => [w.id, levels[w.id]]));
  fs.writeFileSync(OUT, JSON.stringify(sorted, null, 0).replace(/,"/g, ',\n"') + '\n');
};

function prompt(batch, extra){
  return `You are placing words for a Hebrew speaking course for adults who are moving to Israel. Each word goes in one of 5 levels that follow CEFR:
1 = A1 (first weeks: greetings, pronouns, numbers, the most basic everyday words)
2 = A2 (simple routine exchanges: shopping, ordering, directions, family, daily life)
3 = B1 (getting by in Israel and saying more: reasons, plans, opinions, common errands and appointments)
4 = B2 (real conversations and more depth: work, paperwork, abstract topics, less frequent words)
5 = C1 (near-fluent: formal or precise words, idioms, specialist vocabulary)

Judge each word by how early a learner living in Israel needs it and how advanced it is, not by topic. Use the sheet's own rank only as a hint: "top 100" words are mostly level 1-2, "common" mostly 2-3, "useful later" mostly 3-5.
Keep related words consistent: e.g. all forms of a pronoun set or of one preposition with endings together, singular forms no later than plural ones; a number word no later than bigger numbers.
Aim for a spread over all 5 levels across the whole course (roughly 20% / 25% / 25% / 18% / 12%), but never force a word into a level that does not fit it.
${extra ? '\n' + extra + '\n' : ''}
Words (id | type | Hebrew | English | sheet rank):
${batch.map(w => `${w.id} | ${w.type}${w.kind ? ' (' + w.kind + ')' : ''} | ${w.vowels || w.he} | ${w.en} | ${TIER[w.level] || ''}`).join('\n')}

Reply with ONLY a JSON array, one entry per word, in the same order: [{"id": "<id>", "level": <1-5>}]`;
}

const EMPTY = fs.mkdtempSync(path.join(os.tmpdir(), 'hebrew-levels-'));
function askClaude(text){
  return new Promise((resolve, reject) => {
    const env = Object.assign({}, process.env);
    delete env.ANTHROPIC_API_KEY; delete env.ANTHROPIC_AUTH_TOKEN;
    const child = spawn(process.platform === 'win32' ? 'claude.exe' : 'claude', [
      '-p', '--output-format', 'json', '--tools', '', '--strict-mcp-config', '--disable-slash-commands',
      '--no-session-persistence', '--system-prompt', 'You are an experienced teacher of Hebrew as a second language who knows the CEFR levels well. Reply with only what is asked.'
    ], {cwd: EMPTY, env});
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

/* Rates one batch; words with a missing or bad answer are asked for again. */
async function rate(batch){
  let left = batch, extra = '';
  for (let attempt = 0; attempt <= RETRIES && left.length; attempt++) {
    let reply = [];
    try { reply = await askClaude(prompt(left, extra)); }
    catch (e) { console.log('  request failed: ' + e.message); if (/limit|usage/i.test(e.message)) throw e; continue; }
    const got = new Map((Array.isArray(reply) ? reply : []).filter(r => r && r.id).map(r => [String(r.id), Number(r.level)]));
    const missed = [];
    left.forEach(w => { const l = got.get(w.id); if (Number.isInteger(l) && l >= 1 && l <= 5) levels[w.id] = l; else missed.push(w); });
    left = missed;
    extra = left.length ? 'Some words were missing or had no level 1-5 last time; give every one.' : '';
  }
  save();
  return batch.length - left.length;
}

(async () => {
  console.log(`${todo.length} words to rate, in batches of ${BATCH}.`);
  const batches = [];
  for (let i = 0; i < todo.length; i += BATCH) batches.push(todo.slice(i, i + BATCH));
  let done = 0, next = 0;
  const worker = async () => {
    while (next < batches.length) {
      const b = batches[next++];
      done += await rate(b);
      console.log(`  ${done} of ${todo.length} rated`);
    }
  };
  await Promise.all(Array.from({length: AT_ONCE}, worker));
  const count = [0, 0, 0, 0, 0];
  Object.values(levels).forEach(l => count[l - 1]++);
  console.log(`\nSaved ${Object.keys(levels).length} levels to data/word-levels.json. Level 1/2/3/4/5: ${count.join(' / ')}`);
  const missing = WORDS.filter(w => !levels[w.id]);
  if (missing.length) console.log(`${missing.length} words still have no level; run this again to finish them.`);
})().catch(e => { save(); console.error('Stopped: ' + e.message); process.exit(1); });
