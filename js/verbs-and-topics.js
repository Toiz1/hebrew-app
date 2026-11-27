/* ============================================================
   verbs-and-topics.js: turns the data files into what the app uses:
   each topic's verbs per level, binyan names, vowels, and the
   random choice of person and tense.
   ============================================================ */

/* The data comes from the files in data/, loaded by index.html before this file runs (window.APP_DATA).
   Verbs: data/verbs.json, built from the master sheet "Hebrew verbs (500)". */
const VERB_DATA = APP_DATA.verbs.map(v => ({inf: v.hebrew, en: v.english, binyan: v.binyan, tier: v.common, tags: v.tags, fits: v.fits}));
const TOPIC_INFO = APP_DATA.topics;
/* A topic's verbs = its own tagged verbs + the core verbs that fit it.
   Levels widen the pool: 1 = most common verbs, 2 = common, 3 = all. */
function buildTopic(t){
  const byTier = (a, b) => a.tier - b.tier;
  const own = VERB_DATA.filter(v => v.tags.includes(t.id)).sort(byTier);
  const core = t.id === 'core' || t.id === 'weather' ? [] :
    VERB_DATA.filter(v => v.tags[0] === 'core' && !own.includes(v) && (v.fits === '*' || v.fits.includes(t.id))).sort(byTier);
  const upTo = (arr, n, min) => { const a = arr.filter(v => v.tier <= n); return a.length >= min ? a : arr.slice(0, Math.max(min, a.length)); };
  const levels = [1, 2, 3].map(n => {
    const lv = {own: n === 3 ? own : upTo(own, n === 1 ? 2 : 3, 6), core: upTo(core, n, 10)};
    const all = lv.own.concat(lv.core);
    all.own = lv.own; all.core = lv.core;
    return all;
  });
  return {id: t.id, name: t.name, setting: t.setting, levels};
}
const topics = TOPIC_INFO.map(buildTopic);
const VERB_BINYAN = Object.fromEntries(VERB_DATA.map(v => [v.inf, v.binyan]));
const levelNames = ["Basic", "Medium", "Hard"];

/* ---------- binyan ---------- */
const BINYANIM = {paal: ["Pa'al", "פָּעַל"], nifal: ["Nif'al", "נִפְעַל"], piel: ["Pi'el", "פִּעֵל"], hifil: ["Hif'il", "הִפְעִיל"], hitpael: ["Hitpa'el", "הִתְפַּעֵל"]};
// Verbs whose infinitive starts with plain ל (no ה) are Pa'al unless listed here.
const PIEL = new Set(`לשלם לבקש לחכות לצרף לשריין לפצל לחשב לתקן לסלק לפנק לפצות לאכזב לעכב לוותר לשרת לנקות לפקד לתדרך לדווח לתרגל לצית לשבץ לתחקר לסמן לאבטח לסייר לפנות לתאם לאשר לפקח לצלצל לאחר לפספס לברר לאבד לבטל לסרב לקצר לגלות לוודא ללמד לברך לדקלם לשנן לפרש לצטט לקיים לקדש לסכם לנתח לנסח לדייק לבאר לתרץ לייעץ לאבחן לאשפז לצמצם לשקם לשחרר לספק לשוטט לחייב לממן לבזבז לצפות לקמץ לפזר לנהל לתכנן לארגן לעדכן לפטר לשתף לשכנע לפרסם לשווק לייצר למנות לקדם לייעל לגבש לתקשר לתעדף לגייס לשלב לייצג לאמץ לבקר לצלם לטייל לאכסן לחדש לדבר לחפש לסיים לנסות לקבל לקוות לשנות לפחד`.split(/\s+/));
// Hif'il verbs whose root starts with ת, so they look like Hitpa'el.
const HIFIL_T = new Set(["להתחיל", "להתאים", "להתמיד"]);
function binyanOf(inf){
  if (VERB_BINYAN[inf]) return BINYANIM[VERB_BINYAN[inf]];
  let k;
  if (inf.startsWith('להי')) k = 'nifal';
  else if (/^לה(ת|[שס]ת|צט|זד)/.test(inf) && !HIFIL_T.has(inf)) k = 'hitpael';
  else if (inf.startsWith('לה')) k = 'hifil';
  else k = PIEL.has(inf) ? 'piel' : 'paal';
  return BINYANIM[k];
}
/* Infinitives with full vowels (niqqud), shown at the top of the card and in the verb lists. Stored as "vowels" in data/verbs.json. */
const VOWELS = Object.fromEntries(APP_DATA.verbs.map(v => [v.hebrew, v.vowels || v.hebrew]));
const voweled = inf => VOWELS[inf] || inf;
function binyanTag(inf){
  const [en, he] = binyanOf(inf);
  const s = el('span', 'bin', 'Binyan: ' + en);
  s.appendChild(el('span', 'bhe', he));
  return s;
}
const levelRule = () => [
  "a basic, conversational English sentence of 6 to 9 words with one simple clause and very common words",
  "an everyday English sentence of 10 to 14 words that adds one extra detail, such as a reason, a time, or a condition (because, when, if)",
  "a more complex English sentence of 16 to 24 words with one or two subordinate clauses (although, which, so that, after) and richer, more formal vocabulary"
][level - 1];
const persons = ["I", "you (masc.)", "you (fem.)", "he", "she", "we", "they"];
const tenses = ["past", "present", "future"];
const pickPerson = () => { const r = Math.random(); return r < 0.28 ? "I" : r < 0.46 ? "you (masc.)" : r < 0.64 ? "you (fem.)" : r < 0.78 ? "we" : r < 0.86 ? "he" : r < 0.93 ? "she" : "they"; };
const pickTense = () => { const r = Math.random(); return r < 0.4 ? "past" : r < 0.7 ? "present" : "future"; };

/* Topics grouped for the dropdown and the home screen. Every topic id appears once. */
const TOPIC_GROUPS = [
  ["Start here", ["core"]],
  ["Out and about", ["eating out", "shopping", "getting around", "travel", "leisure & sports"]],
  ["Admin, money & work", ["offices & paperwork", "money & bank", "renting & moving", "work", "studies", "phone & tech"]],
  ["Daily life", ["home", "cooking", "personal care", "health", "weather"]],
  ["People & feelings", ["conversation", "relationships & friends", "family & kids", "feelings", "jewish life"]],
  ["Other", ["army", "emergencies & safety"]]
];
