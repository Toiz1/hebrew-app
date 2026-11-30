/* ============================================================
   make-words.js: builds data/words.json, the app's master word list.

   Every word gets a permanent ID: v001 verbs, n001 nouns, a001 adjectives,
   d001 adverbs, p001 phrases, s001 small words (pronouns, prepositions,
   numbers...), o001 anything else. Progress is saved by ID, so fixing a
   word's spelling later never loses anyone's progress. IDs already in
   data/words.json are always kept: running this again only adds IDs for
   words that are new, and a word that is no longer in the sheet keeps its
   entry (so saved progress still finds it).

   Run it from the project folder with your sheet, downloaded as Excel:
     node tools/make-words.js "Hebrew words (all types).xlsx"
   (CSV files of single tabs work too: node tools/make-words.js Nouns.csv ...)
   With no sheet it uses data/verbs.json alone.

   What it reads from each tab (by column name, any order):
     Hebrew (or "Hebrew (m)"), With vowels, English, Tags (topic ids,
     separated by commas), Level (1-5; without it, How common's first digit is the level),
     and if there: id, Type, Group, Kind, Gender, Plural, Feminine,
     Masc. plural, Fem. plural, Binyan, Core: fits in.
   The tab's name sets the type (Verbs, Nouns, Adjectives, Adverbs);
   on other tabs the Type column does (Phrase = phrase, anything else = small word).
   A row with an id keeps that id. Without one, the word is matched to an
   existing word with the same type and vowelled spelling, or gets a new id.
   So that spelling fixes never lose progress, copy the ids from
   data/word-ids.csv into an "id" column of your sheet.
   ============================================================ */

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'data', 'words.json');
const PREFIX = {verb: 'v', noun: 'n', adjective: 'a', adverb: 'd', phrase: 'p', small: 's', other: 'o'};
const TAB_TYPE = {verbs: 'verb', nouns: 'noun', adjectives: 'adjective', adverbs: 'adverb'};
const TOPIC_IDS = new Set(JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'topics.json'), 'utf8')).map(t => t.id));

const plain = s => String(s || '').replace(/[֑-ׇ]/g, '').trim();
/* Two words can share a spelling (את "you" and את the object marker), so words are matched by vowelled spelling when there is one.
   A few share even the vowels (כַּמָּה "how many" and "a few"): the second of those is marked "alt" and matched by its English too. */
const keyOf = w => w.type + '|' + (String(w.vowels || '').trim() || plain(w.he)) + (w.alt ? '|' + w.en : '');
const old = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : [];
const byId = new Map(old.map(w => [w.id, w]));
const byKey = new Map(old.map(w => [keyOf(w), w]));
const words = old.map(w => Object.assign({}, w));
const index = new Map(words.map((w, i) => [w.id, i]));

function nextId(type){
  const p = PREFIX[type] || 'o';
  let n = 0;
  for (const id of byId.keys()) if (id[0] === p) n = Math.max(n, parseInt(id.slice(1), 10) || 0);
  return p + String(n + 1).padStart(3, '0');
}
/* Adds or updates one word. Returns {rec, isNew}. */
function put(w){
  const type = PREFIX[w.type] ? w.type : 'other';
  const rec = {id: w.id, he: plain(w.he), vowels: w.vowels || w.he, en: w.en, type, level: Number(w.level) || 1, topics: w.topics || []};
  for (const k of ['kind', 'group', 'binyan', 'gender', 'plural', 'forms', 'fits', 'alt']) if (w[k]) rec[k] = w[k];
  if (w.fromSheet) rec.fromSheet = true;
  const same = (rec.id && byId.get(rec.id)) || byKey.get(keyOf(rec));
  rec.id = same ? same.id : (rec.id || nextId(type));
  byId.set(rec.id, rec); byKey.set(keyOf(rec), rec);
  const isNew = !index.has(rec.id);
  if (isNew) { index.set(rec.id, words.length); words.push(rec); } else words[index.get(rec.id)] = rec;
  return {rec, isNew};
}

/* ---------- 1. the sheet ---------- */
const tabs = [];
for (const file of process.argv.slice(2)) {
  if (/\.xlsx$/i.test(file)) readXlsx(file).forEach(t => tabs.push(t));
  else tabs.push({name: path.basename(file, path.extname(file)).replace(/^.* - /, ''), rows: parseCSV(fs.readFileSync(file, 'utf8'))});
}
const report = {problems: [], unknownTopics: new Set()};
const sheetIds = [];
for (const tab of tabs) {
  const rows = tab.rows.filter(r => r.some(c => String(c).trim()));
  if (!rows.length) continue;
  const head = rows.shift().map(h => String(h).trim().toLowerCase());
  const col = (...names) => { for (const n of names) { const i = head.indexOf(n); if (i >= 0) return i; } return -1; };
  const c = {id: col('id'), he: col('hebrew', 'hebrew (m)'), vowels: col('with vowels', 'vowels'), en: col('english'),
    tags: col('tags', 'topics', 'categories'), level: col('level', 'how common'), type: col('type'), group: col('group'),
    kind: col('kind'), gender: col('gender'), plural: col('plural'), f: col('feminine'), mp: col('masc. plural'), fp: col('fem. plural'),
    binyan: col('binyan'), fits: col('core: fits in')};
  if (c.he < 0 || c.en < 0 || c.level < 0) { console.log(`Skipped tab "${tab.name}" (no Hebrew / English / How common columns).`); continue; }
  const tabType = TAB_TYPE[tab.name.trim().toLowerCase()];
  if (!tabType && c.type < 0) { console.log(`Skipped tab "${tab.name}" (its name is not Verbs/Nouns/Adjectives/Adverbs and it has no Type column).`); continue; }
  let added = 0, kept = 0;
  rows.forEach((r, i) => {
    const get = k => c[k] >= 0 ? String(r[c[k]] == null ? '' : r[c[k]]).trim() : '';
    const rowName = `${tab.name} row ${i + 2}`;
    const level = parseInt(get('level'), 10);
    if (!get('he')) { report.problems.push(`${rowName}: no Hebrew`); return; }
    if (!(level >= 1 && level <= 5)) { report.problems.push(`${rowName}: ${get('he')} has no level 1-5 ("${get('level')}")`); return; }
    const rawType = get('type');
    const type = tabType || (/^phrase$/i.test(rawType) ? 'phrase' : 'small');
    let topics = get('tags') ? get('tags').split(/[,|]/).map(s => s.trim()).filter(Boolean) : ['core'];
    topics.filter(t => !TOPIC_IDS.has(t)).forEach(t => report.unknownTopics.add(`${t} (${rowName})`));
    topics = topics.filter(t => TOPIC_IDS.has(t));
    if (!topics.length) topics = ['core'];
    const w = {id: get('id') || undefined, he: get('he'), vowels: get('vowels'), en: get('en'), type, level, topics, fromSheet: true};
    if (type === 'small' || type === 'phrase') { if (rawType) w.kind = rawType; if (get('group')) w.group = get('group'); }
    if (type === 'adverb' && get('kind')) w.kind = get('kind');
    if (type === 'noun') { if (get('gender')) w.gender = get('gender'); if (get('plural') && get('plural') !== '—') w.plural = get('plural'); }
    if (type === 'adjective' && get('f')) w.forms = {f: get('f'), mp: get('mp'), fp: get('fp')};
    if (type === 'verb') {
      if (get('binyan')) w.binyan = get('binyan');
      if (get('fits')) w.fits = get('fits') === 'all topics' ? '*' : get('fits').split(',').map(s => s.trim()).filter(Boolean);
    }
    /* same type and vowels as an earlier row, but a different meaning: a separate word */
    const twin = byKey.get(keyOf(w));
    if (twin && sheetIds.includes(twin.id) && twin.en !== w.en) w.alt = true;
    const {rec, isNew} = put(w);
    if (sheetIds.includes(rec.id)) report.problems.push(`${rowName}: ${get('he')} (${get('en')}) is the same word as an earlier row`);
    sheetIds.push(rec.id);
    if (isNew) added++; else kept++;
  });
  console.log(`${tab.name}: ${added + kept} words (${added} new, ${kept} kept their id)`);
}

/* ---------- 2. verbs.json: any verb the sheet does not have ---------- */
const verbs = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'verbs.json'), 'utf8'));
let fromVerbs = 0;
verbs.forEach(v => {
  const had = byKey.get(keyOf({type: 'verb', he: v.hebrew, vowels: v.vowels}));
  if (had && had.fromSheet) return; /* the sheet's version wins */
  put({id: had && had.id, he: v.hebrew, vowels: v.vowels, en: v.english, type: 'verb', level: v.common, topics: v.tags});
  fromVerbs++;
});
if (fromVerbs && tabs.length) console.log(`verbs.json: ${fromVerbs} verbs not in the sheet were kept from data/verbs.json`);

/* ---------- save ---------- */
fs.writeFileSync(OUT, '[\n' + words.map(w => '  ' + JSON.stringify(w)).join(',\n') + '\n]\n');
const count = {};
words.forEach(w => { count[w.type] = count[w.type] || [0, 0, 0, 0, 0]; count[w.type][w.level - 1]++; });
console.log(`\nSaved ${words.length} words to data/words.json (per type: level 1/2/3/4/5)`);
Object.entries(count).forEach(([t, n]) => console.log(`  ${t.padEnd(10)} ${n.join(' / ')}`));
if (report.unknownTopics.size) console.log('\nTags that are not app topics (left out):\n  ' + [...report.unknownTopics].join('\n  '));
if (report.problems.length) console.log('\nRows to check:\n  ' + report.problems.join('\n  '));
/* The ids, in sheet order, to paste into an "id" column of the sheet. */
if (sheetIds.length) {
  const q = s => /[",\n]/.test(s) ? '"' + String(s).replace(/"/g, '""') + '"' : s;
  const rows = sheetIds.map(id => byId.get(id)).map(w => [w.id, w.type, w.he, w.vowels, w.en].map(q).join(','));
  fs.writeFileSync(path.join(ROOT, 'data', 'word-ids.csv'), 'id,type,Hebrew,With vowels,English\n' + rows.join('\n') + '\n');
  console.log('\nIds for your sheet: data/word-ids.csv');
}

/* ---------- reading files ---------- */
/* A small CSV reader: handles quoted cells with commas and line breaks. */
function parseCSV(text){
  text = text.replace(/^﻿/, '');
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
/* A small .xlsx reader (an .xlsx is a zip of XML files): returns [{name, rows}] for every tab. */
function readXlsx(file){
  const buf = fs.readFileSync(file);
  const files = {};
  let e = buf.length - 22;
  while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error(file + ' is not an .xlsx file');
  let p = buf.readUInt32LE(e + 16);
  for (let n = buf.readUInt16LE(e + 10); n > 0; n--) {
    const method = buf.readUInt16LE(p + 10), size = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28), extraLen = buf.readUInt16LE(p + 30), commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42), name = buf.toString('utf8', p + 46, p + 46 + nameLen);
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const data = buf.subarray(start, start + size);
    files[name] = (method === 8 ? zlib.inflateRawSync(data) : data).toString('utf8');
    p += 46 + nameLen + extraLen + commentLen;
  }
  const xml = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d)).replace(/&amp;/g, '&');
  const texts = s => [...s.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(m => xml(m[1])).join('');
  const shared = [...(files['xl/sharedStrings.xml'] || '').matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => texts(m[1]));
  const rels = {};
  for (const m of (files['xl/_rels/workbook.xml.rels'] || '').matchAll(/<Relationship\b[^>]*>/g)) {
    const id = /Id="([^"]+)"/.exec(m[0]), target = /Target="([^"]+)"/.exec(m[0]);
    if (id && target) rels[id[1]] = 'xl/' + target[1].replace(/^\/?xl\//, '');
  }
  const colNum = ref => { let n = 0; for (const ch of ref.replace(/\d+/g, '')) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
  return [...files['xl/workbook.xml'].matchAll(/<sheet\b[^>]*>/g)].map(m => {
    const name = xml(/name="([^"]+)"/.exec(m[0])[1]), rid = /r:id="([^"]+)"/.exec(m[0])[1];
    const rows = [];
    for (const rm of (files[rels[rid]] || '').matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
      const row = [];
      for (const cm of rm[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const attrs = cm[1], body = cm[2] || '';
        const ref = /r="([A-Z]+)\d+"/.exec(attrs), t = (/t="([^"]+)"/.exec(attrs) || [])[1];
        const v = /<v>([\s\S]*?)<\/v>/.exec(body);
        const val = t === 's' ? shared[+v[1]] : t === 'inlineStr' ? texts(body) : v ? xml(v[1]) : '';
        row[ref ? colNum(ref[1]) : row.length] = val;
      }
      rows.push(Array.from(row, x => x == null ? '' : x));
    }
    return {name, rows};
  });
}
