/*
  Connects the app to Claude when it runs on your own computer.

  On claude.ai the app gets Claude through window.claude, which claude.ai provides.
  On your computer that doesn't exist, so this file provides a stand-in with the same shape:
  window.claude.use('sample') returns a function that sends the request to the local helper
  (local/server.js), which passes it to Claude Code on your Claude login.

  index.html loads this file only when the app runs at localhost.
*/
(() => {
  async function sample(input, opts){
    let res;
    try {
      res = await fetch('/api/claude', {
        method: 'POST',
        headers: {'Content-Type': 'application/json', 'X-Hebrew-App': '1'},
        body: JSON.stringify({input}),
        signal: opts && opts.signal
      });
    } catch (e) {
      throw {code: 'unavailable', message: 'The local helper is not running. Start it with: node local/server.js'};
    }
    let data = {};
    try { data = await res.json(); } catch (_) {}
    if (!res.ok) throw {code: data.code || 'upstream_error', message: data.message || ('Helper error ' + res.status)};
    if (opts && typeof opts.onText === 'function') opts.onText({text: data.text, delta: data.text});
    return {text: data.text, truncated: false};
  }
  /* Only 'sample' (asking Claude) works locally. Saving to the cloud and claude.ai's dictation
     return null, so the app uses its fallbacks: My vocab saves in this browser, and the mic uses
     the browser's own speech recognition (works in Chrome). */
  window.claude = {use: async name => (name === 'sample' ? sample : null)};
  /* Sentence ratings (js/ratings.js): the helper saves them in data/sentence-ratings.json. */
  window.localRating = async rec => {
    const res = await fetch('/api/rating', {method: 'POST', headers: {'Content-Type': 'application/json', 'X-Hebrew-App': '1'}, body: JSON.stringify(rec)});
    if (!res.ok) throw new Error('helper error ' + res.status);
    return res.json();
  };
})();
