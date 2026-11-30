/* ============================================================
   words.js: the master word list (data/words.json, made by
   tools/make-words.js) and simple questions about it:
   "Restaurant words in level 2", "Restaurant words up to level 3",
   "which word is הסלט?".
   Every word has a permanent id (v001, n001...). Progress is saved by id.
   ============================================================ */

const WORDS = (APP_DATA.words || []).filter(w => w && w.id && w.he);
const WORD_BY_ID = new Map(WORDS.map(w => [w.id, w]));
const wordById = id => WORD_BY_ID.get(id) || null;
const wordsInLevel = n => WORDS.filter(w => w.level === n);
/* Every category (topic) has its own words: the words tagged with it.
   "Everyday" is the topic "core". A word can belong to several categories. */
const inTopic = (w, topic) => w.topics.includes(topic);
/* A category's words in one level, and up to a level. */
const wordsInTopic = (topic, n) => WORDS.filter(w => w.level === n && inTopic(w, topic));
const wordsFor = (topic, upTo) => WORDS.filter(w => w.level <= upTo && inTopic(w, topic));
/* Hebrew without vowels, and without the yod/vav that full spelling adds (להתיישב = לְהִתְיַשֵּׁב). */
const wordKey = he => plainHe(he).replace(/[^א-ת]/g, '').replace(/[יו]/g, '');
const WORD_BY_KEY = new Map();
WORDS.forEach(w => { const k = wordKey(w.he); if (!WORD_BY_KEY.has(k)) WORD_BY_KEY.set(k, w); });
/* Finds the word for a Hebrew spelling in dictionary form, with or without vowels.
   Also tries without a leading ה ("the"), so הסלט finds סלט. */
function findWord(he){
  const k = wordKey(he);
  if (!k) return null;
  return WORD_BY_KEY.get(k) || (k[0] === 'ה' && WORD_BY_KEY.get(k.slice(1))) || null;
}
const WORD_TYPES = [['verb', 'Verbs'], ['noun', 'Nouns'], ['adjective', 'Adjectives'], ['adverb', 'Adverbs'], ['phrase', 'Phrases'], ['small', 'Small words'], ['other', 'Other']];
