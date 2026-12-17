// HKT fork viewer for macOS hosts without touching the signed app bundle.
//
// Tailscale Serve :7444 -> this proxy (127.0.0.1:17582). It serves the fork's
// app.js and style.css from WEB_DIR and forwards every other request to the
// TailRemote host (127.0.0.1:17581). The host only accepts requests whose
// Host/Origin match its own :7443 Serve URL, so those headers are rewritten.
// Tailscale's X-Forwarded-For and identity headers pass through unchanged.
//
// Env: TR_PUBLIC_HOST (e.g. mac-studio.tail29b79c.ts.net), WEB_DIR,
//      LISTEN_PORT (17582), TR_PORT (17581), TR_SERVE_PORT (7443).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';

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
  const mime = OVERRIDES[pathname];
  if (mime && (req.method === 'GET' || req.method === 'HEAD')) {
    const file = path.join(webDir, pathname.slice(1));
    fs.readFile(file, (err, body) => {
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
    return;
  }
  const headers = { ...req.headers, host: hostAuthority };
  // Only translate this side door's own origin. Any other Origin reaches the
  // host unchanged, so its cross-site request check still rejects it.
  const ownOrigin = `https://${req.headers.host}`;
  if (headers.origin === ownOrigin) headers.origin = hostOrigin;
  if (headers.referer?.startsWith(ownOrigin + '/')) headers.referer = hostOrigin + headers.referer.slice(ownOrigin.length);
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
});
server.keepAliveTimeout = 65000;
server.listen(listenPort, '127.0.0.1', () => {
  console.log(`hkt proxy :${listenPort} -> 127.0.0.1:${trPort} as ${hostAuthority}, assets ${webDir}`);
});
