/* ============================================================
   keyboard.js: the on-screen Hebrew keyboard under the answer box
   and under the Hebrew field of "Add a word".
   ============================================================ */

/* ---------- hebrew keyboard ---------- */
const KB_ROWS = [["ק","ר","א","ט","ו","ן","ם","פ"],["ש","ד","ג","כ","ע","י","ח","ל","ך","ף"],["ז","ס","ב","ה","נ","מ","צ","ת","ץ"]];
const KB_PUNCT = [".", ",", "?", "!", "'", "-"];
function buildKeyboard(box, inputEl){
  box.textContent = '';
  const put = fn => {
    const v = inputEl.value;
    const s = inputEl.selectionStart == null ? v.length : inputEl.selectionStart;
    const e = inputEl.selectionEnd == null ? v.length : inputEl.selectionEnd;
    const r = fn(v, s, e);
    inputEl.value = r.text;
    inputEl.dispatchEvent(new Event('input', {bubbles: true}));
    inputEl.focus();
    inputEl.setSelectionRange(r.caret, r.caret);
  };
  const key = (label, cls, onclick, aria) => {
    const b = el('button', cls || '', label);
    b.type = 'button';
    if (aria) b.setAttribute('aria-label', aria);
    b.addEventListener('mousedown', ev => ev.preventDefault());
    b.onclick = onclick;
    return b;
  };
  const ins = ch => put((v, s, e) => ({text: v.slice(0, s) + ch + v.slice(e), caret: s + ch.length}));
  KB_ROWS.forEach(row => {
    const r = el('div', 'hkbRow');
    row.forEach(k => r.appendChild(key(k, '', () => ins(k))));
    box.appendChild(r);
  });
  const last = el('div', 'hkbRow');
  KB_PUNCT.forEach(k => last.appendChild(key(k, 'sm', () => ins(k))));
  last.appendChild(key('space', 'wide', () => ins(' ')));
  last.appendChild(key('⌫', 'sm', () => put((v, s, e) => {
    if (s !== e) return {text: v.slice(0, s) + v.slice(e), caret: s};
    if (s === 0) return {text: v, caret: 0};
    return {text: v.slice(0, s - 1) + v.slice(s), caret: s - 1};
  }), 'Backspace'));
  box.appendChild(last);
}
function setupKeyboard(toggleId, boxId, inputId, openByDefault){
  const t = $(toggleId), box = $(boxId), inp = $(inputId);
  buildKeyboard(box, inp);
  const apply = open => { box.style.display = open ? '' : 'none'; t.textContent = open ? 'Hide Hebrew keyboard' : 'Show Hebrew keyboard'; };
  let open = openByDefault;
  apply(open);
  t.onclick = () => { open = !open; apply(open); };
}
