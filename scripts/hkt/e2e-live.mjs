// Usage: node e2e-live.mjs https://<host>.ts.net:7443 <screenshot-dir>  (needs playwright + Chrome)
// E2E check of the HKT fork viewer against a live TailRemote host.
// Input frames and clipboard writes are captured and NOT forwarded, so the
// remote machine receives no keys, clicks or clipboard changes.
import { chromium } from 'playwright';
import fs from 'node:fs';

const url = process.argv[2];
const out = process.argv[3];
const log = (...a) => console.error(new Date().toISOString().slice(11, 23), ...a);
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, status: ok ? 'passed' : 'failed', detail });
  log(ok ? 'PASS' : 'FAIL', name, detail);
};

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  locale: 'ko-KR',
  userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-S901N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36',
});
await context.addInitScript(() => {
  // Fake joystick (W3C standard layout) driven by the test.
  const padState = { connected: false, buttons: new Set(), axes: [0, 0, 0, 0] };
  padState.axes = [0, 0, 0, 0];
  const snapshot = () => ({
    id: 'Test Pad (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', index: 0, connected: true, mapping: 'standard', timestamp: performance.now(),
    axes: [...padState.axes],
    buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: padState.buttons.has(i), touched: padState.buttons.has(i), value: padState.buttons.has(i) ? 1 : 0 })),
  });
  Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [padState.connected ? snapshot() : null, null, null, null] });
  window.__pad = {
    connect() {
      padState.connected = true;
      const e = new Event('gamepadconnected');
      Object.defineProperty(e, 'gamepad', { value: snapshot() });
      window.dispatchEvent(e);
    },
    disconnect() {
      padState.connected = false;
      const e = new Event('gamepaddisconnected');
      Object.defineProperty(e, 'gamepad', { value: snapshot() });
      window.dispatchEvent(e);
    },
    set(buttons = [], axes = [0, 0, 0, 0]) {
      padState.buttons = new Set(buttons);
      padState.axes = axes;
    },
  };
  window.__hkt = [];
  const orig = RTCDataChannel.prototype.send;
  const dec = new TextDecoder();
  RTCDataChannel.prototype.send = function (data) {
    const t = performance.now();
    let rec = null;
    if (typeof data === 'string') {
      try {
        const j = JSON.parse(data);
        if (['key', 'text', 'pointer', 'wheel', 'magnify', 'sas'].includes(j.type)) rec = { kind: 'json', ...j };
      } catch {}
    } else {
      const u8 = data instanceof ArrayBuffer ? new Uint8Array(data) : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
      const op = u8[0];
      if (op >= 1 && op <= 6) {
        rec = { kind: 'bin', op };
        if (op === 5 || op === 6) {
          rec.action = op === 5 ? 'down' : 'up';
          rec.code = dec.decode(u8.slice(4, 4 + u8[3]));
          rec.mods = u8[1];
        }
        if (op === 1) {
          const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
          rec.x = dv.getUint16(2, true);
          rec.y = dv.getUint16(4, true);
        }
        if (op === 4 && u8.byteLength === 15) {
          const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
          rec.dx = dv.getFloat32(7, true);
          rec.dy = dv.getFloat32(11, true);
        }
      }
    }
    if (rec) {
      rec.t = t;
      window.__hkt.push(rec);
      return;
    }
    return orig.call(this, data);
  };
});
const page = await context.newPage();
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e)));
const clipboardPosts = [];
await page.route('**/api/clipboard', async (route) => {
  if (route.request().method() === 'POST') {
    clipboardPosts.push(route.request().postDataJSON());
    await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  } else {
    await route.continue();
  }
});
// Input source switching is answered here (never forwarded) so the remote Mac
// keeps its input source. Support is taken from the real GET.
const sourceSelects = [];
let sourceSupported = null;
let keyText = false;
let fakeSource = 'com.apple.keylayout.ABC';
await page.route('**/hkt/input-source', async (route) => {
  if (sourceSupported === null) {
    const real = await route.fetch({ method: 'GET', headers: {} }).catch(() => null);
    sourceSupported = Boolean(real && real.ok());
    if (sourceSupported) keyText = (await real.json()).keyText === true;
  }
  if (!sourceSupported) return route.fulfill({ status: 404, body: 'not found' });
  if (route.request().method() === 'POST') {
    const id = route.request().postDataJSON().id;
    sourceSelects.push(id);
    fakeSource = id;
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true }) });
  }
  return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: fakeSource, keyText }) });
});
const cdp = await context.newCDPSession(page);
const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Stores answer maps in any key order (the macOS app's JSON does not keep
// insertion order), so compare maps by content.
const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x)
  ? Object.fromEntries(Object.keys(x).sort().map((key) => [key, x[key]])) : x));
const center = (sel) => page.evaluate((s) => {
  const r = document.querySelector(s).getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}, sel);
const frames = () => page.evaluate(() => window.__hkt.splice(0));
const keyFrames = (fs) => fs.filter((f) => f.code || f.type === 'key').map((f) => ({ a: f.action, c: f.code, m: f.mods ?? f.modifiers, t: Math.round(f.t) }));
const shot = (name) => page.screenshot({ path: `${out}/hkt-${name}.png` });

log('[1/8] open viewer', url);
await page.goto(url, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => {
  const v = document.querySelector('video');
  return v && v.videoWidth > 0 && v.currentTime > 0.3;
}, null, { timeout: 30000 });
await sleep(800);
const hostPlatform = await page.evaluate(() => fetch('/api/status').then((r) => r.json()).then((d) => d.platform));
const pasteMod = hostPlatform === 'macos' ? 'MetaLeft' : 'ControlLeft';
log('  host platform', hostPlatform);
check('viewer connects with fork web', true, await page.evaluate(() => {
  const v = document.querySelector('video');
  return v.videoWidth + 'x' + v.videoHeight;
}));
check('move button visible on touch viewer', await page.isVisible('#hktMoveButton'));
await shot('1-dock');
await frames();

log('[2/8] game mode chord: hold ArrowRight, tap Alt with a second finger');
await page.tap('#hktMoveButton');
await sleep(300);
check('move pad opens', await page.isVisible('#hktMovePad .hktPadCross'));
const right = await center('#hktMovePad [data-dir="ArrowRight"]');
const alt = await center('#hktMovePad .hktPadAlt');
await touch('touchStart', [{ x: right.x, y: right.y, id: 1 }]);
await sleep(150);
await touch('touchStart', [{ x: right.x, y: right.y, id: 1 }, { x: alt.x, y: alt.y, id: 2 }]);
await shot('2-movepad-held');
await sleep(250);
await touch('touchEnd', []);
await sleep(200);
const chord = keyFrames(await frames());
log('  frames', JSON.stringify(chord));
const seq = chord.map((k) => k.a + ':' + k.c);
check('two-finger chord: arrow down, Alt down (with Alt flag), both released', seq.slice(0, 2).join(' ') === 'down:ArrowRight down:AltLeft' && chord[1].m === 4 && seq.includes('up:ArrowRight') && seq.includes('up:AltLeft') && seq.length === 4, seq.join(' '));
await touch('touchStart', [{ x: alt.x, y: alt.y, id: 4 }]);
await sleep(5);
await touch('touchEnd', []);
await sleep(200);
const tap = keyFrames(await frames());
const altDown = tap.find((k) => k.a === 'down' && k.c === 'AltLeft');
const altUp = tap.find((k) => k.a === 'up' && k.c === 'AltLeft');
check('short Alt tap held at least 60 ms', altDown && altUp && altUp.t - altDown.t >= 58, altDown && altUp ? `${altUp.t - altDown.t} ms` : JSON.stringify(tap));
const arrowDown = chord.find((k) => k.c === 'ArrowRight' && k.a === 'down');
const arrowUp = chord.find((k) => k.c === 'ArrowRight' && k.a === 'up');
check('arrow stays down while finger holds', arrowDown && arrowUp && arrowUp.t - arrowDown.t >= 300, arrowDown && arrowUp ? `${arrowUp.t - arrowDown.t} ms` : 'missing');
await page.tap('#hktMovePad .hktPadClose');
await sleep(200);
check('move pad closes', !(await page.isVisible('#hktMovePad .hktPadCross')));

log('[2b/8] game mode: edit buttons, shared with another device');
const storeUrl = await page.evaluate(() => fetch('/hkt-config.json', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((c) => (c?.layoutStore ? new URL(c.layoutStore, location.href).href : null)).catch(() => null));
const readAll = () => page.evaluate((u) => fetch(u, { cache: 'no-store' }).then((r) => r.json()), storeUrl);
const readStore = () => readAll().then((d) => d.keys);
const readPos = () => readAll().then((d) => d.pos || {});
const putStore = (body) => page.evaluate(([u, b]) => fetch(u, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then((r) => r.ok), [storeUrl, body]);
check('this link knows the shared layout store', Boolean(storeUrl), storeUrl || 'no /hkt-config.json');
if (storeUrl) {
  // The checks below need a known layout: at most 12 buttons (Alt first, no
  // Z), all in their default places. Keep a copy of the real layout on disk
  // (the deploy script puts it back if this run dies) and restore it at the end.
  const real = await readAll();
  fs.writeFileSync(`${out}/store-before.json`, JSON.stringify({ keys: real.keys, pad: real.pad, pos: real.pos || {}, macros: real.macros ?? null, profiles: real.profiles ?? null }));
  log('  store', storeUrl, 'real keys', JSON.stringify(real.keys), 'pos', JSON.stringify(real.pos));
  const original = ['AltLeft', ...(real.keys || []).filter((k) => k !== 'AltLeft' && k !== 'KeyZ')].slice(0, 12);
  const originalPos = {};
  await putStore({ keys: original, pos: {} });
  await page.tap('#hktMoveButton');
  await sleep(400);
  await page.tap('#hktMovePad .hktPadEdit');
  await sleep(200);
  await frames();
  const up = await center('#hktMovePad [data-dir="ArrowUp"]');
  await page.touchscreen.tap(up.x, up.y);
  await sleep(150);
  check('editing: arrows send nothing', keyFrames(await frames()).length === 0);
  check('editing: + button shown in the tool row', await page.isVisible('#hktMovePad .hktPadTools .hktPadAdd'));
  const toolFit = await page.evaluate(() => {
    const tools = [...document.querySelectorAll('#hktMovePad .hktPadTools > button')].filter((n) => !n.hidden).map((n) => n.getBoundingClientRect());
    return { inGroup: Boolean(document.querySelector('#hktMovePad .hktPadActions .hktPadAdd')), fit: tools.every((r) => r.left >= 0 && r.right <= innerWidth + 0.5), n: tools.length };
  });
  check('the bottom-left group holds no + (corner is free once buttons are out); every tool fits on screen', !toolFit.inGroup && toolFit.fit, JSON.stringify(toolFit));
  await page.tap('#hktMovePad .hktPadAdd');
  await sleep(200);
  check('picker opens', await page.isVisible('#hktKeyPicker'));
  const already = (original || []).includes('KeyZ');
  if (!already) await page.tap('#hktKeyPicker [data-code="KeyZ"]');
  await sleep(600);
  await shot('2b-picker');
  await page.tap('#hktKeyPicker .hktPickDone');
  await sleep(150);
  await shot('2b-editing');
  const stored = await readStore();
  check('added Z is saved to the shared store', stored?.includes('KeyZ'), JSON.stringify(stored));
  const altSeen = await page.evaluate(() => { const r = document.querySelector('#hktMovePad .hktPadAlt').getBoundingClientRect(); return { t: Math.round(r.top), b: Math.round(r.bottom), h: innerHeight }; });
  check('the first group buttons (Alt) are on screen even when the group has to scroll', altSeen.t >= 0 && altSeen.b <= altSeen.h, JSON.stringify(altSeen));
  // Another device: fresh browser storage, no stream (POSTs blocked).
  const other = await browser.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, locale: 'ko-KR', userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' });
  await other.route('**/api/**', (route) => (route.request().method() === 'GET' ? route.continue() : route.abort()));
  const page2 = await other.newPage();
  await page2.goto(url, { waitUntil: 'domcontentloaded' });
  await page2.waitForSelector('#hktMoveButton', { state: 'attached', timeout: 15000 });
  await page2.evaluate(() => document.getElementById('hktMoveButton').click());
  await page2.waitForSelector('#hktMovePad .hktPadAction[data-code="KeyZ"]', { state: 'attached', timeout: 5000 }).catch(() => {});
  const otherKeys = await page2.evaluate(() => [...document.querySelectorAll('#hktMovePad .hktPadAction')].map((b) => b.dataset.code));
  check('another device shows the same game buttons', [...otherKeys].sort().join() === [...stored].sort().join(), otherKeys.join());
  await other.close();
  const domOrder = () => page.evaluate(() => [...document.querySelectorAll('#hktMovePad .hktPadAction')].map((b) => b.dataset.code));
  const tapRemove = async (code) => {
    const p = await center(`#hktMovePad .hktPadAction[data-code="${code}"] .hktPadRemove`);
    await page.touchscreen.tap(p.x, p.y);
    await sleep(700);
  };
  const drag = async (from, to, id, name) => {
    await touch('touchStart', [{ x: from.x, y: from.y, id }]);
    for (let i = 1; i <= 12; i++) {
      await touch('touchMove', [{ x: from.x + ((to.x - from.x) * i) / 12, y: from.y + ((to.y - from.y) * i) / 12, id }]);
      await sleep(16);
      if (i === 8 && name) await shot(name);
    }
    await touch('touchEnd', []);
    await sleep(900);
  };
  const vp = page.viewportSize();
  const near = (a, b, tol = 0.03) => Array.isArray(a) && Math.abs(a[0] - b[0]) <= tol && Math.abs(a[1] - b[1]) <= tol;
  const placedFraction = (sel) => page.evaluate((s) => {
    const n = document.querySelector(s);
    const r = n.getBoundingClientRect();
    return { placed: n.classList.contains('hktPlaced'), inGroup: Boolean(n.closest('.hktPadActions')), f: [(r.left + r.width / 2) / innerWidth, (r.top + r.height / 2) / innerHeight] };
  }, sel);
  if (!already) {
    const withZ = await readStore();
    // Drag Z out of the bottom-left group to the upper middle of the screen.
    const zTarget = [0.5, 0.42];
    await drag(await center('#hktMovePad .hktPadAction[data-code="KeyZ"]'), { x: vp.width * zTarget[0], y: vp.height * zTarget[1] }, 7, '2b-dragging');
    const zNow = await placedFraction('#hktMovePad .hktPadAction[data-code="KeyZ"]');
    const posZ = await readPos();
    check('Z can be dragged anywhere: it stays where it was dropped', zNow.placed && !zNow.inGroup && near(zNow.f, zTarget), JSON.stringify(zNow));
    check('Z spot is saved to the shared store as a screen fraction, keys unchanged', near(posZ.KeyZ, zTarget) && (await readStore()).join() === withZ.join(), JSON.stringify(posZ));
    // Drag the arrow cross up from its bottom-right corner to a spot that is
    // free in portrait and landscape alike (elsewhere it would move aside).
    const crossTarget = [0.75, 0.62];
    await drag(await center('#hktMovePad [data-dir="ArrowUp"]'), { x: vp.width * crossTarget[0], y: vp.height * crossTarget[1] - 62 }, 8);
    const crossNow = await placedFraction('#hktMovePad .hktPadCross');
    const posCross = await readPos();
    check('the arrow cross moves as one piece in edit mode', crossNow.placed && crossNow.f[0] > 0.6 && Math.abs(crossNow.f[1] - crossTarget[1]) < 0.03 && near(posCross.cross, crossNow.f, 0.01), JSON.stringify({ crossNow, cross: posCross.cross }));
    check('dragging in edit mode sends no keys', keyFrames(await frames()).length === 0);
    // Drop near the edge: the button stays fully on screen.
    await drag(await center('#hktMovePad .hktPadAlt'), { x: vp.width - 2, y: 2 }, 9);
    const altRect = await page.evaluate(() => { const r = document.querySelector('#hktMovePad .hktPadAlt').getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; });
    check('a button dropped at the screen edge stays fully on screen', altRect.l >= 0 && altRect.t >= 0 && altRect.r <= vp.width + 0.5 && altRect.b <= vp.height + 0.5, JSON.stringify(altRect));
    const rectsOf = (pg) => pg.evaluate(() => {
      const box = (n) => { const r = n.getBoundingClientRect(); return { name: n.dataset.code || n.className, l: r.left, t: r.top, r: r.right, b: r.bottom }; };
      const nodes = [...document.querySelectorAll('#hktMovePad .hktPadAction, #hktMovePad .hktPadCross')];
      const tools = [...document.querySelectorAll('#hktMovePad .hktPadTools > button')].filter((n) => !n.hidden);
      return { controls: nodes.map(box), tools: tools.map(box) };
    });
    const hitPairs = ({ controls, tools }) => {
      const all = [...controls, ...tools];
      const out = [];
      for (let i = 0; i < controls.length; i++) for (let j = i + 1; j < all.length; j++) {
        const a = all[i], b = all[j];
        if (a.l < b.r - 0.5 && a.r > b.l + 0.5 && a.t < b.b - 0.5 && a.b > b.t + 0.5) out.push(a.name + '×' + b.name);
      }
      return out;
    };
    // Magnet: drop Alt 10px short of touching Z's right side, 6px low.
    const zBox = await page.evaluate(() => { const r = document.querySelector('#hktMovePad .hktPadAction[data-code="KeyZ"]').getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; });
    await drag(await center('#hktMovePad .hktPadAlt'), { x: zBox.r + 8 + 32 + 10, y: (zBox.t + zBox.b) / 2 + 6 }, 13);
    const altSnap = await page.evaluate(() => { const r = document.querySelector('#hktMovePad .hktPadAlt').getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; });
    check('magnet: Alt dropped near Z sticks to its side, lined up', Math.abs(altSnap.l - zBox.r - 8) < 1.5 && Math.abs(altSnap.t - zBox.t) < 1.5, JSON.stringify({ zBox, altSnap }));
    // No overlap: drop Alt right on top of Z; Alt moves aside, Z stays.
    const zMid = await center('#hktMovePad .hktPadAction[data-code="KeyZ"]');
    await drag(await center('#hktMovePad .hktPadAlt'), { x: zMid.x - 6, y: zMid.y + 4 }, 14, '2b-dragging-onto');
    const afterOnto = await rectsOf(page);
    const zStill = await page.evaluate(() => { const r = document.querySelector('#hktMovePad .hktPadAction[data-code="KeyZ"]').getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; });
    check('a button dropped on another one moves aside; nothing overlaps', hitPairs(afterOnto).length === 0 && Math.abs(zStill.l - zBox.l) < 1 && Math.abs(zStill.t - zBox.t) < 1, JSON.stringify(hitPairs(afterOnto)));
    check('no controls overlap each other or the tools on this phone', hitPairs(await rectsOf(page)).length === 0, JSON.stringify(hitPairs(await rectsOf(page))));
    await shot('2b-placed');
    // The window-view badge ("MapleStory ×") sits at the top; the game-mode
    // tools move below it so both can be tapped. Shown by hand (no window
    // list on every host); removed again right after.
    const badge = await page.evaluate(async () => {
      const b = document.getElementById('hktWindowBadge');
      const name = Object.assign(document.createElement('span'), { className: 'hktWindowName', textContent: 'MapleStory' });
      const x = Object.assign(document.createElement('button'), { className: 'hktWindowExit', textContent: '×', type: 'button' });
      b.replaceChildren(name, x);
      b.hidden = false;
      await new Promise((r) => setTimeout(r, 150));
      return true;
    });
    await shot('2b-window-badge');
    const badgeRes = await page.evaluate(() => {
      const b = document.getElementById('hktWindowBadge');
      const br = b.getBoundingClientRect();
      const tools = [...document.querySelectorAll('#hktMovePad .hktPadTools > button')].filter((n) => !n.hidden);
      const tappable = tools.map((t) => { const r = t.getBoundingClientRect(); return t.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); });
      const xr = b.querySelector('.hktWindowExit').getBoundingClientRect();
      const exitTappable = b.querySelector('.hktWindowExit').contains(document.elementFromPoint(xr.left + xr.width / 2, xr.top + xr.height / 2));
      const placedOver = [...document.querySelectorAll('#hktMovePad .hktPlaced')].filter((n) => { const r = n.getBoundingClientRect(); return r.left < br.right && r.right > br.left && r.top < br.bottom && r.bottom > br.top; }).length;
      b.hidden = true;
      b.replaceChildren();
      return { tappable, exitTappable, placedOver };
    }).catch((e) => ({ error: String(e) }));
    check('with the window-view badge shown, every game-mode tool and the badge × can be tapped, and no placed button covers the badge', Boolean(badge) && badgeRes.tappable?.every(Boolean) && badgeRes.exitTappable && badgeRes.placedOver === 0, JSON.stringify(badgeRes));
    // Another device with a landscape screen shows the same relative spots.
    const other2 = await browser.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, locale: 'ko-KR', userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' });
    await other2.route('**/api/**', (route) => (route.request().method() === 'GET' ? route.continue() : route.abort()));
    const page3 = await other2.newPage();
    await page3.goto(url, { waitUntil: 'domcontentloaded' });
    await page3.waitForSelector('#hktMoveButton', { state: 'attached', timeout: 15000 });
    await page3.evaluate(() => document.getElementById('hktMoveButton').click());
    await page3.waitForSelector('#hktMovePad .hktPadAction.hktPlaced[data-code="KeyZ"]', { state: 'attached', timeout: 5000 }).catch(() => {});
    const z3 = await page3.evaluate(() => { const n = document.querySelector('#hktMovePad .hktPadAction[data-code="KeyZ"]'); const r = n.getBoundingClientRect(); return { placed: n.classList.contains('hktPlaced'), f: [(r.left + r.width / 2) / innerWidth, (r.top + r.height / 2) / innerHeight] }; });
    await page3.screenshot({ path: `${out}/hkt-2b-placed-landscape.png` });
    check('a landscape phone shows Z in the same relative spot', z3.placed && near(z3.f, posZ.KeyZ), JSON.stringify(z3));
    // Saved spots are kept as placed (buttons may sit close on a smaller
    // screen); only the tools must stay clear.
    const land = await rectsOf(page3);
    const landHits = hitPairs({ controls: land.tools, tools: land.controls.filter((c) => c.name !== 'hktPadAdd') });
    check('on the landscape phone no placed control covers the game-mode tools', landHits.length === 0, JSON.stringify(landHits));
    await other2.close();
    // Outside edit mode the moved cross still sends arrows.
    await page.tap('#hktMovePad .hktPadEdit');
    await sleep(200);
    await frames();
    const upMoved = await center('#hktMovePad [data-dir="ArrowUp"]');
    await touch('touchStart', [{ x: upMoved.x, y: upMoved.y, id: 10 }]);
    await sleep(120);
    await touch('touchEnd', []);
    await sleep(200);
    const upSeq = keyFrames(await frames()).map((k) => k.a + ':' + k.c);
    check('the moved cross still sends arrow keys when not editing', upSeq.join(' ') === 'down:ArrowUp up:ArrowUp', upSeq.join(' '));
    const zPlay = await center('#hktMovePad .hktPadAction[data-code="KeyZ"]');
    await touch('touchStart', [{ x: zPlay.x, y: zPlay.y, id: 11 }]);
    await sleep(120);
    await touch('touchEnd', []);
    await sleep(200);
    const zSeq = keyFrames(await frames()).map((k) => k.a + ':' + k.c);
    check('the moved Z button still holds Z when not editing', zSeq.join(' ') === 'down:KeyZ up:KeyZ', zSeq.join(' '));
    await page.tap('#hktMovePad .hktPadEdit');
    await sleep(300);
    const zc = await center('#hktMovePad .hktPadAction[data-code="KeyZ"] .hktPadLabel');
    await page.touchscreen.tap(zc.x, zc.y);
    await sleep(500);
    check('tapping a button body in edit mode does not remove it', (await readStore())?.includes('KeyZ'));
    check('undo button is enabled after a change', await page.isEnabled('#hktMovePad .hktPadUndo'));
    // Reset spots: everything back to its default place, one undo brings it back.
    const beforeReset = await readPos();
    check('reset-spots button is shown in edit mode', await page.isVisible('#hktMovePad .hktPadReset') && await page.isEnabled('#hktMovePad .hktPadReset'));
    await page.tap('#hktMovePad .hktPadReset');
    await sleep(900);
    const resetPos = await readPos();
    const allHome = await page.evaluate(() => !document.querySelector('#hktMovePad .hktPlaced') && document.querySelectorAll('#hktMovePad .hktPadFree > *').length === 0);
    await shot('2b-reset');
    check('reset puts every button back in the group and the cross in its corner, for every device', Object.keys(resetPos).length === 0 && allHome && (await readStore()).join() === withZ.join(), JSON.stringify(resetPos));
    check('reset-spots is off once nothing is moved', !(await page.isEnabled('#hktMovePad .hktPadReset')));
    const undoStep = async () => {
      await page.tap('#hktMovePad .hktPadUndo');
      await sleep(800);
      return readPos();
    };
    const u0 = await undoStep();
    check('one undo brings back every spot from before the reset', canon(u0) === canon(beforeReset), JSON.stringify(u0));
    const ua = await undoStep();
    check('undo moves Alt back to its magnet spot next to Z', near(ua.AltLeft, [((altSnap.l + altSnap.r) / 2) / vp.width, ((altSnap.t + altSnap.b) / 2) / vp.height], 0.005), JSON.stringify(ua));
    const ub = await undoStep();
    check('undo again moves Alt back to the top-right corner', ub.AltLeft && ub.AltLeft[0] > 0.8 && ub.AltLeft[1] < 0.2, JSON.stringify(ub));
    const u1 = await undoStep();
    check('undo puts Alt back in the group', !u1.AltLeft && (await placedFraction('#hktMovePad .hktPadAlt')).inGroup, JSON.stringify(u1));
    const u2 = await undoStep();
    check('undo again puts the arrow cross back in its corner', !u2.cross && !(await placedFraction('#hktMovePad .hktPadCross')).placed, JSON.stringify(u2));
    const u3 = await undoStep();
    check('undo again puts Z back in the group', !u3.KeyZ && (await placedFraction('#hktMovePad .hktPadAction[data-code="KeyZ"]')).inGroup && (await readStore()).join() === withZ.join(), JSON.stringify(u3));
    // Remove a placed button: its spot goes too, and one undo brings both back.
    await drag(await center('#hktMovePad .hktPadAction[data-code="KeyZ"]'), { x: vp.width * 0.5, y: vp.height * 0.42 }, 12);
    await tapRemove('KeyZ');
    const removedPos = await readPos();
    const removed = await readStore();
    check('tapping − removes Z and forgets its spot', !removed?.includes('KeyZ') && !removedPos.KeyZ, JSON.stringify({ removed, removedPos }));
    await page.tap('#hktMovePad .hktPadUndo');
    await sleep(900);
    check('one undo brings Z back in its spot', (await readStore())?.join() === withZ.join() && near((await readPos()).KeyZ, [0.5, 0.42]));
    await page.tap('#hktMovePad .hktPadUndo');
    await sleep(800);
    await tapRemove('KeyZ');
  }
  const restored = await readStore();
  check('removing Z takes it out of the shared layout (original restored)', already || (!restored?.includes('KeyZ') && restored?.join() === (original || []).join()), JSON.stringify(restored));
  await putStore(real.keys ? { keys: real.keys, pos: real.pos || {} } : { pos: real.pos || {} });
  const after = await readAll();
  check('the real buttons and spots in the shared store are back', JSON.stringify(after.keys) === JSON.stringify(real.keys) && canon(after.pos || {}) === canon(real.pos || {}), JSON.stringify({ keys: after.keys, pos: after.pos }));
  await page.tap('#hktMovePad .hktPadEdit');
  await sleep(150);
  await page.tap('#hktMovePad .hktPadClose');
  await sleep(200);
  // Reopen with the real layout: every button is shown at its saved spot
  // (kept on screen), not pushed apart, unless it would cover the tools.
  await page.tap('#hktMoveButton');
  await sleep(1500);
  const drift = await page.evaluate((pos) => {
    const box = document.getElementById('hktMovePad').getBoundingClientRect();
    const tools = [...document.querySelectorAll('#hktMovePad .hktPadTools > button')].filter((n) => !n.hidden).map((n) => n.getBoundingClientRect());
    const out = [];
    for (const [code, f] of Object.entries(pos || {})) {
      const n = document.querySelector(code === 'cross' ? '#hktMovePad .hktPadCross' : `#hktMovePad .hktPadAction[data-code="${code}"]`);
      if (!n || !n.classList.contains('hktPlaced')) { out.push(code + ':not placed'); continue; }
      const r = n.getBoundingClientRect();
      const ex = Math.min(Math.max(f[0] * box.width, r.width / 2), box.width - r.width / 2) + box.left;
      const ey = Math.min(Math.max(f[1] * box.height, r.height / 2), box.height - r.height / 2) + box.top;
      const e = { l: ex - r.width / 2, r: ex + r.width / 2, t: ey - r.height / 2, b: ey + r.height / 2 };
      if (tools.some((t) => e.l < t.right && e.r > t.left && e.t < t.bottom && e.b > t.top)) continue;
      const d = Math.max(Math.abs(r.left + r.width / 2 - ex), Math.abs(r.top + r.height / 2 - ey));
      if (d > 2) out.push(code + ':' + Math.round(d) + 'px');
    }
    return out;
  }, real.pos || {});
  await shot('2b-real-layout');
  check('the real layout shows every button at its saved spot (close buttons are not pushed apart)', drift.length === 0, drift.join(' '));
  // A button under the remote cursor fades out; when the cursor leaves it
  // shows again. The drawn cursor is moved by hand, so nothing is sent.
  for (const selector of ['.hktPadAction, .hktPadCross .hktPadKey', '.hktPadProfile', '.hktPadEdit', '.hktPadClose']) {
    const fade = await page.evaluate(async (selector) => {
      const cur = document.getElementById('touchCursor');
      const pad = document.getElementById('hktMovePad');
      const btn = pad.querySelector(selector);
      if (!cur || !btn || btn.hidden) return { error: 'no cursor or button' };
      const was = { hidden: cur.hidden, transform: cur.style.transform };
      const op = (cur.offsetParent || document.body).getBoundingClientRect();
      const r = btn.getBoundingClientRect();
      const moveTo = async (x, y) => {
        cur.hidden = false;
        cur.style.transform = `translate3d(${x - op.left}px,${y - op.top}px,0) scale(1)`;
        await new Promise(requestAnimationFrame);
        await new Promise(requestAnimationFrame);
        await Promise.all(btn.getAnimations().map((a) => a.finished));
        return Number(getComputedStyle(btn).opacity);
      };
      try {
        const over = await moveTo(r.left + r.width / 2, r.top + r.height / 2);
        const siblings = [...pad.querySelectorAll('.hktPadTools button')].filter((b) => !b.hidden && b !== btn);
        const othersVisible = siblings.every((b) => Number(getComputedStyle(b).opacity) > 0.9);
        const away = await moveTo(-40, -40);
        return { over, away, othersVisible };
      } finally {
        cur.hidden = was.hidden;
        cur.style.transform = was.transform;
      }
    }, selector);
    check(`game button ${selector} fades individually and returns when the cursor leaves`,
      fade.over < 0.3 && fade.away > 0.9 && fade.othersVisible, JSON.stringify(fade));
  }
  check('fading sends nothing to the remote', keyFrames(await frames()).length === 0);

  // --- Made buttons (key combo, sentence) and layout profiles -------------
  log('  made buttons and profiles');
  const macrosOf = async () => (await readAll()).macros || {};
  await page.tap('#hktMovePad .hktPadEdit');
  await sleep(200);
  await page.tap('#hktMovePad .hktPadAdd');
  await sleep(300);
  check('picker shows "+ 조합키 만들기" and "+ 문장 만들기"', (await page.isVisible('#hktKeyPicker [data-new="combo"]')) && (await page.isVisible('#hktKeyPicker [data-new="text"]')));
  await page.tap('#hktKeyPicker [data-new="combo"]');
  await sleep(200);
  for (const code of ['KeyA', 'KeyS', 'KeyD']) {
    await page.tap(`#hktKeyPicker .hktPickGrid [data-code="${code}"]`);
    await sleep(80);
  }
  await page.tap('#hktKeyPicker .hktMsChip[data-ms="50"]');
  await sleep(80);
  await page.fill('#hktKeyPicker [data-field="hold"]', '30');
  await page.dispatchEvent('#hktKeyPicker [data-field="hold"]', 'change');
  await page.fill('#hktKeyPicker .hktMacroName', 'E2E콤보');
  const total = await page.textContent('#hktKeyPicker .hktMacroTotal');
  check('combo editor shows the keys in order and the total time (3×30 + 2×50 = 190 ms)', /190ms/.test(total) && (await page.$$eval('#hktKeyPicker .hktComboStep', (n) => n.map((x) => x.textContent).join(' '))).includes('A'), total);
  await shot('3a-combo-editor');
  await page.tap('#hktKeyPicker .hktPickHead .hktPickDone');
  await sleep(900);
  const m1 = await macrosOf();
  const comboId = Object.keys(m1).find((id) => m1[id].label === 'E2E콤보');
  check('the combo is saved to the shared store with its gap and hold', comboId && m1[comboId].steps.join() === 'KeyA,KeyS,KeyD' && m1[comboId].gap === 50 && m1[comboId].hold === 30, JSON.stringify(m1));
  check('a new combo is put on the game screen', (await readStore()).includes(comboId) && (await page.isVisible(`#hktMovePad .hktPadMacro[data-code="${comboId}"]`)));
  await page.tap('#hktMovePad .hktPadAdd');
  await sleep(300);
  await page.tap('#hktKeyPicker [data-new="text"]');
  await sleep(200);
  await page.fill('#hktKeyPicker .hktMacroText', 'e2e hello');
  await page.tap('#hktKeyPicker .hktMsChip[data-enter="after"]');
  await shot('3b-text-editor');
  await page.tap('#hktKeyPicker .hktPickHead .hktPickDone');
  await sleep(900);
  const m2 = await macrosOf();
  const textId = Object.keys(m2).find((id) => m2[id].kind === 'text' && m2[id].text === 'e2e hello');
  check('the sentence is saved with "Enter after"', textId && m2[textId].enter === 'after', JSON.stringify(m2[textId]));
  await page.tap('#hktMovePad .hktPadAdd');
  await sleep(300);
  check('the picker lists both made buttons as on screen', (await page.$$eval('#hktKeyPicker .hktMacroToggle[aria-pressed="true"]', (n) => n.map((x) => x.dataset.code))).join() === [comboId, textId].join());
  await shot('3c-picker-made');
  await page.tap('#hktKeyPicker .hktPickHead .hktPickDone');
  await sleep(150);
  await page.tap('#hktMovePad .hktPadEdit');
  await sleep(300);
  await shot('3d-made-buttons');
  await frames();
  await page.tap(`#hktMovePad .hktPadMacro[data-code="${comboId}"]`);
  await sleep(700);
  const combo = keyFrames(await frames());
  const cseq = combo.map((k) => k.a + ':' + k.c).join(' ');
  const t = (a, c) => combo.find((k) => k.a === a && k.c === c)?.t ?? NaN;
  const holds = ['KeyA', 'KeyS', 'KeyD'].map((c) => t('up', c) - t('down', c));
  const gaps = [t('down', 'KeyS') - t('up', 'KeyA'), t('down', 'KeyD') - t('up', 'KeyS')];
  check('tapping the combo presses A, S, D in order, one at a time', cseq === 'down:KeyA up:KeyA down:KeyS up:KeyS down:KeyD up:KeyD', cseq);
  check('each combo key is held about 30 ms with about 50 ms between keys', holds.every((h) => h >= 28 && h < 90) && gaps.every((g) => g >= 48 && g < 120), JSON.stringify({ holds, gaps }));
  await page.tap(`#hktMovePad .hktPadMacro[data-code="${textId}"]`);
  await sleep(1500);
  const sent = await frames();
  const typed = sent.filter((f) => f.type === 'text').map((f) => f.text).join('');
  const sentKeys = keyFrames(sent);
  const last2 = sentKeys.slice(-2).map((k) => k.a + ':' + k.c).join(' ');
  check('tapping the sentence types it, then presses Enter', (typed.includes('e2e hello') || sentKeys.filter((k) => k.a === 'down').length >= 9) && last2 === 'down:Enter up:Enter', JSON.stringify({ typed, last2, n: sentKeys.length }));
  // Profiles: a new empty layout, switch, switch back, delete.
  const profileKeysBefore = await page.$$eval('#hktMovePad .hktPadAction', (n) => n.map((x) => x.dataset.code).sort().join());
  check('the profile chip shows in the tool row', await page.isVisible('#hktMovePad .hktPadProfile'));
  await page.tap('#hktMovePad .hktPadProfile');
  await sleep(500);
  await page.fill('#hktKeyPicker .hktProfileNew .hktMacroName', 'E2E프로필');
  await page.tap('#hktKeyPicker [data-new="empty"]');
  await sleep(1200);
  const profs = (await readAll()).profiles || {};
  const pid = Object.keys(profs).find((id) => profs[id].name === 'E2E프로필');
  const nowKeys = await page.$$eval('#hktMovePad .hktPadAction', (n) => n.map((x) => x.dataset.code).join());
  check('a new empty profile is saved and switched to (only Alt)', pid && profs[pid].keys.join() === 'AltLeft' && nowKeys === 'AltLeft' && (await page.textContent('#hktMovePad .hktPadProfile')).includes('E2E프로필'), JSON.stringify({ pid, nowKeys, profs }));
  await shot('3e-new-profile');
  await page.tap('#hktMovePad .hktPadProfile');
  await sleep(500);
  await shot('3f-profile-sheet');
  await page.tap('#hktKeyPicker .hktProfilePick[data-profile="P0"]');
  await sleep(1200);
  const backKeys = await page.$$eval('#hktMovePad .hktPadAction', (n) => n.map((x) => x.dataset.code).sort().join());
  check('switching back to the first profile brings its buttons back', backKeys === profileKeysBefore, JSON.stringify({ backKeys, profileKeysBefore }));
  await page.tap('#hktMovePad .hktPadProfile');
  await sleep(500);
  await page.tap(`#hktKeyPicker [data-delete="${pid}"]`);
  await sleep(150);
  await page.tap(`#hktKeyPicker [data-delete="${pid}"]`);
  await sleep(1000);
  check('a profile is deleted after a second tap', !((await readAll()).profiles || {})[pid]);
  await page.tap('#hktKeyPicker .hktPickHead .hktPickDone');
  await sleep(150);
  // Delete the sentence from its editor (two taps), then put everything back.
  await page.tap('#hktMovePad .hktPadEdit');
  await sleep(200);
  await page.tap('#hktMovePad .hktPadAdd');
  await sleep(300);
  await page.tap(`#hktKeyPicker [data-edit="${textId}"]`);
  await sleep(200);
  await page.tap('#hktKeyPicker .hktPickDanger');
  await sleep(100);
  await page.tap('#hktKeyPicker .hktPickDanger');
  await sleep(1000);
  const m3 = await macrosOf();
  check('deleting a made button removes it from the store and the screen', !m3[textId] && !(await readStore()).includes(textId) && !(await page.isVisible(`#hktMovePad .hktPadMacro[data-code="${textId}"]`)));
  await page.tap('#hktKeyPicker .hktPickHead .hktPickDone');
  await sleep(150);
  await page.tap('#hktMovePad .hktPadEdit');
  await sleep(150);
  await putStore({ keys: real.keys || [], pos: real.pos || {}, macros: real.macros || {}, profiles: real.profiles || {} });
  const back = await readAll();
  const same = (a, b) => canon(a || null) === canon(b || null) || (!a && b && !Object.keys(b).length) || (!b && a && !Object.keys(a).length);
  check('made buttons and profiles in the shared store are back as before', same(back.macros, real.macros) && same(back.profiles, real.profiles) && JSON.stringify(back.keys) === JSON.stringify(real.keys), JSON.stringify({ macros: back.macros, profiles: back.profiles }));
  await frames();
  await page.tap('#hktMovePad .hktPadClose');
  await sleep(200);
  await frames();
}

log('[2c/8] window mode: pick a window, zoom to it, exit');
const windowsOk = await page.evaluate(() => fetch('/hkt/windows', { cache: 'no-store' }).then((r) => r.ok).catch(() => false));
if (!windowsOk) {
  check('window button hidden where the host cannot list windows', !(await page.isVisible('#hktWindowButton')));
} else {
  const focusPosts = [];
  await page.route('**/hkt/windows/focus', async (route) => {
    focusPosts.push(route.request().postDataJSON());
    await route.fulfill({ status: 200, contentType: 'application/json', body: '{"result":"test"}' });
  });
  check('window button is in the toolbar', await page.evaluate(() => { const b = document.getElementById('hktWindowButton'); return Boolean(b && !b.hidden && b.closest('#toolbar, .toolbar, [role="toolbar"]') !== null || (b && !b.hidden)); }));
  await page.evaluate(() => document.getElementById('hktWindowButton').click());
  await page.waitForSelector('#hktWindowSheet .hktWindowRow[data-window]:not([data-window="all"])', { timeout: 5000 }).catch(() => {});
  const rows = await page.$$eval('#hktWindowSheet .hktWindowRow', (bs) => bs.map((b) => b.textContent));
  check('window list shows open windows', rows.length > 1, rows.slice(0, 4).join(' / '));
  await shot('2c-windows');
  if (rows.length > 1) {
    const scaleOf = () => page.evaluate(() => { const m = /scale\(([\d.]+)\)/.exec(document.querySelector('video').style.transform); return m ? Number(m[1]) : 1; });
    await page.tap('#hktWindowSheet .hktWindowRow[data-window]:not([data-window="all"])');
    await sleep(700);
    const zoomed = await scaleOf();
    check('picking a window brings it forward and zooms to it', focusPosts.length === 1 && zoomed >= 1 && (await page.isVisible('#hktWindowBadge')), `focus=${JSON.stringify(focusPosts)} scale=${zoomed.toFixed(2)}`);
    const crop = await page.evaluate(() => {
      const v = document.querySelector('video');
      const m = /inset\(([\d.]+)% ([\d.]+)% ([\d.]+)% ([\d.]+)%\)/.exec(v.style.clipPath || '');
      if (!m) return null;
      const [t, r, b, l] = m.slice(1).map(Number);
      const box = v.getBoundingClientRect();
      const shown = { left: box.left + (box.width * l) / 100, right: box.right - (box.width * r) / 100, top: box.top + (box.height * t) / 100, bottom: box.bottom - (box.height * b) / 100 };
      const vw = innerWidth, vh = innerHeight;
      return { clip: v.style.clipPath, fillW: (shown.right - shown.left) / vw, fillH: (shown.bottom - shown.top) / vh, inside: shown.left >= -1 && shown.top >= -1 && shown.right <= vw + 1 && shown.bottom <= vh + 1 };
    });
    check('only the chosen window is shown (rest cropped) and it fills the screen', Boolean(crop && crop.inside && Math.max(crop.fillW, crop.fillH) > 0.97), JSON.stringify(crop));
    await shot('2c-window-mode');
    await frames();
    await page.tap('#hktWindowBadge .hktWindowExit');
    await sleep(400);
    check('exit returns to the whole screen', (await scaleOf()) === 1 && !(await page.isVisible('#hktWindowBadge')) && (await page.evaluate(() => document.querySelector('video').style.clipPath)) === '', String(await scaleOf()));
    check('window mode sends no input to the host', keyFrames(await frames()).length === 0);
  }
  await page.unroute('**/hkt/windows/focus');
}

log('[2d/8] joystick: buttons send keys, left stick moves, right stick scrolls; detect a button and map it');
{
  const store = await page.evaluate(async () => {
    const cfg = await fetch('/hkt-config.json', { cache: 'no-store' }).then((r) => r.json()).catch(() => ({}));
    return cfg.layoutStore ? new URL(cfg.layoutStore, location.href).href : null;
  });
  const readPad = () => page.evaluate((u) => fetch(u, { cache: 'no-store' }).then((r) => r.json()).then((j) => j.pad).catch(() => 'error'), store);
  const defaults = { b12: 'ArrowUp', b13: 'ArrowDown', b14: 'ArrowLeft', b15: 'ArrowRight', b0: 'AltLeft' };
  const map = (await readPad()) || defaults;
  log('  store', store, 'pad', JSON.stringify(map));
  const padSet = (buttons, axes) => page.evaluate(([b, a]) => window.__pad.set(b, a), [buttons, axes]);
  await page.evaluate(() => window.__pad.connect());
  await sleep(400);
  check('connecting a joystick shows a hint', await page.isVisible('#hktToast'), await page.textContent('#hktToast'));
  await frames();
  if (map.b0) {
    await padSet([0]);
    await sleep(150);
    await padSet([]);
    await sleep(150);
    const k = keyFrames(await frames());
    check('button A sends its mapped key down then up', k.length === 2 && k[0].a === 'down' && k[0].c === map.b0 && k[1].a === 'up' && k[1].c === map.b0, k.map((f) => f.a + ':' + f.c).join(' '));
  }
  let stickRest = null;
  let scrollBase = 0;
  {
    await frames();
    await padSet([], [0.9, 0, 0, 0]);
    await sleep(400);
    await padSet([], [0, 0, 0, 0]);
    await sleep(150);
    const fs = await frames();
    const moves = fs.filter((f) => f.kind === 'bin' && f.op === 1);
    const xs = moves.map((f) => f.x);
    check('tilting the left stick moves the mouse (not arrow keys)', moves.length >= 5 && xs.at(-1) > xs[0] && keyFrames(fs).length === 0, `moves=${moves.length} x ${xs[0]}→${xs.at(-1)} keys=${keyFrames(fs).length}`);
    await sleep(300);
    // The sender may repeat the final position once on the reliable channel
    // ("settle"); that is not movement.
    const after = (await frames()).filter((f) => f.op === 1);
    const last = moves.at(-1);
    stickRest = last;
    check('the stick at rest stops the mouse', after.every((f) => f.x === last.x && f.y === last.y), `after=${after.length} ${JSON.stringify(after.map((f) => [f.x, f.y]))} last=${last.x},${last.y}`);
  }
  {
    await frames();
    await padSet([], [0, 0, 0, -0.9]);
    await sleep(500);
    await padSet([], [0, 0, 0, 0]);
    await sleep(150);
    const fs = await frames();
    const wheels = fs.filter((f) => f.kind === 'bin' && f.op === 4);
    const sumY = wheels.reduce((n, f) => n + f.dy, 0);
    scrollBase = sumY;
    // Before a wheel the sender re-sends the current pointer position once on
    // the reliable channel; that is the same position, not movement.
    const pos = fs.filter((f) => f.op === 1).map((f) => [f.x, f.y]);
    const still = pos.every(([x, y]) => stickRest && x === stickRest.x && y === stickRest.y);
    check('pushing the right stick up scrolls up (wheel, no mouse move, no keys)', wheels.length >= 3 && sumY < -100 && wheels.every((f) => f.dx === 0 && Number.isInteger(f.dy)) && still && keyFrames(fs).length === 0, `wheels=${wheels.length} sumDy=${sumY} pos=${JSON.stringify(pos)} rest=${stickRest?.x},${stickRest?.y}`);
    await sleep(300);
    check('the right stick at rest stops scrolling', !(await frames()).some((f) => f.op === 4));
  }
  const target = ['b7', 'b6', 'b11', 'b10', 'b9', 'b8', 'b5', 'b4'].find((id) => !map[id]);
  const targetIndex = Number(target.slice(1));
  await page.evaluate(() => document.getElementById('hktControlsButton').click());
  await page.waitForSelector('#hktSheet .hktJoyOpen', { timeout: 3000 });
  check('settings show the joystick row with the connected pad', (await page.textContent('#hktSheet .hktJoySetting')).includes('Test Pad'), await page.textContent('#hktSheet .hktJoySetting'));
  await page.tap('#hktSheet .hktJoyOpen');
  await sleep(300);
  check('joystick key sheet opens (connect hint hidden behind it)', (await page.isVisible('#hktJoySheet')) && !(await page.isVisible('#hktToast')));
  check('joystick undo is there but off before any change', await page.evaluate(() => { const b = document.querySelector('#hktJoySheet .hktJoyUndo'); return Boolean(b) && b.disabled && b.textContent.includes('되돌리기'); }));
  await shot('2d-joy-sheet');
  await page.tap('#hktJoySheet .hktJoyLearnBtn');
  await sleep(200);
  check('detect mode waits for a joystick button', await page.isVisible('#hktJoySheet .hktJoyLearn.waiting'), await page.textContent('#hktJoySheet .hktJoyLearn'));
  await shot('2d-joy-learn');
  await padSet([targetIndex]);
  await sleep(300);
  const pickerState = await page.evaluate(() => { const p = document.getElementById('hktKeyPicker'); return { open: !p.hidden, joy: p.classList.contains('hktJoyPick'), title: p.querySelector('.hktRowTitle')?.textContent }; });
  check('pressing a joystick button opens the key picker for it', pickerState.open && pickerState.joy, JSON.stringify({ target, ...pickerState }));
  check('the detected press is not sent to the host', keyFrames(await frames()).length === 0);
  await shot('2d-joy-picker');
  await page.tap('#hktKeyPicker .hktPickGrid button[data-code="KeyZ"]');
  await sleep(800);
  const afterMap = await readPad();
  check('picking Z maps that button in the shared store', afterMap && afterMap[target] === 'KeyZ', JSON.stringify(afterMap));
  check('the sheet lists the new mapping', ((await page.textContent('#hktJoySheet .hktJoyRow[data-pad="' + target + '"]').catch(() => '')) || '').includes('Z'));
  await shot('2d-joy-mapped');
  check('the sheet shows left stick = mouse, right stick = scroll', ((await page.textContent('#hktJoySheet .hktJoyFixed[data-pad="stick-l"]').catch(() => '')) || '').includes('마우스') && ((await page.textContent('#hktJoySheet .hktJoyFixed[data-pad="stick-r"]').catch(() => '')) || '').includes('스크롤'));
  {
    // Scroll speed ×2 and reversed direction, then the right stick again.
    await page.evaluate(() => {
      const r = document.querySelector('#hktJoySheet [data-scroll-speed]');
      r.value = '2';
      r.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.click('#hktJoySheet [data-scroll-invert]');
    await sleep(100);
    const label = (await page.textContent('#hktJoySheet .hktJoyFixed[data-pad="stick-r"]')) || '';
    check('scroll settings: speed shows ×2.0 and the R stick row says reversed', ((await page.textContent('#hktJoySheet .hktJoyScroll')) || '').includes('×2.0') && label.includes('반대'), label);
    await shot('2d-joy-scroll-settings');
    await page.tap('#hktJoySheet .hktJoyDone');
    await sleep(200);
    await frames();
    await padSet([], [0, 0, 0, -0.9]);
    await sleep(500);
    await padSet([], [0, 0, 0, 0]);
    await sleep(150);
    const sum = (await frames()).filter((f) => f.kind === 'bin' && f.op === 4).reduce((n, f) => n + f.dy, 0);
    check('reversed ×2: pushing up now scrolls down about twice as far', sum > 0 && sum > Math.abs(scrollBase) * 1.5, `sumDy=${sum} base=${scrollBase}`);
    await page.evaluate(() => document.getElementById('hktControlsButton').click());
    await page.waitForSelector('#hktSheet .hktJoyOpen', { timeout: 3000 });
    await page.tap('#hktSheet .hktJoyOpen');
    await sleep(300);
    check('scroll settings are kept when the sheet reopens', await page.evaluate(() => document.querySelector('#hktJoySheet [data-scroll-speed]').value === '2' && document.querySelector('#hktJoySheet [data-scroll-invert]').checked));
    await page.evaluate(() => {
      const r = document.querySelector('#hktJoySheet [data-scroll-speed]');
      r.value = '1';
      r.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.click('#hktJoySheet [data-scroll-invert]');
  }
  await page.tap('#hktJoySheet .hktJoyDone');
  await padSet([]);
  await sleep(150);
  await frames();
  await padSet([targetIndex]);
  await sleep(150);
  await padSet([]);
  await sleep(150);
  const z = keyFrames(await frames());
  check('the mapped button now sends Z', z.length === 2 && z[0].c === 'KeyZ' && z[0].a === 'down' && z[1].a === 'up', z.map((f) => f.a + ':' + f.c).join(' '));
  // Remap the same button to a left click from its row.
  await page.evaluate(() => document.getElementById('hktControlsButton').click());
  await page.waitForSelector('#hktSheet .hktJoyOpen', { timeout: 3000 });
  await page.tap('#hktSheet .hktJoyOpen');
  await sleep(300);
  await page.tap('#hktJoySheet .hktJoyRow[data-pad="' + target + '"] .hktJoyMap');
  await sleep(200);
  check('the mouse group is offered in the picker', await page.isVisible('#hktKeyPicker .hktPickGrid button[data-code="MouseLeft"]'));
  await page.tap('#hktKeyPicker .hktPickGrid button[data-code="MouseLeft"]');
  await sleep(800);
  check('picking left click maps that button', (await readPad())?.[target] === 'MouseLeft', JSON.stringify(await readPad()));
  await shot('2d-joy-click');
  await page.tap('#hktJoySheet .hktJoyDone');
  await sleep(150);
  await frames();
  await padSet([targetIndex]);
  await sleep(150);
  await padSet([]);
  await sleep(150);
  const clicks = (await frames()).filter((f) => f.kind === 'bin' && (f.op === 2 || f.op === 3)).map((f) => f.op);
  check('the button now presses and releases the left mouse button', clicks.join() === '2,3', clicks.join());
  // Restore the shared map.
  await page.evaluate(() => document.getElementById('hktControlsButton').click());
  await page.waitForSelector('#hktSheet .hktJoyOpen', { timeout: 3000 });
  await page.tap('#hktSheet .hktJoyOpen');
  await sleep(300);
  await page.tap('#hktJoySheet .hktJoyRow[data-pad="' + target + '"] .hktJoyRemove');
  await sleep(800);
  const restored = await readPad();
  check('removing the mapping takes it out of the shared store', restored && !restored[target], JSON.stringify(restored));
  // Undo walks back remove -> left click -> Z -> the original map.
  const undoPadStep = async (want, name) => {
    await page.tap('#hktJoySheet .hktJoyUndo');
    await sleep(800);
    const now = await readPad();
    check(name, (now?.[target] ?? null) === want && (await page.evaluate((t) => Boolean(document.querySelector('#hktJoySheet .hktJoyRow[data-pad="' + t + '"]')), target)) === Boolean(want), JSON.stringify(now));
  };
  await undoPadStep('MouseLeft', 'undo brings the removed left-click mapping back');
  await shot('2d-joy-undo');
  await undoPadStep('KeyZ', 'undo again goes back to Z');
  await undoPadStep(null, 'undo again goes back to before the button was mapped');
  check('joystick undo is off once history is used up', await page.evaluate(() => document.querySelector('#hktJoySheet .hktJoyUndo').disabled));
  const padId = (m) => JSON.stringify(Object.keys(m || {}).sort().map((k) => [k, m[k]]));
  const padAfter = await readPad();
  check('after the undos the shared joystick map is the original again', padId(padAfter) === padId(map), JSON.stringify(padAfter));
  await page.tap('#hktJoySheet .hktJoyDone');
  await page.evaluate(() => window.__pad.disconnect());
  await sleep(200);
  await frames();
}

log('[3/8] soft keyboard bar');
await page.tap('#dockKeyboard');
await sleep(400);
const bar = await page.evaluate(() => ({
  visible: !document.getElementById('keyBar').hidden,
  nav: [...document.querySelectorAll('#keyBar .hktNavRow button')].map((b) => b.textContent),
  holds: [...document.querySelectorAll('#keyBar [data-hkt-hold]')].map((b) => b.getAttribute('data-hkt-hold')),
}));
check('key bar shows navigation row', bar.visible && bar.nav.join(',') === '입력,Home,End,PgUp,PgDn,⌫,⏎', bar.nav.join(','));
check('key bar arrows and Alt are hold keys', ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'AltLeft'].every((c) => bar.holds.includes(c)), bar.holds.join(','));
await shot('3-keybar');
await frames();
const up = await center('#keyBar [data-hkt-hold="ArrowUp"]');
await touch('touchStart', [{ x: up.x, y: up.y, id: 3 }]);
await sleep(220);
await touch('touchEnd', []);
await sleep(150);
const upFrames = keyFrames(await frames()).filter((k) => k.c === 'ArrowUp');
check('key bar ArrowUp is held for the touch duration', upFrames.length === 2 && upFrames[1].t - upFrames[0].t >= 200, upFrames.length === 2 ? `${upFrames[1].t - upFrames[0].t} ms` : JSON.stringify(upFrames));
const home = await center('#keyBar .hktNavRow [data-code="Home"]');
await page.touchscreen.tap(home.x, home.y);
await sleep(150);
const homeFrames = keyFrames(await frames()).map((k) => k.a + ':' + k.c);
check('Home key sends a tap', homeFrames.join(' ') === 'down:Home up:Home', homeFrames.join(' '));

log('[4/8] text box: live (한 글자씩) then sentence, game paste off');
const setGame = (mode) => page.evaluate((m) => {
  const btn = document.getElementById('hktControlsButton');
  btn.click();
  document.querySelector(`#hktSheet [data-game="${m}"]`).click();
  btn.click();
}, mode);
await setGame('off');
await page.tap('#keyBar .hktSentenceKey');
await sleep(300);
check('text box opens in live mode', await page.isVisible('#hktComposer textarea') && (await page.getAttribute('#hktComposer [data-mode="live"]', 'aria-pressed')) === 'true');
await frames();
const ime = async (steps, commit) => {
  for (const t of steps) {
    await cdp.send('Input.imeSetComposition', { text: t, selectionStart: t.length, selectionEnd: t.length });
    await sleep(40);
  }
  await cdp.send('Input.insertText', { text: commit });
  await sleep(120);
};
await ime(['ㅎ', '하', '한'], '한');
const afterFirst = (await frames()).filter((f) => f.type === 'text').map((f) => f.text);
check('live: a syllable is sent as soon as the IME commits it', afterFirst.join('|') === '한', afterFirst.join('|'));
await cdp.send('Input.imeSetComposition', { text: 'ㄱ', selectionStart: 1, selectionEnd: 1 });
await sleep(150);
const whileComposing = (await frames()).filter((f) => f.type === 'text');
check('live: nothing is sent while the IME is still composing', whileComposing.length === 0, JSON.stringify(whileComposing));
await cdp.send('Input.imeSetComposition', { text: '그', selectionStart: 1, selectionEnd: 1 });
await cdp.send('Input.imeSetComposition', { text: '글', selectionStart: 1, selectionEnd: 1 });
await cdp.send('Input.insertText', { text: '글' });
await sleep(120);
await page.keyboard.type('ab', { delay: 60 });
await sleep(150);
await shot('4-live');
const liveFrames = await frames();
const liveText = liveFrames.filter((f) => f.type === 'text').map((f) => f.text);
const liveKeys = keyFrames(liveFrames).map((k) => k.a + ':' + k.c);
// A Mac without keyText gets letters as text while its Korean source is on.
const lettersAsText = !keyText && hostPlatform === 'macos' && /korean/i.test(fakeSource || '');
check('live: next syllable, then Latin letters as key presses', lettersAsText
  ? liveText.join('|') === '글|a|b'
  : liveText.join('|') === '글' && liveKeys.join(' ') === 'down:KeyA up:KeyA down:KeyB up:KeyB', `${liveText.join('|')} ${liveKeys.join(' ')}`);
await page.keyboard.type('7');
await sleep(200);
const digit = keyFrames(await frames());
check('live: a digit is a key held like a game-mode button', digit.map((k) => k.a + ':' + k.c).join(' ') === 'down:Digit7 up:Digit7' && digit[1].t - digit[0].t >= 55, JSON.stringify(digit));
await page.keyboard.press('Backspace');
await sleep(150);
await page.keyboard.press('Enter');
await sleep(150);
const edits = keyFrames(await frames()).map((k) => k.a + ':' + k.c);
check('live: Backspace and Enter in the box reach the remote', edits.join(' ') === 'down:Backspace up:Backspace down:Enter up:Enter', edits.join(' '));
await page.tap('#hktComposer [data-mode="sentence"]');
await sleep(150);
check('switching to sentence mode shows Send', await page.isVisible('#hktComposer .hktComposerSend'));
await frames();
await page.fill('#hktComposer textarea', 'ㅎㅏㄴㄱㅡㄹ abc');
const sentBeforeSend = (await frames()).length;
check('sentence: typing sends nothing until Send', sentBeforeSend === 0, `${sentBeforeSend} frames`);
await shot('4-sentence');
await page.tap('#hktComposer .hktComposerSend');
await sleep(400);
const sentenceFrames = await frames();
const sentence = sentenceFrames.filter((f) => f.type === 'text').map((f) => f.text);
const sentenceKeys = keyFrames(sentenceFrames).filter((k) => k.a === 'down').map((k) => k.c);
check('sentence assembles jamo, then presses the rest as keys', lettersAsText
  ? sentence.join('') === '한글 abc'
  : sentence.join('|') === '한글' && sentenceKeys.join(' ') === 'Space KeyA KeyB KeyC', `${sentence.join('|')} ${sentenceKeys.join(' ')}`);

log('[5/8] settings: game Hangul paste (auto, then always)');
const frontApp = await page.evaluate(() => fetch('/hkt/front').then((r) => (r.ok ? r.json() : { app: null })).then((d) => d.app));
log('  front app', frontApp);
await setGame('auto');
await frames();
await page.fill('#hktComposer textarea', '가나');
await page.evaluate(() => document.querySelector('#hktComposer .hktComposerSend').click());
await sleep(2600); // key typing restores the input source after 2 s idle
const autoFrames = await frames();
if (/maplestory|메이플/i.test(frontApp || '') && sourceSupported) {
  const autoDowns = keyFrames(autoFrames).filter((k) => k.a === 'down').map((k) => k.c).join(' ');
  check('auto: MapleStory in front -> Hangul pressed as 2-set keys', autoDowns === 'KeyR KeyK KeyS KeyK' && clipboardPosts.length === 0, `${autoDowns} selects=${sourceSelects.join(',')}`);
} else if (/maplestory|메이플/i.test(frontApp || '')) {
  const autoKeys = keyFrames(autoFrames).map((k) => k.a + ':' + k.c).join(' ');
  check('auto: MapleStory in front -> Hangul pasted without any setting', clipboardPosts.at(-1)?.text === '가나' && autoKeys === `down:${pasteMod} down:KeyV up:KeyV up:${pasteMod}`, `${JSON.stringify(clipboardPosts)} ${autoKeys}`);
} else {
  const typed = autoFrames.filter((f) => f.type === 'text').map((f) => f.text).join('|');
  check(`auto: front app ${frontApp ?? 'unknown'} -> Hangul typed normally`, typed === '가나' && clipboardPosts.length === 0, typed);
}
log('  [5b] keys mode (input source supported: ' + sourceSupported + ')');
await setGame('keys');
sourceSelects.length = 0;
await frames();
await page.fill('#hktComposer textarea', '한글 Ab');
await page.evaluate(() => document.querySelector('#hktComposer .hktComposerSend').click());
await sleep(700);
const midSelects = sourceSelects.join(',');
await sleep(2000);
const keysFrames = await frames();
if (sourceSupported) {
  const downs = keyFrames(keysFrames).filter((k) => k.a === 'down').map((k) => k.c + (k.m & 1 ? '+S' : '')).join(' ');
  check('keys: 한글 pressed as G K S R M F, then Latin as keys', downs === 'KeyG KeyK KeyS KeyR KeyM KeyF Space ShiftLeft+S KeyA+S KeyB', downs);
  check('keys: Korean source for Hangul, ABC for Latin, ABC left on at the end', sourceSelects.join(',') === 'com.apple.inputmethod.Korean.2SetKorean,com.apple.keylayout.ABC' && fakeSource === 'com.apple.keylayout.ABC', `mid=${midSelects} end=${sourceSelects.join(',')}`);
  check('keys: no clipboard or text events', keysFrames.every((f) => f.type !== 'text') && clipboardPosts.length === 0, JSON.stringify(keysFrames.filter((f) => f.type === 'text')));
} else {
  const typed = keysFrames.filter((f) => f.type === 'text').map((f) => f.text).join('|');
  const downs = keyFrames(keysFrames).filter((k) => k.a === 'down').map((k) => k.c).join(' ');
  check('keys: link without input source switching sends Hangul as text, the rest as keys', typed === '한글' && downs === 'Space ShiftLeft KeyA KeyB', `${typed} ${downs}`);
}
const postsBefore = clipboardPosts.length;
await page.evaluate(() => document.getElementById('hktControlsButton').click());
await sleep(200);
check('settings sheet opens', await page.isVisible('#hktSheet'));
const gameText = await page.textContent('#hktSheet .hktGame .hktRowSub');
log('  game row:', gameText);
await page.evaluate(() => document.querySelector('#hktSheet [data-game="on"]').click());
await sleep(100);
await shot('5-settings');
await page.evaluate(() => document.getElementById('hktControlsButton').click());
await page.evaluate(() => { document.getElementById('hktComposer').hidden = false; });
await page.evaluate(() => document.querySelector('#hktComposer [data-mode="sentence"]').click());
await page.fill('#hktComposer textarea', '안녕 hi');
await page.evaluate(() => document.querySelector('#hktComposer .hktComposerSend').click());
await sleep(1200);
const pasteFrames = await frames();
const pasteKeys = keyFrames(pasteFrames).map((k) => k.a + ':' + k.c);
check('always: Hangul goes to remote clipboard', clipboardPosts.length === postsBefore + 1 && clipboardPosts.at(-1).text === '안녕', JSON.stringify(clipboardPosts));
check(`then the paste chord for a ${hostPlatform} host`, pasteKeys.slice(0, 4).join(' ') === `down:${pasteMod} down:KeyV up:KeyV up:${pasteMod}`, pasteKeys.join(' '));
const rest = pasteFrames.filter((f) => f.type === 'text').map((f) => f.text).join('');
const restKeys = pasteKeys.slice(4).filter((k) => k.startsWith('down:')).join(' ');
check('non-Hangul part is typed after the paste', rest === ' hi' || (!rest && restKeys === 'down:Space down:KeyH down:KeyI') || (rest === 'hi' && restKeys === 'down:Space'), `${rest} ${restKeys}`);

log('[6/8] view-only blocks input');
await page.evaluate(() => {
  document.getElementById('hktComposer').querySelector('.hktComposerClose').click();
  document.getElementById('hktControlsButton').click();
  document.querySelectorAll('#hktSheet input[type="checkbox"]')[0].click();
  document.getElementById('hktControlsButton').click();
});
await sleep(200);
await frames();
check('view-only badge shows', await page.isVisible('#hktViewOnlyBadge'));
await shot('6-viewonly');
await page.touchscreen.tap(195, 300);
await sleep(600);
const vo = await frames();
check('no input frames while view-only', vo.length === 0, `${vo.length} frames`);
await page.evaluate(() => {
  document.getElementById('hktControlsButton').click();
  document.querySelectorAll('#hktSheet input[type="checkbox"]')[0].click();
  document.getElementById('hktControlsButton').click();
});

log('[7/8] pointer speed');
async function swipe(dx) {
  await frames();
  const y = 300;
  const x0 = 195 - dx / 2;
  await touch('touchStart', [{ x: x0, y, id: 9 }]);
  for (let i = 1; i <= 10; i++) {
    await touch('touchMove', [{ x: x0 + (dx * i) / 10, y, id: 9 }]);
    await sleep(16);
  }
  await touch('touchEnd', []);
  await sleep(300);
  const moves = (await frames()).filter((f) => f.op === 1);
  return moves.length > 1 ? moves.at(-1).x - moves[0].x : 0;
}
const base = await swipe(60);
await page.evaluate(() => {
  document.getElementById('hktControlsButton').click();
  const r = document.querySelector('#hktSheet input[type="range"]');
  r.value = '2';
  r.dispatchEvent(new Event('input', { bubbles: true }));
  document.getElementById('hktControlsButton').click();
});
const fast = await swipe(-60);
const ratio = base ? Math.abs(fast / base) : 0;
check('pointer speed ×2 doubles cursor travel', ratio > 1.7 && ratio < 2.3, `×1=${base} ×2=${fast} ratio=${ratio.toFixed(2)}`);

log('[8/8] page errors');
check('no page errors', pageErrors.length === 0, pageErrors.join(' | '));
fs.writeFileSync(`${out}/hkt-e2e.json`, JSON.stringify(results, null, 2));
await browser.close();
const failed = results.filter((r) => r.status !== 'passed').length;
log(`done: ${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
