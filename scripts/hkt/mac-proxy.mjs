// HKT fork viewer for macOS hosts without touching the signed app bundle.
//
// Tailscale Serve :7444 -> this proxy (127.0.0.1:17582). It serves the fork's
// app.js and style.css from WEB_DIR and forwards every other request to the
// TailRemote host (127.0.0.1:17581). The host only accepts requests whose
// Host/Origin match its own :7443 Serve URL, so those headers are rewritten.
// Tailscale's X-Forwarded-For and identity headers pass through unchanged.
//
// Env: TR_PUBLIC_HOST (e.g. mac-studio.tail29b79c.ts.net), WEB_DIR,
//      LISTEN_PORT (17582), TR_PORT (17581), TR_SERVE_PORT (7443),
//      HKT_LAYOUT_STORE (game-mode layout URL shared by every viewer; default
//      is this proxy's own /hkt/game-layout), TR_APP (/Applications/TailRemote.app).
//
// Version guard: WEB_DIR/hkt-build.json names the TailRemote release the fork
// was built from. When the installed app is another version, the fork's
// app.js/style.css are no longer served: the official viewer loads instead,
// with a short notice, and GET /hkt/health answers 503 so monitoring shows it.
//
// Backup: if this Mac holds the shared layout (game-layout.json), a copy goes
// to backups/game-layout-YYYY-MM-DD.json once a day when it changed; the 60
// newest are kept.
//
// Fork updates: files in updates/ (latest.json and the fork's Windows/macOS
// packages) are served read-only at /hkt/updates/<name>, so fork-built hosts
// can point their update check here instead of the official server.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFile, spawn } from 'node:child_process';

const publicHost = process.env.TR_PUBLIC_HOST;
const webDir = process.env.WEB_DIR;
const listenPort = Number(process.env.LISTEN_PORT || 17582);
const trPort = Number(process.env.TR_PORT || 17581);
const servePort = Number(process.env.TR_SERVE_PORT || 7443);
if (!publicHost || !webDir) {
  console.error('TR_PUBLIC_HOST and WEB_DIR are required');
  process.exit(2);
}
const hostAuthority = `${publicHost}:${servePort}`;
const hostOrigin = `https://${hostAuthority}`;
const OVERRIDES = { '/app.js': 'text/javascript', '/style.css': 'text/css' };
const INPUT_SOURCE_TOOL = path.join(path.dirname(webDir), 'inputsource');
const LAYOUT_FILE = path.join(path.dirname(webDir), 'game-layout.json');
const WINDOWS_TOOL = path.join(path.dirname(webDir), 'windows');
const APP_PLIST = path.join(process.env.TR_APP || '/Applications/TailRemote.app', 'Contents', 'Info.plist');
const BUILD_FILE = path.join(webDir, 'hkt-build.json');
const BACKUP_DIR = path.join(path.dirname(webDir), 'backups');
const BACKUP_KEEP = 60;
const UPDATES_DIR = path.join(path.dirname(webDir), 'updates');
const UPDATE_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

// --- Version guard -----------------------------------------------------------
const VERSION_RE = /^[0-9A-Za-z.+-]{1,32}$/;
function readBuild() {
  try {
    return JSON.parse(fs.readFileSync(BUILD_FILE, 'utf8'));
  } catch {
    return null;
  }
}
function installedVersion() {
  return new Promise((resolve) => {
    execFile('/usr/bin/plutil', ['-extract', 'CFBundleShortVersionString', 'raw', '-o', '-', APP_PLIST], { timeout: 3000 }, (err, out) => {
      const v = String(out || '').trim();
      resolve(!err && VERSION_RE.test(v) ? v : null);
    });
  });
}
let guard = { at: 0, state: null, pending: null };
// { fork: 'active' | 'official', host, builtFor, commit, reason }
function forkState(maxAge = 30000) {
  if (guard.state && Date.now() - guard.at < maxAge) return Promise.resolve(guard.state);
  if (guard.pending) return guard.pending;
  guard.pending = installedVersion().then((host) => {
    const build = readBuild();
    const builtFor = typeof build?.tailremote === 'string' && VERSION_RE.test(build.tailremote) ? build.tailremote : null;
    let fork = 'active';
    let reason = null;
    if (!builtFor) reason = 'build-version-unknown';
    else if (!host) reason = 'host-version-unknown';
    else if (host !== builtFor) {
      fork = 'official';
      reason = 'version-mismatch';
    }
    const state = { fork, host, builtFor, commit: typeof build?.commit === 'string' ? build.commit : null, reason };
    if (guard.state?.fork !== fork || guard.state?.host !== host) {
      console.log(`fork ${fork}: TailRemote ${host || '?'}, fork built for ${builtFor || '?'}${reason ? ' (' + reason + ')' : ''}`);
    }
    guard = { at: Date.now(), state, pending: null };
    return state;
  });
  return guard.pending;
}
function noticeCss(state) {
  const text = `HKT 포크 기능이 꺼졌습니다. 설치된 TailRemote 버전(${state.host})이 포크를 맞춘 버전(${state.builtFor})과 달라 공식 뷰어로 보여 줍니다.`;
  return `
/* HKT side door: the fork is off because the installed TailRemote changed. */
body::after {
  content: "${text}";
  position: fixed;
  z-index: 2147483647;
  left: 50%;
  top: calc(env(safe-area-inset-top) + 72px);
  transform: translateX(-50%);
  width: max-content;
  max-width: min(90vw, 520px);
  padding: 10px 14px;
  border-radius: 12px;
  background: rgba(120, 53, 15, 0.94);
  color: #fff;
  font: 600 13px/1.45 -apple-system, system-ui, sans-serif;
  text-align: center;
  pointer-events: none;
  animation: hkt-fork-off 0.4s ease 15s forwards;
}
@keyframes hkt-fork-off { to { opacity: 0; visibility: hidden; } }
`;
}

// --- Daily backup of the shared layout --------------------------------------
function backupLayout() {
  let current;
  try {
    current = fs.readFileSync(LAYOUT_FILE);
  } catch {
    return null; // this Mac is not the store
  }
  try {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    const name = (f) => /^game-layout-\d{4}-\d{2}-\d{2}\.json$/.test(f);
    const files = fs.readdirSync(BACKUP_DIR).filter(name).sort();
    const last = files.at(-1);
    if (last && fs.readFileSync(path.join(BACKUP_DIR, last)).equals(current)) return last;
    const today = `game-layout-${new Date().toLocaleDateString('sv-SE')}.json`;
    const tmp = path.join(BACKUP_DIR, '.' + today + '.tmp');
    fs.writeFileSync(tmp, current);
    fs.renameSync(tmp, path.join(BACKUP_DIR, today));
    const all = fs.readdirSync(BACKUP_DIR).filter(name).sort();
    for (const old of all.slice(0, Math.max(0, all.length - BACKUP_KEEP))) fs.unlinkSync(path.join(BACKUP_DIR, old));
    console.log(`layout backup ${today}`);
    return today;
  } catch (err) {
    console.error('layout backup failed:', err.message);
    return null;
  }
}
setTimeout(backupLayout, 5000);
setInterval(backupLayout, 60 * 60 * 1000);

// Open windows and display bounds for the viewer's window mode.
let windowsCache = { at: 0, promise: null };
function listWindows() {
  const now = Date.now();
  if (windowsCache.promise && now - windowsCache.at < 300) return windowsCache.promise;
  windowsCache = {
    at: now,
    promise: new Promise((resolve) => {
      execFile(WINDOWS_TOOL, [], { timeout: 3000, maxBuffer: 4 << 20 }, (err, out) => {
        if (err) return resolve(null);
        try {
          resolve(JSON.parse(out));
        } catch {
          resolve(null);
        }
      });
    }),
  };
  return windowsCache.promise;
}
const layoutStore = process.env.HKT_LAYOUT_STORE || '/hkt/game-layout';
// Pages from any host on the same tailnet (…<tailnet>.ts.net) may read and
// write the shared game-mode layout.
const tailnetSuffix = publicHost.slice(publicHost.indexOf('.'));
const tailnetOrigin = new RegExp('^https://[a-z0-9-]+' + tailnetSuffix.replace(/[.]/g, '\\.') + '(:\\d+)?$', 'i');

function readLayout() {
  try {
    return JSON.parse(fs.readFileSync(LAYOUT_FILE, 'utf8'));
  } catch {
    return null;
  }
}
// A PUT carries `keys` (game-mode buttons), `pad` (joystick id -> key code),
// `pos` (control -> [x, y] screen fractions), `macros` (user-made buttons:
// key combos and saved sentences), `profiles` (more button layouts) or any
// mix; a missing field keeps the stored one. Top-level keys/pos are the first
// profile (P0); `profiles.P0` only carries its name.
const CODE_RE = /^[A-Za-z0-9]{1,24}$/;
const PAD_ID_RE = /^(b\d{1,2}|a\d[+-])$/;
const MACRO_ID_RE = /^M\d{1,3}$/;
const PROFILE_ID_RE = /^P\d{1,3}$/;
const MAX_KEYS = 200;
const MAX_MACROS = 60;
const MAX_PROFILES = 20;
const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const chars = (v) => [...v].length;
const isLabel = (v, min = 0) => typeof v === 'string' && chars(v) >= min && chars(v) <= 24;
const isInt = (v, max) => Number.isInteger(v) && v >= 0 && v <= max;
function cleanKeys(keys) {
  if (!Array.isArray(keys) || keys.length > MAX_KEYS || !keys.every((k) => typeof k === 'string' && CODE_RE.test(k))) return null;
  return [...new Set(keys)];
}
function cleanPos(pos) {
  if (!isObject(pos)) return null;
  const entries = Object.entries(pos);
  const fraction = (n) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1;
  if (entries.length > MAX_KEYS + 1 || !entries.every(([code, xy]) => CODE_RE.test(code) && Array.isArray(xy) && xy.length === 2 && xy.every(fraction))) return null;
  return Object.fromEntries(entries);
}
function cleanMacro(m) {
  if (!isObject(m) || !isLabel(m.label)) return null;
  if (m.kind === 'combo') {
    const steps = m.steps;
    if (!Array.isArray(steps) || steps.length < 1 || steps.length > 16 || !steps.every((k) => typeof k === 'string' && CODE_RE.test(k))) return null;
    if (!isInt(m.gap, 5000) || !isInt(m.hold, 2000)) return null;
    return { kind: 'combo', label: m.label, steps: [...steps], gap: m.gap, hold: m.hold };
  }
  if (m.kind === 'text') {
    if (typeof m.text !== 'string' || chars(m.text) < 1 || chars(m.text) > 500) return null;
    if (!['none', 'after', 'both'].includes(m.enter)) return null;
    return { kind: 'text', label: m.label, text: m.text, enter: m.enter };
  }
  return null;
}
function cleanMacros(macros) {
  if (!isObject(macros)) return null;
  const entries = Object.entries(macros);
  if (entries.length > MAX_MACROS) return null;
  const out = {};
  for (const [id, m] of entries) {
    const clean = MACRO_ID_RE.test(id) && cleanMacro(m);
    if (!clean) return null;
    out[id] = clean;
  }
  return out;
}
function cleanProfiles(profiles) {
  if (!isObject(profiles)) return null;
  const entries = Object.entries(profiles);
  if (entries.length > MAX_PROFILES) return null;
  const out = {};
  for (const [id, p] of entries) {
    if (!PROFILE_ID_RE.test(id) || !isObject(p) || !isLabel(p.name, 1)) return null;
    const item = { name: p.name };
    if (id !== 'P0') {
      item.keys = cleanKeys(p.keys ?? []);
      item.pos = cleanPos(p.pos ?? {});
      if (!item.keys || !item.pos) return null;
    }
    out[id] = item;
  }
  return out;
}
function writeLayout(body) {
  if (!isObject(body)) return null;
  const fields = ['keys', 'pad', 'pos', 'macros', 'profiles'].filter((f) => f in body);
  if (!fields.length) return null;
  const next = {};
  if ('keys' in body && !(next.keys = cleanKeys(body.keys))) return null;
  if ('pad' in body) {
    const pad = body.pad;
    if (!isObject(pad)) return null;
    const entries = Object.entries(pad);
    if (entries.length > 40 || !entries.every(([id, code]) => PAD_ID_RE.test(id) && typeof code === 'string' && CODE_RE.test(code))) return null;
    next.pad = Object.fromEntries(entries);
  }
  if ('pos' in body && !(next.pos = cleanPos(body.pos))) return null;
  if ('macros' in body && !(next.macros = cleanMacros(body.macros))) return null;
  if ('profiles' in body && !(next.profiles = cleanProfiles(body.profiles))) return null;
  const previous = readLayout() || {};
  const layout = { keys: null, pad: null, pos: null, macros: null, profiles: null };
  for (const f of Object.keys(layout)) layout[f] = f in next ? next[f] : previous[f] ?? null;
  layout.rev = (previous.rev || 0) + 1;
  layout.updatedAt = new Date().toISOString();
  const tmp = LAYOUT_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(layout));
  fs.renameSync(tmp, LAYOUT_FILE);
  return layout;
}
function corsHeaders(req) {
  const origin = req.headers.origin;
  if (!origin || !tailnetOrigin.test(origin)) return {};
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'GET, PUT, OPTIONS',
    'access-control-allow-headers': 'content-type',
    'access-control-max-age': '600',
    vary: 'Origin',
  };
}

// Current / select keyboard input source, so the viewer can type Hangul as
// real 2-set key presses through the Korean IME (works in fields that refuse
// paste). A long-lived Carbon helper ("inputsource serve") answers one line
// per command; it runs in this GUI-session LaunchAgent.
let helper = null;
function startHelper() {
  const child = spawn(INPUT_SOURCE_TOOL, ['serve'], { stdio: ['pipe', 'pipe', 'ignore'] });
  const state = { child, waiting: [], buffer: '' };
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (chunk) => {
    state.buffer += chunk;
    let nl;
    while ((nl = state.buffer.indexOf('\n')) >= 0) {
      const line = state.buffer.slice(0, nl).trim();
      state.buffer = state.buffer.slice(nl + 1);
      state.waiting.shift()?.(line);
    }
  });
  const fail = () => {
    if (helper === state) helper = null;
    for (const done of state.waiting.splice(0)) done(null);
  };
  child.on('exit', fail);
  child.on('error', fail);
  return state;
}
function inputSource(args) {
  return new Promise((resolve) => {
    if (!helper) helper = startHelper();
    const state = helper;
    const timer = setTimeout(() => {
      state.child.kill();
      resolve({ ok: false, out: 'timeout' });
    }, 3000);
    state.waiting.push((line) => {
      clearTimeout(timer);
      if (line === null) return resolve({ ok: false, out: 'helper exited' });
      resolve({ ok: args[0] === 'select' ? line === 'ok' : Boolean(line), out: line });
    });
    state.child.stdin.write((args[0] === 'select' ? 'select ' + args[1] : 'get') + '\n');
  });
}
function readJson(req, limit = 16384) {
  return new Promise((resolve) => {
    let body = '';
    req.on('data', (c) => {
      body += c;
      if (body.length > limit) req.destroy();
    });
    req.on('end', () => {
      try { resolve(JSON.parse(body)); } catch { resolve(null); }
    });
  });
}
function sendJson(res, status, value, extra = {}) {
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', ...extra });
  res.end(JSON.stringify(value));
}

// Name of the frontmost app, so the viewer can switch Hangul to clipboard
// paste only while a game such as MapleStory is in front. Cached briefly.
let front = { app: '', at: 0, pending: null };
function frontApp() {
  if (Date.now() - front.at < 400) return Promise.resolve(front.app);
  if (front.pending) return front.pending;
  front.pending = new Promise((resolve) => {
    execFile('/usr/bin/lsappinfo', ['front'], { timeout: 1500 }, (err, asn) => {
      if (err || !asn.trim()) return resolve('');
      execFile('/usr/bin/lsappinfo', ['info', '-only', 'name', asn.trim()], { timeout: 1500 }, (err2, out) => {
        // macOS 26 prints "LSDisplayName"="App"; macOS 27 prints "App" ASN:...
        const text = err2 ? '' : out;
        const m = /"LSDisplayName"\s*=\s*"([^"]*)"/.exec(text) || /"([^"]+)"/.exec(text.split('\n')[0] || '');
        resolve(m ? m[1] : '');
      });
    });
  }).then((app) => {
    front = { app, at: Date.now(), pending: null };
    return app;
  });
  return front.pending;
}

const server = http.createServer((req, res) => {
  const pathname = (req.url || '/').split('?')[0];
  if (pathname === '/hkt/front' && req.method === 'GET') {
    frontApp().then((app) => {
      const body = JSON.stringify({ app });
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(body);
    });
    return;
  }
  if (pathname === '/hkt/health' && req.method === 'GET') {
    forkState(0).then((state) => {
      const latest = (() => {
        try {
          return fs.readdirSync(BACKUP_DIR).filter((f) => f.startsWith('game-layout-')).sort().at(-1) || null;
        } catch {
          return null;
        }
      })();
      sendJson(res, state.fork === 'active' ? 200 : 503, { ...state, layoutBackup: latest });
    });
    return;
  }
  if (pathname.startsWith('/hkt/updates/') && (req.method === 'GET' || req.method === 'HEAD')) {
    const name = decodeURIComponent(pathname.slice('/hkt/updates/'.length));
    if (!UPDATE_NAME_RE.test(name)) return sendJson(res, 404, { error: 'not found' });
    const file = path.join(UPDATES_DIR, name);
    fs.stat(file, (err, st) => {
      if (err || !st.isFile()) return sendJson(res, 404, { error: 'not found' });
      const type = name.endsWith('.json') ? 'application/json' : 'application/octet-stream';
      res.writeHead(200, { 'content-type': type, 'content-length': st.size, 'cache-control': 'no-store' });
      if (req.method === 'HEAD') return res.end();
      fs.createReadStream(file).pipe(res);
    });
    return;
  }
  if (pathname === '/hkt-config.json' && req.method === 'GET') {
    return sendJson(res, 200, { layoutStore });
  }
  if (pathname === '/hkt/game-layout') {
    const cors = corsHeaders(req);
    const allowed = !req.headers.origin || req.headers.origin === `https://${req.headers.host}` || cors['access-control-allow-origin'];
    if (req.method === 'OPTIONS') {
      res.writeHead(allowed ? 204 : 403, cors);
      return res.end();
    }
    if (req.method === 'GET') return sendJson(res, 200, readLayout() || { keys: null, pad: null, pos: null, macros: null, profiles: null, rev: 0 }, cors);
    if (req.method === 'PUT') {
      // A write: only pages served from this tailnet.
      if (!req.headers.origin || !allowed) return sendJson(res, 403, { error: 'origin' });
      readJson(req, 262144).then((body) => {
        const saved = writeLayout(body);
        sendJson(res, saved ? 200 : 400, saved || { error: 'layout' }, cors);
      });
      return;
    }
  }
  if (pathname === '/hkt/windows' && req.method === 'GET') {
    listWindows().then((data) => sendJson(res, data ? 200 : 500, data || { error: 'windows' }));
    return;
  }
  if (pathname === '/hkt/windows/focus' && req.method === 'POST') {
    if (req.headers.origin !== `https://${req.headers.host}`) return sendJson(res, 403, { error: 'origin' });
    readJson(req).then((body) => {
      const pid = Number(body?.pid);
      const id = Number(body?.id);
      if (!Number.isInteger(pid) || !Number.isInteger(id) || pid <= 0 || id <= 0) return sendJson(res, 400, { error: 'window' });
      execFile(WINDOWS_TOOL, ['focus', String(pid), String(id)], { timeout: 3000 }, (err, out) => {
        windowsCache = { at: 0, promise: null };
        sendJson(res, err ? 500 : 200, { result: String(out || '').trim() });
      });
    });
    return;
  }
  if (pathname === '/hkt/input-source') {
    if (req.method === 'GET') {
      inputSource([]).then((r) => sendJson(res, r.ok ? 200 : 500, { id: r.ok ? r.out : '' }));
      return;
    }
    if (req.method === 'POST') {
      // A state change: accept only this side door's own pages.
      if (req.headers.origin !== `https://${req.headers.host}`) return sendJson(res, 403, { error: 'origin' });
      readJson(req).then((body) => {
        const id = body && typeof body.id === 'string' ? body.id : '';
        if (!/^[A-Za-z0-9._-]{3,128}$/.test(id)) return sendJson(res, 400, { error: 'id' });
        inputSource(['select', id]).then((r) => sendJson(res, r.ok ? 200 : 409, { ok: r.ok, result: r.out }));
      });
      return;
    }
  }
  const mime = OVERRIDES[pathname];
  if (mime && (req.method === 'GET' || req.method === 'HEAD')) {
    forkState().then((state) => {
      if (state.fork === 'active') return serveFork(req, res, pathname, mime);
      if (pathname === '/style.css' && req.method === 'GET') return forwardWithNotice(req, res, state);
      return forward(req, res);
    });
    return;
  }
  forward(req, res);
});
function serveFork(req, res, pathname, mime) {
  fs.readFile(path.join(webDir, pathname.slice(1)), (err, body) => {
    if (err) {
      res.writeHead(500, { 'content-type': 'text/plain' });
      res.end('fork asset missing');
      return;
    }
    res.writeHead(200, {
      'content-type': `${mime}; charset=utf-8`,
      'content-length': body.length,
      'cache-control': 'no-cache',
      'x-hkt-fork': '1',
    });
    res.end(req.method === 'HEAD' ? undefined : body);
  });
}
function hostHeaders(req) {
  const headers = { ...req.headers, host: hostAuthority };
  // Only translate this side door's own origin. Any other Origin reaches the
  // host unchanged, so its cross-site request check still rejects it.
  const ownOrigin = `https://${req.headers.host}`;
  if (headers.origin === ownOrigin) headers.origin = hostOrigin;
  if (headers.referer?.startsWith(ownOrigin + '/')) headers.referer = hostOrigin + headers.referer.slice(ownOrigin.length);
  return headers;
}
// The official style.css with the "fork is off" notice appended.
function forwardWithNotice(req, res, state) {
  const headers = hostHeaders(req);
  delete headers['accept-encoding'];
  delete headers['if-none-match'];
  delete headers['if-modified-since'];
  const upstream = http.request({ host: '127.0.0.1', port: trPort, method: 'GET', path: req.url, headers }, (up) => {
    const chunks = [];
    up.on('data', (c) => chunks.push(c));
    up.on('end', () => {
      let body = Buffer.concat(chunks);
      if (up.statusCode === 200) body = Buffer.concat([body, Buffer.from(noticeCss(state))]);
      res.writeHead(up.statusCode || 502, {
        'content-type': up.headers['content-type'] || 'text/css; charset=utf-8',
        'content-length': body.length,
        'cache-control': 'no-cache',
        'x-hkt-fork': 'off',
      });
      res.end(body);
    });
  });
  upstream.on('error', (err) => {
    if (!res.headersSent) res.writeHead(502, { 'content-type': 'text/plain' });
    res.end('TailRemote host unavailable: ' + err.code);
  });
  upstream.end();
}
function forward(req, res) {
  const headers = hostHeaders(req);
  const upstream = http.request(
    { host: '127.0.0.1', port: trPort, method: req.method, path: req.url, headers },
    (up) => {
      const outHeaders = { ...up.headers };
      if (typeof outHeaders.location === 'string') {
        outHeaders.location = outHeaders.location.replace(hostOrigin, `https://${req.headers.host}`);
      }
      res.writeHead(up.statusCode || 502, outHeaders);
      up.pipe(res);
    },
  );
  upstream.on('error', (err) => {
    if (!res.headersSent) res.writeHead(502, { 'content-type': 'text/plain' });
    res.end('TailRemote host unavailable: ' + err.code);
  });
  req.pipe(upstream);
}
server.keepAliveTimeout = 65000;
server.listen(listenPort, '127.0.0.1', () => {
  console.log(`hkt proxy :${listenPort} -> 127.0.0.1:${trPort} as ${hostAuthority}, assets ${webDir}`);
});
