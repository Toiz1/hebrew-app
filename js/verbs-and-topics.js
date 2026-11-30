/* ============================================================
   verbs-and-topics.js: turns the data files into what the app uses:
   each topic's verbs per level, binyan names, vowels, and the
   random choice of person and tense.
   ============================================================ */

/* The data comes from the files in data/, loaded by index.html before this file runs (window.APP_DATA).
   Verbs: data/verbs.json, built from the master sheet "Hebrew verbs (500)". */
const VERB_DATA = APP_DATA.verbs.map(v => ({inf: v.hebrew, en: v.english, binyan: v.binyan, tier: v.common, tags: v.tags, fits: v.fits}));
const TOPIC_INFO = APP_DATA.topics;
/* The 5 levels follow CEFR, the international scale for language fluency
   (A1 beginner to C1 almost fluent).
   Each level sets: which tenses come up, sentence length in English words,
   which verbs are in the pool (own/core = highest "common" tier allowed;
   3 = every verb), and the instruction Claude gets.
   who: who the level is for and why (shown under the level buttons).
   On screen a level is called by its number and CEFR code (Level 1 · A1); name is only used inside the prompt. */
const LEVELS = [
  {name: "Beginner", who: "For complete beginners: you know the alphabet and a handful of words, but can't build sentences yet. Sentences stay in the present tense with the most common verbs, so you lock in the basic Hebrew sentence pattern before anything else.", cefr: "A1", tenses: ["present"], words: [4, 7], own: 1, core: 1,
   info: "Short, simple sentences. Present tense only, the most common verbs.",
   rule: "a very short, basic English sentence of 4 to 7 words: one simple clause in the present tense with only the most common everyday words, the kind of line a learner says in their first weeks"},
  {name: "Elementary", who: "For learners who can handle simple routine exchanges, like ordering food or asking a price. Sentences stay short but now use past and future too, because saying what you did and what you'll do is what daily life asks for next.", cefr: "A2", tenses: ["present", "past", "future"], words: [6, 9], own: 2, core: 1,
   info: "Short everyday sentences in all three tenses, common verbs.",
   rule: "a short, simple English sentence of 6 to 9 words with one clause and very common words; it may add a simple time word or join two ideas with \"and\" or \"but\""},
  {name: "Intermediate", who: "For learners who get by in Israel but run out of words quickly. Sentences add a reason, a time or a condition (because, when, if): the step that turns survival Hebrew into real conversation.", cefr: "B1", tenses: ["present", "past", "future"], words: [9, 13], own: 2, core: 2,
   info: "All three tenses. Adds a reason, a time or a condition.",
   rule: "an everyday English sentence of 9 to 13 words that adds one extra detail, such as a reason, a time, or a condition (because, when, if)"},
  {name: "Upper-intermediate", who: "For learners who already hold conversations and want to sound less basic. Longer sentences link ideas and give opinions and plans, so you practice the connecting words that make speech flow.", cefr: "B2", tenses: ["present", "past", "future"], words: [13, 18], own: 3, core: 2,
   info: "Longer sentences with linked ideas, opinions and plans.",
   rule: "a fuller English sentence of 13 to 18 words with a subordinate clause (that, which, so that, although, before, after) that expresses an opinion, a plan, a wish, or a cause, using wider everyday vocabulary"},
  {name: "Advanced", who: "For near-fluent speakers. Complex sentences with richer words, idioms and a more formal tone, so you can handle work, offices and subtle conversations the way Israelis do.", cefr: "C1", tenses: ["present", "past", "future"], words: [16, 24], own: 3, core: 3,
   info: "Almost fluent: complex, natural speech with richer, idiomatic words.",
   rule: "a complex, natural English sentence of 16 to 24 words with one or two subordinate clauses, richer and more precise vocabulary, and, where it fits, a common Hebrew idiom, a hypothetical (would / would have), or a more formal register, the way a near-fluent speaker talks"}
];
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
  ["Start here", ["core"]],
  ["Out and about", ["eating out", "shopping", "getting around", "travel", "leisure & sports"]],
  ["Admin, money & work", ["offices & paperwork", "money & bank", "renting & moving", "work", "studies", "phone & tech"]],
  ["Daily life", ["home", "cooking", "personal care", "health", "weather"]],
  ["People & feelings", ["conversation", "relationships & friends", "family & kids", "feelings", "jewish life"]],
  ["Other", ["army", "emergencies & safety"]]
];
