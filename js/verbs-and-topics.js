/* ============================================================
   verbs-and-topics.js: turns the data files into what the app uses:
   each topic's verbs per level, binyan names, vowels, and the
   random choice of person and tense.
   ============================================================ */

/* The data comes from the files in data/, loaded by index.html before this file runs (window.APP_DATA).
   Verbs: data/verbs.json, built from the master sheet "Hebrew verbs (500)". */
const VERB_DATA = APP_DATA.verbs.map(v => ({inf: v.hebrew, en: v.english, binyan: v.binyan, tier: v.common, tags: v.tags, fits: v.fits}));
const TOPIC_INFO = APP_DATA.topics;
/* The 5 levels are one path (see the App 4 brief).
   Levels 1-3 focus on GRAMMAR: building sentences, conjugating the target verb.
   Levels 4-5 focus on WORDS: more vocabulary, explaining your thinking, nuance.
   No level claims fluency; the CEFR code is only a rough guide.
   Each level sets: its name on screen (title), its focus, which tenses come up,
   sentence length in English words, which verbs are in the pool when there is
   no word list (own/core = highest "common" tier allowed; 3 = every verb),
   how many practice words each sentence has (practice), and the instruction Claude gets.
   who: what the level is for (shown on the setup screen). */
const LEVELS = [
  {name: "Beginner", title: "First sentences", focus: "grammar", practice: 2, cefr: "A1", tenses: ["present"], words: [4, 7], own: 1, core: 1,
   who: "Build your first real sentences. Present tense only, with the most common words, so the basic Hebrew sentence pattern becomes automatic.",
   info: "Short, simple sentences. Present tense only.",
   rule: "a very short, basic English sentence of 4 to 7 words: one simple clause in the present tense with only the most common everyday words, the kind of line a learner says in their first weeks"},
  {name: "Elementary", title: "Getting around", focus: "grammar", practice: 2, cefr: "A2", tenses: ["present", "past", "future"], words: [6, 9], own: 2, core: 1,
   who: "Handle daily life: shops, buses, appointments, ordering. Past and future join in, because errands are about what you did and what you'll do.",
   info: "Short everyday sentences in all three tenses.",
   rule: "a short, simple English sentence of 6 to 9 words with one clause and very common words; it may add a simple time word or join two ideas with \"and\" or \"but\""},
  {name: "Intermediate", title: "Real conversations", focus: "grammar", practice: 2, cefr: "B1", tenses: ["present", "past", "future"], words: [9, 13], own: 2, core: 2,
   who: "Turn survival Hebrew into conversation. Sentences add a reason, a time or a condition (because, when, if), and every binyan comes up.",
   info: "Adds a reason, a time or a condition.",
   rule: "an everyday English sentence of 9 to 13 words that adds one extra detail, such as a reason, a time, or a condition (because, when, if)"},
  {name: "Upper-intermediate", title: "Opinions & ideas", focus: "words", practice: 3, cefr: "B2", tenses: ["present", "past", "future"], words: [13, 18], own: 3, core: 2,
   who: "Grammar is in place, so the focus moves to words. Explain what you think and why, follow the news, talk work and money. Each sentence brings three words to learn or recall.",
   info: "Explain your thinking. Three words per sentence.",
   rule: "a fuller English sentence of 13 to 18 words with a subordinate clause (that, which, so that, although, before, after) in which the speaker explains an opinion, a reason, a plan, or a cause, using wider everyday vocabulary"},
  {name: "Advanced", title: "Nuance", focus: "words", practice: 3, cefr: "C1", tenses: ["present", "past", "future"], words: [16, 24], own: 3, core: 3,
   who: "Say exactly what you mean. Weigh both sides, use formal connectors and everyday idioms, and talk about society the way Israelis do. Three words per sentence.",
   info: "Precise, idiomatic, sometimes formal. Three words per sentence.",
   rule: "a complex, natural English sentence of 16 to 24 words with one or two subordinate clauses and precise vocabulary, in which the speaker weighs, contrasts, or argues a point; where it fits, use a common Hebrew idiom, a hypothetical (would / would have), or a more formal register"}
];
/* Grammar levels show the big target verb; word levels show the sentence's practice words. */
const wordFocus = n => LEVELS[(n || level) - 1].focus === 'words';
const levelTitle = n => `Level ${n} · ${LEVELS[n - 1].title}`;
const levelNames = LEVELS.map(l => l.name);

/* A topic's verbs = its own tagged verbs + the core verbs that fit it.
   Each level widens the pool to less common verbs (see LEVELS). */
function buildTopic(t){
  const byTier = (a, b) => a.tier - b.tier;
  const own = VERB_DATA.filter(v => v.tags.includes(t.id)).sort(byTier);
  const core = t.id === 'core' || t.id === 'weather' ? [] :
    VERB_DATA.filter(v => v.tags[0] === 'core' && !own.includes(v) && (v.fits === '*' || v.fits.includes(t.id))).sort(byTier);
  const upTo = (arr, n, min) => { const a = arr.filter(v => v.tier <= n); return a.length >= min ? a : arr.slice(0, Math.max(min, a.length)); };
  const levels = LEVELS.map(L => {
    const lv = {own: upTo(own, L.own, 6), core: upTo(core, L.core, 10)};
    const all = lv.own.concat(lv.core);
    all.own = lv.own; all.core = lv.core;
    return all;
  });
  return {id: t.id, name: t.name, setting: t.setting, levels};
}
const topics = TOPIC_INFO.map(buildTopic);
if (!topics.some(t => t.id === topicId)) topicId = 'mix'; /* a saved focus that no longer exists */
const VERB_BINYAN = Object.fromEntries(VERB_DATA.map(v => [v.inf, v.binyan]));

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
const levelRule = () => LEVELS[level - 1].rule;
const levelTenses = () => LEVELS[level - 1].tenses;
const persons = ["I", "you (masc.)", "you (fem.)", "he", "she", "we", "they"];
const tenses = ["past", "present", "future"];
const pickPerson = () => { const r = Math.random(); return r < 0.28 ? "I" : r < 0.46 ? "you (masc.)" : r < 0.64 ? "you (fem.)" : r < 0.78 ? "we" : r < 0.86 ? "he" : r < 0.93 ? "she" : "they"; };
/* Picks a tense this level allows, keeping the usual mix: 40% past, 30% present, 30% future. */
const pickTense = () => { const ok = levelTenses(); let t; do { const r = Math.random(); t = r < 0.4 ? "past" : r < 0.7 ? "present" : "future"; } while (!ok.includes(t)); return t; };

/* Topics grouped for the dropdown and the home screen. Every topic id appears once. */
const TOPIC_GROUPS = [
  ["Recommended", ["mix"]],
  ["Start here", ["core"]],
  ["Out and about", ["eating out", "shopping", "getting around", "travel", "leisure & sports"]],
  ["Admin, money & work", ["offices & paperwork", "money & bank", "renting & moving", "work", "studies", "phone & tech"]],
  ["Daily life", ["home", "cooking", "personal care", "health", "weather"]],
  ["People & ideas", ["conversation", "news & society", "relationships & friends", "family & kids", "feelings", "jewish life"]],
  ["Other", ["army", "emergencies & safety"]]
];
