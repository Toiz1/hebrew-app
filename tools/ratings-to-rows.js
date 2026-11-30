/*
  Turns data/sentence-ratings.json (the 👍 / 👎 ratings saved by the app) into rows for the
  "Hebrew sentence bank" Claude Sheet, in that Sheet's column order. Claude uses it when the
  owner asks to "sync my sentence ratings":
    node tools/ratings-to-rows.js            all ratings, as JSON: {good: [[...]], bad: [[...]]}
    node tools/ratings-to-rows.js --summary  just the counts

  Good sentences columns: Level, CEFR, Category, English, Hebrew, Hebrew word order, Context,
                          Target verb, Practice words, Person, Tense, Type, Rated, Rating ID
  Bad sentences columns:  Level, CEFR, Category, English, Hebrew, What's wrong, Target verb,
                          Practice words, Rated, Rating ID
  The Rating ID (last column) is how a sync knows which sentences the Sheet already has.
*/
const fs = require('fs');
const path = require('path');
const FILE = path.join(__dirname, '..', 'data', 'sentence-ratings.json');
const list = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : [];
const day = r => String(r.ratedAt || '').slice(0, 10);
const verb = r => `${r.verb} (${r.verbEn})`;
const words = r => (r.words || []).join(', ');
const good = list.filter(r => r.rating === 'good').map(r => [r.level, r.cefr, r.topicName, r.english, r.hebrew, r.shaped || '',
  r.context || '', verb(r), words(r), r.person, r.tense, r.kind, day(r), r.rid]);
const bad = list.filter(r => r.rating === 'bad').map(r => [r.level, r.cefr, r.topicName, r.english, r.hebrew, r.note || '',
  verb(r), words(r), day(r), r.rid]);
if (process.argv.includes('--summary')) console.log(`${list.length} ratings: ${good.length} good, ${bad.length} bad`);
else console.log(JSON.stringify({good, bad}));
