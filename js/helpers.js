/* ============================================================
   helpers.js: small tools used everywhere in the app.
   Nothing here knows about sentences, vocab or the mic.
   ============================================================ */

/* ---------- finding and making page elements ---------- */
const $ = id => document.getElementById(id);
function el(tag, cls, text){
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
function focusForKeyboard(id){ const el = document.getElementById(id); if (!el) return; el.focus(); try { el.setSelectionRange(el.value.length, el.value.length); } catch (_) {} }
const typingIn = t => t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);

/* ---------- status messages ---------- */
const setStatus = t => { $('status').textContent = t; $('emptyStatus').textContent = t; };
const notify = m => { if ($('vocabSection').style.display !== 'none') $('vStatus').textContent = m; else $('status').textContent = m; };

/* ---------- text ---------- */
const rand = arr => arr[Math.floor(Math.random() * arr.length)];
const joinText = (a, b) => a + (a && b && !/\s$/.test(a) && !/^\s/.test(b) ? ' ' : '') + b;
/* Keep only Hebrew letters, vowel marks, geresh (ג') and spaces. Anything else the speech engine
   produces (English, Arabic, digits, punctuation) is dropped. */
const hebrewOnly = t => String(t || '').replace(/[^א-ת֑-ׇ\s'׳״־-]/g, ' ').replace(/\s{2,}/g, ' ');
/* Hebrew without its vowel marks (niqqud), for comparing two spellings. */
const plainHe = t => String(t || '').replace(/[֑-ׇ]/g, '').trim();
/* Claude replies with JSON. Take the part between the first { and the last }. */
function parseJSON(text){
  const a = text.indexOf('{'), b = text.lastIndexOf('}');
  if (a < 0 || b < 0) throw new Error('No JSON in reply');
  return JSON.parse(text.slice(a, b + 1));
}

/* ---------- reading Hebrew out loud ---------- */
/* rate: speed, 1 = normal. 0.85 is the usual; "Hear slowly" uses SLOW_RATE. */
const SLOW_RATE = 0.55;
function speak(text, rate){
  if (!text) return;
  if (!('speechSynthesis' in window)) { notify('Playing audio is not supported in this app. Open the page in your phone browser to hear it.'); return; }
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'he-IL';
  u.rate = rate || 0.85;
  u.onerror = () => notify('The voice could not play here. Open the page in your phone browser to hear it.');
  speechSynthesis.speak(u);
}
