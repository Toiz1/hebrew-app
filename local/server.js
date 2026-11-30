/*
  Local helper for testing Hebrew App 3 on your own computer.

  It does three jobs:
    1. Serves the app's files at http://localhost:5173 (so the app can load its data files).
    2. Passes the app's AI requests (make a sentence, check my Hebrew) to Claude Code,
       which uses your Claude Pro login. No API key, no extra cost: it counts toward
       your normal Pro usage limits.
    3. Saves your 👍 / 👎 sentence ratings in data/sentence-ratings.json.

  Start it from the "Hebrew App 3" folder with:   node local/server.js
  Stop it with Ctrl+C.

  This is for testing on your own computer only. It listens on your computer alone
  (127.0.0.1), and only the app's own page can ask it for AI.
*/
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

const PORT = 5173;
const HOST = '127.0.0.1';
const APP_FOLDER = path.join(__dirname, '..');
const TIME_LIMIT_MS = 120000;  /* give up on one AI request after 2 minutes */
const MAX_AT_ONCE = 2;         /* at most two Claude Code runs at the same time */

/* Claude Code runs in an empty folder, so it never sees or changes your project files. */
const EMPTY_FOLDER = fs.mkdtempSync(path.join(os.tmpdir(), 'hebrew-app-claude-'));

/* Plain instructions, so Claude answers like the app expects instead of acting as a coding assistant. */
const SYSTEM_PROMPT = 'You are the AI inside a Hebrew-learning app. Follow the request exactly and reply with only what it asks for, with no preamble.';

const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon'
};

/* ---------- 1. serve the app's files ---------- */
function serveFile(req, res){
  let urlPath;
  try { urlPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); }
  catch (_) { res.writeHead(400); res.end('Bad address'); return; }
  if (urlPath.endsWith('/')) urlPath += 'index.html';
  const file = path.normalize(path.join(APP_FOLDER, urlPath));
  /* never serve anything outside the app folder, and never this helper's own code */
  if (!file.startsWith(APP_FOLDER + path.sep) || file === __filename) { res.writeHead(404); res.end('Not found'); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end('Not found'); return; }
    res.writeHead(200, {'Content-Type': CONTENT_TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store'});
    res.end(data);
  });
}

/* ---------- 2. pass AI requests to Claude Code ---------- */
let running = 0;
const waiting = [];
function takeTurn(){ return new Promise(resolve => { if (running < MAX_AT_ONCE) { running++; resolve(); } else waiting.push(resolve); }); }
function endTurn(){ const next = waiting.shift(); if (next) next(); else running--; }

/* The app sends either a string or a list of {role, content} messages. Claude Code takes one prompt. */
function toPrompt(input){
  if (typeof input === 'string') return input;
  if (Array.isArray(input)) return input.map(m => (m.role === 'assistant' ? 'Assistant: ' : 'User: ') + String(m.content || '')).join('\n\n');
  throw Object.assign(new Error('The request had no prompt.'), {code: 'bad_request'});
}

function runClaude(prompt){
  return new Promise((resolve, reject) => {
    /* Make sure Claude Code uses your Pro login, never an API key that might be set on this computer. */
    const env = Object.assign({}, process.env);
    delete env.ANTHROPIC_API_KEY;
    delete env.ANTHROPIC_AUTH_TOKEN;
    const command = process.platform === 'win32' ? 'claude.exe' : 'claude';
    const args = [
      '-p',                            /* answer once and exit */
      '--output-format', 'json',       /* so we can read the answer reliably */
      '--tools', '',                   /* no tools: it only writes text */
      '--strict-mcp-config',           /* no connectors */
      '--disable-slash-commands',      /* no skills or commands */
      '--no-session-persistence',      /* don't save these runs as sessions */
      '--system-prompt', SYSTEM_PROMPT
    ];
    let child;
    try { child = spawn(command, args, {cwd: EMPTY_FOLDER, env, windowsHide: true}); }
    catch (e) { reject(Object.assign(new Error(e.message), {code: 'unavailable'})); return; }
    let out = '', err = '';
    const timer = setTimeout(() => { child.kill(); reject(Object.assign(new Error('Claude Code took too long.'), {code: 'timeout'})); }, TIME_LIMIT_MS);
    child.stdout.on('data', d => { out += d; });
    child.stderr.on('data', d => { err += d; });
    child.on('error', e => {
      clearTimeout(timer);
      reject(Object.assign(new Error(e.code === 'ENOENT'
        ? 'Claude Code is not installed, or the "claude" command is not on this computer\'s PATH. Install it from code.claude.com/docs/en/setup and log in once.'
        : e.message), {code: 'unavailable'}));
    });
    child.on('close', exitCode => {
      clearTimeout(timer);
      let result = null;
      try { result = JSON.parse(out); } catch (_) {}
      const text = result && typeof result.result === 'string' ? result.result : '';
      if (result && !result.is_error && exitCode === 0 && text) { resolve(text); return; }
      const message = (text || err || out || 'Claude Code stopped without an answer.').trim().slice(0, 500);
      const code = /limit|rate|usage/i.test(message) ? 'rate_limited'
        : /log ?in|auth|credential|sign in/i.test(message) ? 'not_logged_in'
        : 'upstream_error';
      reject(Object.assign(new Error(message), {code}));
    });
    child.stdin.end(prompt);
  });
}

function handleAI(req, res){
  /* Only the app's own page may ask: a request from any other website is refused. */
  const origin = req.headers.origin;
  const okOrigin = !origin || origin === `http://localhost:${PORT}` || origin === `http://${HOST}:${PORT}`;
  if (!okOrigin || req.headers['x-hebrew-app'] !== '1') { res.writeHead(403); res.end('Forbidden'); return; }
  let body = '';
  req.on('data', d => { body += d; if (body.length > 2e6) req.destroy(); });
  req.on('end', async () => {
    const reply = (status, obj) => { res.writeHead(status, {'Content-Type': 'application/json; charset=utf-8'}); res.end(JSON.stringify(obj)); };
    try {
      const prompt = toPrompt(JSON.parse(body || '{}').input);
      await takeTurn();
      const started = Date.now();
      try {
        const text = await runClaude(prompt);
        console.log(`AI request done in ${((Date.now() - started) / 1000).toFixed(1)} s`);
        reply(200, {text});
      } finally { endTurn(); }
    } catch (e) {
      console.log('AI request failed:', e.code || '', e.message);
      reply(e.code === 'bad_request' ? 400 : 502, {code: e.code || 'upstream_error', message: e.message});
    }
  });
}

/* ---------- 3. save sentence ratings ---------- */
const RATINGS_FILE = path.join(APP_FOLDER, 'data', 'sentence-ratings.json');
const RATING_FIELDS = ['rid', 'rating', 'note', 'ratedAt', 'level', 'cefr', 'topic', 'topicName', 'english', 'hebrew', 'shaped',
  'context', 'note_he', 'verb', 'verbEn', 'person', 'tense', 'kind', 'wordIds', 'words'];
function handleRating(req, res){
  const origin = req.headers.origin;
  const okOrigin = !origin || origin === `http://localhost:${PORT}` || origin === `http://${HOST}:${PORT}`;
  if (!okOrigin || req.headers['x-hebrew-app'] !== '1') { res.writeHead(403); res.end('Forbidden'); return; }
  let body = '';
  req.on('data', d => { body += d; if (body.length > 50000) req.destroy(); });
  req.on('end', () => {
    const reply = (status, obj) => { res.writeHead(status, {'Content-Type': 'application/json; charset=utf-8'}); res.end(JSON.stringify(obj)); };
    try {
      const raw = JSON.parse(body || '{}');
      if (!/^r[0-9a-z]+$/.test(String(raw.rid)) || !['good', 'bad'].includes(raw.rating) || !raw.english || !raw.hebrew) { reply(400, {code: 'bad_request'}); return; }
      const rec = {};
      RATING_FIELDS.forEach(k => { if (raw[k] !== undefined) rec[k] = raw[k]; });
      let list = [];
      try { list = JSON.parse(fs.readFileSync(RATINGS_FILE, 'utf8')); } catch (_) {}
      if (!Array.isArray(list)) list = [];
      const i = list.findIndex(r => r.rid === rec.rid); /* rating the same sentence again replaces it */
      if (i >= 0) list[i] = rec; else list.push(rec);
      fs.writeFileSync(RATINGS_FILE, '[\n' + list.map(r => '  ' + JSON.stringify(r)).join(',\n') + '\n]\n');
      console.log(`Rated ${rec.rating === 'good' ? '👍' : '👎'}: ${rec.english}`);
      reply(200, {ok: true, count: list.length});
    } catch (e) { reply(400, {code: 'bad_request', message: e.message}); }
  });
}

http.createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/api/claude') handleAI(req, res);
  else if (req.method === 'POST' && req.url === '/api/rating') handleRating(req, res);
  else if (req.method === 'GET' || req.method === 'HEAD') serveFile(req, res);
  else { res.writeHead(405); res.end(); }
}).listen(PORT, HOST, () => {
  console.log(`Hebrew App 3 is running at http://localhost:${PORT}`);
  console.log('AI requests go through Claude Code on your Claude login. Press Ctrl+C to stop.');
});
