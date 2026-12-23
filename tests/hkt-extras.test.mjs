import test from 'node:test';
import assert from 'node:assert/strict';
import { createInputHarness } from './input-harness.mjs';
import { inputSender } from '../web/input-sender.js';
import { HeldKeys, joinJamo, splitHangulRuns, createTextRouter, changeSince, LiveTyper, hangulKeys, keySegments, createKeyTyper, KOREAN_SOURCE, LATIN_SOURCE, keyLabel, normalizeGameKeys, createLayoutSync, DEFAULT_GAME_KEYS, MAX_GAME_KEYS, pickDisplay, windowFraction, zoomForRect, cropInset, normalizePadMap, padInputLabel, readPadInputs, createPadDriver, DEFAULT_PAD_MAP, stickVector, scrollVector, createWheelPacer, moveGameKey, createUndoStack, normalizeGamePos, PAD_CROSS, snapPlacement, GAME_KEY_GROUPS, MAX_MACROS, normalizeMacro, normalizeMacros, nextId, macroLabel, comboDuration, runCombo, normalizeProfiles, isMacroId } from '../web/hkt-extras.js';

test('joinJamo assembles loose compatibility jamo and keeps other text', () => {
  assert.equal(joinJamo('ㅎㅏㄴㄱㅡㄹ'), '한글');
  assert.equal(joinJamo('ㅇㅏㄴㄴㅕㅇ ㅎㅏㅅㅔㅇㅛ'), '안녕 하세요');
  assert.equal(joinJamo('ㄷㅏㄹㄱㅇㅣ'), '닭이');
  assert.equal(joinJamo('ㅂㅏㄹㅂㅏ'), '발바');
  assert.equal(joinJamo('ㄱㅗㅏㅈㅏ'), '과자');
  assert.equal(joinJamo('ㅋㅋㅋ'), 'ㅋㅋㅋ');
  assert.equal(joinJamo('메이플 ㄱㄱ'), '메이플 ㄱㄱ');
  assert.equal(joinJamo('abc 1ㅏ'), 'abc 1ㅏ');
});

test('splitHangulRuns keeps spaces and punctuation between Hangul words in one run', () => {
  assert.deepEqual(splitHangulRuns('hi 안녕, 메이플! ok'), [
    { hangul: false, text: 'hi ' },
    { hangul: true, text: '안녕, 메이플' },
    { hangul: false, text: '! ok' },
  ]);
  assert.deepEqual(splitHangulRuns('abc'), [{ hangul: false, text: 'abc' }]);
});

function fakeClock() {
  let now = 0;
  const timers = [];
  return {
    now: () => now,
    setTimer: (fn, ms) => {
      const t = { fn, at: now + ms };
      timers.push(t);
      return t;
    },
    clearTimer: (t) => {
      const i = timers.indexOf(t);
      if (i >= 0) timers.splice(i, 1);
    },
    advance(ms) {
      now += ms;
      for (const t of [...timers].sort((a, b) => a.at - b.at)) {
        if (t.at <= now) {
          timers.splice(timers.indexOf(t), 1);
          t.fn();
        }
      }
    },
  };
}

test('HeldKeys keeps a key down until the last finger lifts', () => {
  const clock = fakeClock();
  const log = [];
  const held = new HeldKeys({ down: (c) => log.push('down:' + c), up: (c) => log.push('up:' + c), ...clock });
  held.press('a', 'ArrowLeft');
  held.press('b', 'ArrowLeft');
  clock.advance(100);
  held.release('a');
  assert.deepEqual(log, ['down:ArrowLeft']);
  held.release('b');
  assert.deepEqual(log, ['down:ArrowLeft', 'up:ArrowLeft']);
});

test('HeldKeys stretches a short tap to the minimum hold and re-edges a quick repeat', () => {
  const clock = fakeClock();
  const log = [];
  const held = new HeldKeys({ down: (c) => log.push('down:' + c), up: (c) => log.push('up:' + c), minTap: 60, ...clock });
  held.press('p1', 'AltLeft');
  clock.advance(10);
  held.release('p1');
  assert.deepEqual(log, ['down:AltLeft']);
  held.press('p2', 'AltLeft');
  assert.deepEqual(log, ['down:AltLeft', 'up:AltLeft', 'down:AltLeft']);
  clock.advance(80);
  held.release('p2');
  assert.deepEqual(log.at(-1), 'up:AltLeft');
});

test('HeldKeys chords arrow and Alt from two fingers and releaseAll clears both', () => {
  const clock = fakeClock();
  const log = [];
  const held = new HeldKeys({ down: (c) => log.push('down:' + c), up: (c) => log.push('up:' + c), ...clock });
  held.press('right', 'ArrowRight');
  held.press('alt', 'AltLeft');
  assert.ok(held.isHeld('ArrowRight') && held.isHeld('AltLeft'));
  held.releaseAll();
  assert.deepEqual(log, ['down:ArrowRight', 'down:AltLeft', 'up:AltLeft', 'up:ArrowRight']);
  assert.ok(!held.isHeld('ArrowRight'));
});

test('input.keyDown/keyUp send real key edges; held arrow carries Alt modifier', () => {
  const h = createInputHarness();
  h.input.keyDown('AltLeft');
  h.input.keyDown('ArrowRight');
  h.input.keyUp('ArrowRight');
  h.input.keyUp('AltLeft');
  const keys = h.sent.filter((e) => e.type === 'key').map((e) => [e.action, e.code, e.modifiers]);
  assert.deepEqual(keys, [
    ['down', 'AltLeft', 4],
    ['down', 'ArrowRight', 4],
    ['up', 'ArrowRight', 4],
    ['up', 'AltLeft', 0],
  ]);
});

test('releaseAll lifts keys held by on-screen buttons and notifies listeners', () => {
  const h = createInputHarness();
  let notified = 0;
  h.input.onReleaseAll(() => notified++);
  h.input.keyDown('ArrowLeft');
  h.input.releaseAll();
  assert.equal(notified, 1);
  const last = h.sent.filter((e) => e.type === 'key').at(-1);
  assert.deepEqual([last.action, last.code], ['up', 'ArrowLeft']);
});

test('view-only drops keys, pointer, wheel and text but keeps other messages', () => {
  let viewOnly = true;
  const h = createInputHarness({ isViewOnly: () => viewOnly });
  h.input.keyTap('KeyA');
  h.input.sendText('안녕');
  h.input.scroll(0, 10);
  h.dispatchStage('mousedown');
  assert.equal(h.sent.length, 0);
  viewOnly = false;
  h.input.keyTap('KeyA');
  assert.ok(h.sent.some((e) => e.type === 'key' && e.code === 'KeyA'));
});

test('custom text sender receives soft-keyboard text; default sends a text event', () => {
  const h = createInputHarness();
  h.input.sendText('abc');
  assert.deepEqual(h.sent.at(-1), { type: 'text', text: 'abc' });
  const got = [];
  h.input.setTextSender((t) => got.push(t));
  h.input.sendText('한글');
  assert.deepEqual(got, ['한글']);
  h.input.setTextSender(null);
  h.input.sendText('x');
  assert.deepEqual(h.sent.at(-1), { type: 'text', text: 'x' });
});

test('pasteText syncs the remote clipboard with force, then sends the paste chord', async () => {
  const syncs = [];
  const h = createInputHarness({
    onBeforePaste: async (ready, options) => {
      syncs.push({ payload: await ready, options });
      return true;
    },
  });
  assert.equal(h.input.pasteText('메이플', 'MetaLeft'), true);
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(syncs, [{ payload: { kind: 'text', text: '메이플' }, options: { force: true } }]);
  const keys = h.sent.filter((e) => e.type === 'key').map((e) => e.action + ':' + e.code);
  assert.deepEqual(keys, ['down:MetaLeft', 'down:KeyV', 'up:KeyV', 'up:MetaLeft']);
});

test('text router pastes Hangul with Cmd on macOS hosts and types the rest', async () => {
  const calls = [];
  const input = {
    queueMark: () => calls.length,
    sendRawText: (t) => calls.push(['type', t]),
    pasteText: (payload, mod) => {
      calls.push(['paste', mod]);
      payload.then((p) => calls.push(['payload', p.text]));
      return true;
    },
  };
  let enabled = false;
  const route = createTextRouter({ input, getHost: () => ({ platform: 'macos' }), isEnabled: () => enabled, sleep: async () => {} });
  route('안녕');
  assert.deepEqual(calls, [['type', '안녕']]);
  enabled = true;
  calls.length = 0;
  route('go 안녕');
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(calls, [['type', 'go '], ['paste', 'MetaLeft'], ['payload', '안녕']]);
});

test('text router merges Hangul typed while a paste waits and spaces pastes apart', async () => {
  let now = 0;
  const waits = [];
  let releaseWait;
  const calls = [];
  let mark = 0;
  const input = {
    queueMark: () => mark,
    sendRawText: (t) => calls.push(['type', t]),
    pasteText: (payload, mod) => {
      mark++;
      calls.push(['paste', mod]);
      payload.then((p) => calls.push(['payload', p.text]));
      return true;
    },
  };
  const route = createTextRouter({
    input,
    getHost: () => ({ platform: 'windows' }),
    isEnabled: () => true,
    gapMs: 2400,
    now: () => now,
    sleep: (ms) => {
      waits.push(ms);
      return new Promise((r) => { releaseWait = r; });
    },
  });
  route('안');
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(calls, [['paste', 'ControlLeft'], ['payload', '안']]);
  now = 1000;
  route('녕');
  route('하세요');
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(waits, [1400]);
  now = 2400;
  releaseWait();
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(calls.slice(2), [['paste', 'ControlLeft'], ['payload', '녕하세요']]);
});

test('changeSince returns Backspaces for the changed tail and the new suffix', () => {
  assert.deepEqual(changeSince('', '한'), { erase: 0, text: '한' });
  assert.deepEqual(changeSince('한', '한글'), { erase: 0, text: '글' });
  assert.deepEqual(changeSince('하', '한'), { erase: 1, text: '한' });
  assert.deepEqual(changeSince('한글', '한'), { erase: 1, text: '' });
});

function liveHarness() {
  const clock = fakeClock();
  const sent = [];
  let value = '';
  const typer = new LiveTyper({
    getValue: () => value,
    setValue: (v) => { value = v; },
    sendText: (t) => sent.push('text:' + t),
    keyTap: (c) => sent.push('key:' + c),
    ...clock,
  });
  return { clock, sent, typer, set: (v) => { value = v; }, get value() { return value; } };
}

test('LiveTyper sends each committed syllable as soon as it is typed', () => {
  const h = liveHarness();
  h.set('한');
  h.typer.sync(true);
  h.set('한글');
  h.typer.sync(true);
  assert.deepEqual(h.sent, ['text:한', 'text:글']);
});

test('LiveTyper holds a trailing loose jamo until the next input or 450 ms', () => {
  const h = liveHarness();
  for (const v of ['ㅎ', 'ㅎㅏ', 'ㅎㅏㄴ']) {
    h.set(v);
    h.typer.sync(true);
  }
  assert.deepEqual(h.sent, [], 'the last syllable can still change, so nothing is sent yet');
  h.set('ㅎㅏㄴㄱㅡ');
  h.typer.sync(true);
  assert.deepEqual(h.sent, ['text:한'], 'the previous syllable is final once the next one starts');
  h.clock.advance(450);
  assert.deepEqual(h.sent, ['text:한', 'text:그'], 'a pause sends the last syllable');
});

test('LiveTyper erases on the remote side when the box is edited', () => {
  const h = liveHarness();
  h.set('abc');
  h.typer.sync();
  h.set('ab');
  h.typer.sync(true);
  h.set('abx');
  h.typer.sync(true);
  assert.deepEqual(h.sent, ['text:abc', 'key:Backspace', 'text:x']);
});

test('LiveTyper waits while the IME composes and clears the box after a pause', () => {
  const h = liveHarness();
  h.typer.composing = true;
  h.set('한');
  h.typer.sync(true);
  assert.deepEqual(h.sent, []);
  h.typer.composing = false;
  h.typer.sync();
  assert.deepEqual(h.sent, ['text:한']);
  h.clock.advance(3500);
  assert.equal(h.value, '');
  assert.equal(h.typer.committed, '');
});

// --- 2-set (dubeolsik) key typing -----------------------------------------

const letters = (keys) => keys.map(([code, shift]) => (shift ? code.slice(3) : code.slice(3).toLowerCase())).join('');

test('hangulKeys spells syllables as dubeolsik keys, with Shift for tense consonants', () => {
  assert.equal(letters(hangulKeys('한')), 'gks');
  assert.equal(letters(hangulKeys('글')), 'rmf');
  assert.equal(letters(hangulKeys('까')), 'Rk');
  assert.equal(letters(hangulKeys('왜')), 'dho');
  assert.equal(letters(hangulKeys('닭')), 'ekfr');
  assert.equal(letters(hangulKeys('얘')), 'dO');
  assert.equal(letters(hangulKeys('ㅋ')), 'z');
  assert.equal(hangulKeys('a'), null);
  assert.deepEqual(hangulKeys('쌀')[0], ['KeyT', true]);
});

test('keySegments groups Korean keys, Latin keys and raw text; digits stay with neighbours', () => {
  const segs = keySegments('메이플 2 go! 😀');
  assert.deepEqual(segs.map((s) => [s.kind, s.text]), [
    ['ko', '메이플 2 '],
    ['latin', 'go! '],
    ['raw', '😀'],
  ]);
  assert.deepEqual(segs[0].keys.at(-2), ['Digit2', false]);
  assert.deepEqual(keySegments('12').map((s) => s.kind), ['any']);
});

function fakeSource(initial, { failSelect = false } = {}) {
  const log = [];
  let id = initial;
  return {
    log,
    get current() { return id; },
    async get() { log.push('get'); return id; },
    async select(next) {
      log.push('select ' + next);
      if (failSelect) return false;
      id = next;
      return true;
    },
  };
}

function manualTimers() {
  const timers = [];
  return {
    setTimer: (fn, ms) => { const t = { fn, ms, done: false }; timers.push(t); return t; },
    clearTimer: (t) => { if (t) t.done = true; },
    fire() { for (const t of timers.splice(0)) if (!t.done) t.fn(); },
    pending: () => timers.filter((t) => !t.done).length,
  };
}
const tick = () => new Promise((r) => setTimeout(r, 10));

test('key typer switches to Korean once per burst, then restores the source when idle', async () => {
  const h = createInputHarness();
  const source = fakeSource(LATIN_SOURCE);
  const timers = manualTimers();
  const typer = createKeyTyper({ input: h.input, source, sleep: async () => {}, ...timers });
  assert.equal(typer.type('한'), true);
  await tick();
  typer.type('글 A');
  await tick();
  assert.deepEqual(source.log, ['get', 'select ' + KOREAN_SOURCE, 'select ' + LATIN_SOURCE]);
  assert.equal(timers.pending(), 1);
  const downs = h.sent.filter((e) => e.type === 'key' && e.action === 'down').map((e) => e.code + (e.modifiers & 1 ? '+S' : ''));
  assert.deepEqual(downs, ['KeyG', 'KeyK', 'KeyS', 'KeyR', 'KeyM', 'KeyF', 'Space', 'ShiftLeft+S', 'KeyA+S']);
  assert.ok(!h.sent.some((e) => e.type === 'text'));
  typer.type('가');
  await tick();
  timers.fire();
  await tick();
  assert.deepEqual(source.log.slice(3), ['select ' + KOREAN_SOURCE, 'select ' + LATIN_SOURCE]);
  assert.equal(source.current, LATIN_SOURCE);
  assert.equal(typer.active, false);
});

test('key typer commits the composition before Backspace so whole syllables are erased', async () => {
  const h = createInputHarness();
  const source = fakeSource(LATIN_SOURCE);
  const timers = manualTimers();
  const typer = createKeyTyper({ input: h.input, source, sleep: async () => {}, ...timers });
  typer.type('한');
  await tick();
  h.sent.length = 0;
  h.input.keyTap('Backspace');
  await tick();
  assert.deepEqual(source.log, ['get', 'select ' + KOREAN_SOURCE, 'select ' + LATIN_SOURCE]);
  assert.deepEqual(h.sent.filter((e) => e.type === 'key').map((e) => e.action + ':' + e.code), ['down:Backspace', 'up:Backspace']);
  h.input.keyTap('Backspace');
  await tick();
  assert.equal(source.log.length, 3);
});

test('key typer commits through ABC and returns to Korean when Korean was already on', async () => {
  const h = createInputHarness();
  const source = fakeSource(KOREAN_SOURCE);
  const timers = manualTimers();
  const typer = createKeyTyper({ input: h.input, source, sleep: async () => {}, ...timers });
  typer.type('가');
  await tick();
  timers.fire();
  await tick();
  assert.deepEqual(source.log, ['get', 'select ' + LATIN_SOURCE, 'select ' + KOREAN_SOURCE]);
});

test('key typer falls back to text and reports when the source cannot switch', async () => {
  const h = createInputHarness();
  const source = fakeSource(LATIN_SOURCE, { failSelect: true });
  let unsupported = 0;
  const typer = createKeyTyper({ input: h.input, source, sleep: async () => {}, onUnsupported: () => unsupported++, ...manualTimers() });
  typer.type('가');
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(unsupported, 1);
  assert.deepEqual(h.sent.filter((e) => e.type === 'text'), [{ type: 'text', text: '가' }]);
});

test('key typing keeps order with keys queued before and after it', async () => {
  const h = createInputHarness();
  const source = fakeSource(LATIN_SOURCE);
  let release;
  source.get = async () => { await new Promise((r) => (release = r)); return LATIN_SOURCE; };
  const typer = createKeyTyper({ input: h.input, source, sleep: async () => {}, ...manualTimers() });
  h.input.keyTap('Backspace');
  typer.type('가');
  h.input.keyTap('Enter');
  await new Promise((r) => setTimeout(r, 0));
  release();
  await new Promise((r) => setTimeout(r, 10));
  const downs = h.sent.filter((e) => e.type === 'key' && e.action === 'down').map((e) => e.code);
  assert.deepEqual(downs, ['Backspace', 'KeyR', 'KeyK', 'Enter']);
});

test('text router hands everything to the key typer in keys mode', () => {
  const typed = [];
  const input = { queueMark: () => 0, sendRawText: () => assert.fail('raw'), pasteText: () => assert.fail('paste') };
  const route = createTextRouter({ input, strategy: () => 'keys', keyTyper: { type: (t) => typed.push(t) } });
  route('hi 한글');
  assert.deepEqual(typed, ['hi 한글']);
});

// Soft keyboard outside game Hangul mode: keys, not text events.
function plainSetup({ source, latched = false, ...opts } = {}) {
  const h = createInputHarness();
  const timers = manualTimers();
  const waits = [];
  const keyTyper = createKeyTyper({ input: h.input, source, sleep: async (ms) => { waits.push(ms); }, ...timers, ...opts });
  h.input.setTextSender(createTextRouter({ input: h.input, strategy: () => 'raw', keyTyper, hasLatched: () => latched }));
  const wire = () => h.sent.map((e) => (e.type === 'text' ? 'text:' + e.text : e.action + ':' + e.code));
  return { h, timers, waits, wire };
}

test('soft keyboard digit is a held key press and never touches the input source', async () => {
  const source = fakeSource(KOREAN_SOURCE);
  const { h, waits, wire } = plainSetup({ source });
  h.input.sendText('1');
  await tick();
  assert.deepEqual(wire(), ['down:Digit1', 'up:Digit1']);
  assert.equal(waits[0], 60);
  h.sent.length = 0;
  h.input.sendText('!');
  await tick();
  assert.deepEqual(wire(), ['down:ShiftLeft', 'down:Digit1', 'up:Digit1', 'up:ShiftLeft']);
  assert.deepEqual(source.log, []);
});

test('soft keyboard letters are keys; Hangul stays text and order is kept', async () => {
  const source = fakeSource(LATIN_SOURCE);
  const { h, wire } = plainSetup({ source });
  h.input.sendText('a');
  h.input.sendText('한글');
  h.input.sendText('b2😀');
  await tick();
  assert.deepEqual(wire(), ['down:KeyA', 'up:KeyA', 'text:한글', 'down:KeyB', 'up:KeyB', 'down:Digit2', 'up:Digit2', 'text:😀']);
  assert.deepEqual(source.log, ['get']);
});

test('letters while the remote is in Hangul: switched off and back, or sent as text on a Mac', async () => {
  const win = fakeSource(KOREAN_SOURCE);
  const a = plainSetup({ source: win });
  a.h.input.sendText('a');
  await tick();
  assert.deepEqual(a.wire(), ['down:KeyA', 'up:KeyA']);
  a.timers.fire();
  await tick();
  assert.deepEqual(win.log, ['get', 'select ' + LATIN_SOURCE, 'select ' + KOREAN_SOURCE]);

  const mac = fakeSource(KOREAN_SOURCE);
  const b = plainSetup({ source: mac, canSwitchForPlain: () => false });
  b.h.input.sendText('a');
  await tick();
  assert.deepEqual(b.wire(), ['text:a']);
  b.timers.fire();
  await tick();
  assert.deepEqual(mac.log, ['get']);
});

test('a host with keyText gets real keys that carry their character, no source switch', async () => {
  const source = Object.assign(fakeSource(KOREAN_SOURCE), { keyText: true });
  const { h, wire } = plainSetup({ source, canSwitchForPlain: () => false });
  h.input.sendText('a');
  h.input.sendText('B `');
  h.input.sendText('한');
  await tick();
  assert.deepEqual(h.sent.filter((e) => e.type === 'key' && e.action === 'down').map((e) => [e.code, e.char, e.modifiers]), [
    ['KeyA', 'a', 0], ['ShiftLeft', undefined, 1], ['KeyB', 'B', 1], ['Space', undefined, 0], ['Backquote', '`', 0],
  ]);
  assert.equal(wire().at(-1), 'text:한');
  assert.deepEqual(source.log, []);
  // A held Alt makes it a shortcut: plain key.
  h.sent.length = 0;
  h.input.keyDown('AltLeft');
  h.input.sendText('a');
  await tick();
  assert.ok(h.sent.some((e) => e.code === 'KeyA') && h.sent.every((e) => !e.char));
});

test('a key with a character goes as JSON; other keys stay binary', () => {
  const frames = [];
  const channel = { readyState: 'open', bufferedAmount: 0, addEventListener() {}, send: (d) => frames.push(typeof d === 'string' ? JSON.parse(d) : 'binary') };
  const send = inputSender(channel, null);
  send({ type: 'key', action: 'down', code: 'KeyA', modifiers: 0, repeat: false });
  send({ type: 'key', action: 'down', code: 'KeyA', modifiers: 0, repeat: false, char: 'a' });
  assert.deepEqual(frames, ['binary', { type: 'key', action: 'down', code: 'KeyA', modifiers: 0, repeat: false, char: 'a' }]);
});

test('letters are still keys when the host cannot tell its input source', async () => {
  const source = fakeSource(LATIN_SOURCE);
  const a = plainSetup({ source, canReadSource: () => false });
  a.h.input.sendText('a');
  await tick();
  assert.deepEqual(a.wire(), ['down:KeyA', 'up:KeyA']);
  assert.deepEqual(source.log, []);
  const broken = { get: async () => { throw new Error('500'); }, select: async () => false };
  const b = plainSetup({ source: broken });
  b.h.input.sendText('a');
  await tick();
  assert.deepEqual(b.wire(), ['down:KeyA', 'up:KeyA']);
});

test('long text, and a word typed under a latched modifier, go as one text event', async () => {
  const a = plainSetup({ source: fakeSource(LATIN_SOURCE) });
  const long = 'a'.repeat(201);
  a.h.input.sendText(long);
  await tick();
  assert.deepEqual(a.wire(), ['text:' + long]);
  const b = plainSetup({ source: fakeSource(LATIN_SOURCE), latched: true });
  b.h.input.sendText('quit');
  await tick();
  assert.deepEqual(b.wire(), ['text:quit']);
});

test('releaseAll during a held soft-keyboard key lifts it once', async () => {
  let release;
  const { h, wire } = plainSetup({ source: fakeSource(LATIN_SOURCE), sleep: () => new Promise((r) => (release = r)) });
  h.input.sendText('1');
  await tick();
  assert.deepEqual(wire(), ['down:Digit1']);
  h.input.releaseAll();
  release();
  await tick();
  assert.deepEqual(wire(), ['down:Digit1', 'up:Digit1']);
});

// --- Game mode layout --------------------------------------------------------

test('keyLabel names keys the way they appear on a keyboard', () => {
  assert.equal(keyLabel('AltLeft'), 'Alt');
  assert.equal(keyLabel('KeyZ'), 'Z');
  assert.equal(keyLabel('Digit7'), '7');
  assert.equal(keyLabel('F5'), 'F5');
  assert.equal(keyLabel('ControlLeft'), 'Ctrl');
});

test('normalizeGameKeys drops unknown codes and duplicates and caps the count', () => {
  assert.deepEqual(normalizeGameKeys(['AltLeft', 'KeyZ', 'KeyZ', 'Bogus', '../x']), ['AltLeft', 'KeyZ']);
  assert.equal(normalizeGameKeys('AltLeft'), null);
  const many = Array.from({ length: 30 }, (_, i) => 'Key' + String.fromCharCode(65 + (i % 26)));
  assert.ok(normalizeGameKeys([...many, 'F1', 'F2', 'F3', 'F4', 'F5']).length <= MAX_GAME_KEYS);
});

test('every key in the picker can be added (no cap below the full key list)', () => {
  const all = GAME_KEY_GROUPS.flatMap(([, codes]) => codes);
  assert.equal(MAX_GAME_KEYS, all.length + MAX_MACROS, 'every key plus every made button');
  assert.deepEqual(normalizeGameKeys(all), all);
  const pos = Object.fromEntries([...all, PAD_CROSS].map((c, i) => [c, [i / 100, 0.5]]));
  assert.equal(Object.keys(normalizeGamePos(pos)).length, all.length + 1);
});

function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) };
}
function fakeLayoutServer({ storeUrl = 'https://studio.example:7444/hkt/game-layout', keys = null, down = false } = {}) {
  const state = { keys, puts: [] };
  const json = (status, body) => ({ ok: status < 300, status, json: async () => structuredClone(body) });
  const doc = (rev) => ({ keys: state.keys, pad: state.pad ?? null, pos: state.pos ?? null, macros: state.macros ?? null, profiles: state.profiles ?? null, rev });
  const fetchImpl = async (url, opts = {}) => {
    if (url === '/hkt-config.json') return storeUrl ? json(200, { layoutStore: storeUrl }) : json(404, {});
    if (down) throw new Error('offline');
    if (opts.method === 'PUT') {
      const body = JSON.parse(opts.body);
      if ('keys' in body) {
        state.puts.push(body.keys);
        state.keys = body.keys;
      }
      if ('pad' in body) state.pad = body.pad;
      if ('pos' in body) state.pos = body.pos;
      if ('macros' in body) state.macros = body.macros;
      if ('profiles' in body) state.profiles = body.profiles;
      return json(200, doc(state.puts.length));
    }
    return json(200, doc(0));
  };
  return { state, fetchImpl };
}

test('layout sync: two devices share one layout through the store', async () => {
  const server = fakeLayoutServer({ keys: ['AltLeft'] });
  const phone = createLayoutSync({ fetchImpl: server.fetchImpl, storage: memoryStorage(), base: 'https://pc.example:7443/' });
  const tablet = createLayoutSync({ fetchImpl: server.fetchImpl, storage: memoryStorage(), base: 'https://mac.example:7444/' });
  assert.deepEqual(await phone.pull(), { keys: ['AltLeft'], shared: true });
  assert.deepEqual(await phone.push(['AltLeft', 'KeyZ']), { keys: ['AltLeft', 'KeyZ'], shared: true });
  assert.deepEqual(await tablet.pull(), { keys: ['AltLeft', 'KeyZ'], shared: true });
});

test('layout sync: an empty store is seeded from this device', async () => {
  const server = fakeLayoutServer({ keys: null });
  const sync = createLayoutSync({ fetchImpl: server.fetchImpl, storage: memoryStorage(), base: 'https://pc.example/' });
  assert.deepEqual(await sync.pull(), { keys: DEFAULT_GAME_KEYS, shared: true });
  assert.deepEqual(server.state.puts, [DEFAULT_GAME_KEYS]);
});

test('layout sync: offline or no store keeps the cached layout and says it is not shared', async () => {
  const storage = memoryStorage();
  const offline = fakeLayoutServer({ down: true });
  const sync = createLayoutSync({ fetchImpl: offline.fetchImpl, storage, base: 'https://pc.example/' });
  assert.deepEqual(await sync.push(['KeyX']), { keys: ['KeyX'], shared: false });
  assert.deepEqual(await sync.pull(), { keys: ['KeyX'], shared: false });
  const none = createLayoutSync({ fetchImpl: fakeLayoutServer({ storeUrl: null }).fetchImpl, storage: memoryStorage() });
  assert.deepEqual(await none.pull(), { keys: DEFAULT_GAME_KEYS, shared: false });
});

test('layout sync: an edit keeps buttons another device added meanwhile', async () => {
  const server = fakeLayoutServer({ keys: ['AltLeft'] });
  const phone = createLayoutSync({ fetchImpl: server.fetchImpl, storage: memoryStorage(), base: 'https://pc.example/' });
  await phone.pull();
  server.state.keys = ['AltLeft', 'KeyK']; // added elsewhere
  const result = await phone.update((keys) => [...keys, 'KeyZ']);
  assert.deepEqual(result.keys, ['AltLeft', 'KeyK', 'KeyZ']);
  const removed = await phone.update((keys) => keys.filter((k) => k !== 'KeyZ'));
  assert.deepEqual(removed.keys, ['AltLeft', 'KeyK']);
});

// --- Window mode ---------------------------------------------------------------

test('pickDisplay uses the streamed display id, else the main display', () => {
  const displays = [{ id: 'aaa', main: true, x: 0, y: 0, w: 1920, h: 1080 }, { id: 'bbb', main: false, x: 1920, y: 0, w: 1280, h: 800 }];
  assert.equal(pickDisplay(displays, 'BBB').id, 'bbb');
  assert.equal(pickDisplay(displays, '').id, 'aaa');
  assert.equal(pickDisplay([], 'x'), null);
});

test('windowFraction maps a window to fractions of its display and clips it', () => {
  const display = { x: 1920, y: 0, w: 1280, h: 800 };
  assert.deepEqual(windowFraction({ x: 2240, y: 200, w: 640, h: 400 }, display), { x: 0.25, y: 0.25, w: 0.5, h: 0.5 });
  const clipped = windowFraction({ x: 1800, y: -50, w: 440, h: 450 }, display);
  assert.deepEqual(clipped, { x: 0, y: 0, w: 320 / 1280, h: 400 / 800 });
  assert.equal(windowFraction({ x: 0, y: 0, w: 800, h: 600 }, display), null);
});

test('zoomForRect fits the window in the viewport and centres it', () => {
  const viewport = { left: 0, top: 0, width: 390, height: 844 };
  const frame = { left: 0, top: 312, width: 390, height: 219.375 }; // 16:9 stream fitted, scale 1
  const plan = zoomForRect(frame, viewport, 1, { x: 0.25, y: 0.25, w: 0.5, h: 0.5 }, 1);
  assert.equal(plan.scale, 2);
  assert.deepEqual(plan.anchor, { x: 195, y: 312 + 219.375 / 2 });
  assert.deepEqual(plan.target, { x: 195, y: 422 });
  // Already zoomed 2x: base size is frame / scale.
  const again = zoomForRect({ left: -195, top: 202, width: 780, height: 438.75 }, viewport, 2, { x: 0, y: 0, w: 0.25, h: 0.25 }, 1);
  assert.equal(again.scale, 4);
});

test('cropInset keeps only the window rectangle of the video', () => {
  assert.equal(cropInset({ x: 0.25, y: 0.1, w: 0.5, h: 0.6 }), 'inset(10.000% 25.000% 30.000% 25.000%)');
  assert.equal(cropInset({ x: 0, y: 0, w: 1, h: 1 }), 'inset(0.000% 0.000% 0.000% 0.000%)');
  assert.equal(cropInset(null), '');
});

const pad = ({ buttons = [], axes = [0, 0, 0, 0, 0, 0], index = 0, connected = true } = {}) => ({
  index, connected, mapping: 'standard', id: 'Test Pad',
  axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: buttons.includes(i), value: buttons.includes(i) ? 1 : 0 })),
});

test('normalizePadMap keeps valid joystick ids and key codes only', () => {
  assert.deepEqual(normalizePadMap({ b0: 'AltLeft', 'a4-': 'ArrowLeft', b99x: 'KeyZ', b1: 'Bogus', 'a5+': 'KeyQ', b2: 'MouseLeft' }), { b0: 'AltLeft', 'a4-': 'ArrowLeft', 'a5+': 'KeyQ', b2: 'MouseLeft' });
  // Stick axes 0-3 move the mouse, so old stick-to-arrow entries are dropped.
  assert.deepEqual(normalizePadMap({ 'a0-': 'ArrowLeft', 'a3+': 'KeyS', b0: 'AltLeft' }), { b0: 'AltLeft' });
  assert.equal(normalizePadMap(['b0']), null);
  assert.equal(normalizePadMap(null), null);
});

test('padInputLabel names standard buttons and stick directions', () => {
  assert.equal(padInputLabel('b0'), 'A');
  assert.equal(padInputLabel('b12'), 'D-pad ↑');
  assert.equal(padInputLabel('a0-'), 'L ←');
  assert.equal(padInputLabel('a3+'), 'R ↓');
  assert.equal(padInputLabel('b3', false), '#3');
});

test('readPadInputs: buttons; extra axes with hysteresis; sticks and hat rest ignored', () => {
  assert.deepEqual([...readPadInputs(pad({ buttons: [0, 12] }))].sort(), ['b0', 'b12']);
  assert.deepEqual([...readPadInputs(pad({ axes: [-0.9, 0.9, 0, 0, 0, 0] }))], [], 'sticks are for the mouse');
  const left = readPadInputs(pad({ axes: [0, 0, 0, 0, -0.8, 0] }));
  assert.deepEqual([...left], ['a4-']);
  // Drifting back to -0.4 stays on (above the 0.35 release line), -0.2 lets go.
  assert.deepEqual([...readPadInputs(pad({ axes: [0, 0, 0, 0, -0.4, 0] }), left)], ['a4-']);
  assert.deepEqual([...readPadInputs(pad({ axes: [0, 0, 0, 0, -0.2, 0] }), left)], []);
  assert.deepEqual([...readPadInputs(pad({ axes: [0, 0, 0, 0, -0.4, 0] }))], []);
  assert.deepEqual([...readPadInputs(pad({ axes: [0, 0, 0, 0, 0, 3.2857] }))], [], 'hat switch at rest');
});

test('stickVector: left stick only, dead zone, squared curve', () => {
  assert.deepEqual(stickVector(pad({ axes: [0.1, -0.1, 0, 0] })), { x: 0, y: 0 });
  const full = stickVector(pad({ axes: [1, 0, 0, 0] }));
  assert.ok(Math.abs(full.x - 1) < 1e-9 && full.y === 0);
  const half = stickVector(pad({ axes: [0.575, 0, 0, 0] }));
  assert.ok(half.x > 0.2 && half.x < 0.3, 'half tilt is slower than linear: ' + half.x);
  assert.deepEqual(stickVector(pad({ axes: [0, 0, 1, 1] })), { x: 0, y: 0 }, 'right stick does not move the mouse');
  const r = stickVector(pad({ axes: [0, 0, 1, 0] }), 0.15, [[2, 3]]);
  assert.ok(Math.abs(r.x - 1) < 1e-9);
});

test('scrollVector: right stick, snaps to the main direction', () => {
  assert.deepEqual(scrollVector(pad({ axes: [1, 1, 0, 0] })), { x: 0, y: 0 }, 'left stick does not scroll');
  assert.deepEqual(scrollVector(pad({ axes: [0, 0, 0.12, -0.12] })), { x: 0, y: 0 }, 'dead zone');
  const up = scrollVector(pad({ axes: [0, 0, 0.3, -1] }));
  assert.equal(up.x, 0, 'crooked up push scrolls only vertically');
  assert.ok(up.y < -0.9);
  const right = scrollVector(pad({ axes: [0, 0, 1, 0.2] }));
  assert.ok(right.x > 0.9 && right.y === 0);
  const diag = scrollVector(pad({ axes: [0, 0, 0.7, 0.7] }));
  assert.ok(diag.x > 0 && diag.y > 0, 'a true diagonal scrolls both ways');
});

test('wheel pacer sends whole pixels at most every interval and keeps the remainder', () => {
  const sent = [];
  const w = createWheelPacer({ send: (dx, dy) => sent.push([dx, dy]), rate: 1000, interval: 40 });
  w.add(0, 1, 16, 0); // 16 px
  assert.deepEqual(sent.splice(0), [[0, 16]]);
  w.add(0, 1, 16, 16); // within 40 ms: held
  w.add(0, 1, 16, 32);
  assert.deepEqual(sent.splice(0), []);
  w.add(0, 1, 16, 48);
  assert.deepEqual(sent.splice(0), [[0, 48]], 'held pixels arrive together');
  w.add(0.5, -0.0005, 1, 100); // 0.5 px, -0.0005 px
  assert.deepEqual(sent.splice(0), [], 'fractions wait');
  w.add(0.6, 0, 1, 110);
  assert.deepEqual(sent.splice(0), [[1, 0]]);
  w.reset();
  w.add(0.9, 0, 1, 200);
  assert.deepEqual(sent.splice(0), [], 'reset drops the remainder');
});

function padHarness(map = { ...DEFAULT_PAD_MAP }) {
  const log = [];
  const learned = [];
  const held = new HeldKeys({ down: (c) => log.push('down:' + c), up: (c) => log.push('up:' + c), minTap: 0 });
  const state = { map, blocked: false };
  const moves = [];
  const scrolls = [];
  const driver = createPadDriver({
    getMap: () => state.map,
    press: (o, c) => held.press(o, c),
    release: (o) => held.release(o),
    move: (x, y, dt) => moves.push([x, y, dt]),
    scroll: (x, y, dt) => { if (x || y) scrolls.push([x, y, dt]); },
    isBlocked: () => state.blocked,
    onLearn: (id) => learned.push(id),
  });
  return { log, learned, state, driver, moves, scrolls };
}

test('pad driver presses and releases mapped keys; two inputs can share one key', () => {
  const { log, driver } = padHarness({ ...DEFAULT_PAD_MAP, 'a4-': 'ArrowLeft' });
  driver.poll([pad({ buttons: [0] })]);
  driver.poll([pad()]);
  assert.deepEqual(log.splice(0), ['down:AltLeft', 'up:AltLeft']);
  driver.poll([pad({ axes: [0, 0, 0, 0, -0.9, 0] })]);
  driver.poll([pad({ axes: [0, 0, 0, 0, -0.9, 0], buttons: [14] })]);
  driver.poll([pad({ buttons: [14] })]);
  assert.deepEqual(log.splice(0), ['down:ArrowLeft'], 'one key down while either holds it');
  driver.poll([pad()]);
  assert.deepEqual(log.splice(0), ['up:ArrowLeft']);
  driver.poll([pad({ buttons: [5] })]);
  assert.deepEqual(log.splice(0), [], 'unmapped button sends nothing');
});

test('pad driver: left stick moves the mouse, right stick scrolls, no keys; blocked or learning does neither', () => {
  const { log, moves, scrolls, state, driver } = padHarness();
  driver.poll([pad({ axes: [1, 0, 0, 0] })], 16);
  driver.poll([pad({ axes: [0, -1, 0, 0] })], 400);
  assert.deepEqual(log, [], 'no keys from sticks');
  assert.deepEqual(moves.splice(0), [[1, 0, 16], [0, -1, 50]], 'dt is capped at 50 ms');
  assert.deepEqual(scrolls, []);
  driver.poll([pad({ axes: [0, 0, 0, -1] })], 16);
  assert.deepEqual(moves, [], 'right stick does not move the mouse');
  assert.deepEqual(scrolls.splice(0), [[0, -1, 16]]);
  state.blocked = true;
  driver.poll([pad({ axes: [0, 0, 0, -1] })], 16);
  state.blocked = false;
  assert.deepEqual(scrolls, [], 'blocked does not scroll');
  driver.poll([pad({ axes: [0.05, 0.05, 0, 0] })]);
  assert.deepEqual(moves, [], 'resting stick does not move');
  state.blocked = true;
  driver.poll([pad({ axes: [1, 0, 0, 0] })]);
  state.blocked = false;
  driver.learn(true);
  driver.poll([pad({ axes: [1, 0, 0, 0] })]);
  assert.deepEqual(moves, []);
  assert.equal(driver.learning, true, 'a stick does not end detect mode');
});

test('pad driver: disconnect and releaseAll let keys go; blocked sends nothing', () => {
  const { log, state, driver } = padHarness();
  driver.poll([pad({ buttons: [0] })]);
  driver.poll([]);
  assert.deepEqual(log.splice(0), ['down:AltLeft', 'up:AltLeft']);
  driver.poll([pad({ buttons: [12] })]);
  driver.releaseAll();
  assert.deepEqual(log.splice(0), ['down:ArrowUp', 'up:ArrowUp']);
  state.blocked = true;
  driver.poll([pad()]);
  driver.poll([pad({ buttons: [0] })]);
  assert.deepEqual(log.splice(0), []);
});

test('pad driver learn mode: the next new input is captured, not sent', () => {
  const { log, learned, state, driver } = padHarness();
  driver.poll([pad({ buttons: [0] })]); // held before learning
  driver.learn(true);
  assert.deepEqual(log.splice(0), ['down:AltLeft', 'up:AltLeft'], 'learning releases held keys');
  driver.poll([pad({ buttons: [0] })]);
  assert.deepEqual(learned, [], 'a button already held does not count');
  driver.poll([pad({ buttons: [0, 5] })]);
  assert.deepEqual(learned, ['b5']);
  assert.equal(driver.learning, false);
  assert.deepEqual(log.splice(0), []);
  state.map = { ...state.map, b5: 'KeyZ' };
  driver.poll([pad({ buttons: [0] })]);
  driver.poll([pad({ buttons: [0, 5] })]);
  assert.deepEqual(log.splice(0), ['down:KeyZ']);
});

test('layout sync: joystick map is shared and leaves game buttons alone', async () => {
  const server = fakeLayoutServer({ keys: ['AltLeft', 'KeyK'] });
  const phone = createLayoutSync({ fetchImpl: server.fetchImpl, storage: memoryStorage(), base: 'https://phone.example/' });
  const pc = createLayoutSync({ fetchImpl: server.fetchImpl, storage: memoryStorage(), base: 'https://pc.example/' });
  assert.deepEqual(await phone.pullPad(), { pad: DEFAULT_PAD_MAP, shared: true }, 'no stored map = defaults');
  const saved = await phone.updatePad((map) => ({ ...map, b5: 'KeyZ' }));
  assert.equal(saved.pad.b5, 'KeyZ');
  assert.equal((await pc.pullPad()).pad.b5, 'KeyZ');
  assert.deepEqual(server.state.keys, ['AltLeft', 'KeyK'], 'game buttons untouched');
  server.state.pad = { ...server.state.pad, b4: 'KeyQ' }; // changed elsewhere
  const removed = await pc.updatePad((map) => { delete map.b5; return map; });
  assert.equal(removed.pad.b5, undefined);
  assert.equal(removed.pad.b4, 'KeyQ');
});

test('layout sync: joystick map falls back to this device when the store is down', async () => {
  const storage = memoryStorage();
  const sync = createLayoutSync({ fetchImpl: fakeLayoutServer({ down: true }).fetchImpl, storage, base: 'https://phone.example/' });
  const result = await sync.updatePad(() => ({ b0: 'Space' }));
  assert.deepEqual(result, { pad: { b0: 'Space' }, shared: false });
  assert.deepEqual((await sync.pullPad()).pad, { b0: 'Space' });
});

test('moveGameKey moves one key and keeps the rest in order', () => {
  const keys = ['AltLeft', 'KeyN', 'KeyI', 'KeyK'];
  assert.deepEqual(moveGameKey(keys, 'KeyK', 0), ['KeyK', 'AltLeft', 'KeyN', 'KeyI']);
  assert.deepEqual(moveGameKey(keys, 'AltLeft', 2), ['KeyN', 'KeyI', 'AltLeft', 'KeyK']);
  assert.deepEqual(moveGameKey(keys, 'KeyN', 99), ['AltLeft', 'KeyI', 'KeyK', 'KeyN'], 'clamped to the end');
  assert.deepEqual(moveGameKey(keys, 'KeyZ', 0), keys, 'unknown key: unchanged');
  assert.deepEqual(keys, ['AltLeft', 'KeyN', 'KeyI', 'KeyK'], 'input not mutated');
});

test('undo stack returns earlier layouts, skipping ones equal to the current', () => {
  const u = createUndoStack(3);
  assert.equal(u.pop(['A']), null);
  u.push(['A']);
  u.push(['A']);
  assert.equal(u.size, 1, 'same layout twice is one step');
  u.push(['A', 'B']);
  u.push(['B', 'A']);
  assert.deepEqual(u.pop(['B', 'A', 'C']), ['B', 'A']);
  assert.deepEqual(u.pop(['A', 'B']), ['A'], 'a step equal to the current layout is skipped');
  assert.equal(u.size, 0);
  for (const k of ['1', '2', '3', '4']) u.push([k]);
  assert.equal(u.size, 3, 'keeps at most max steps');
  assert.deepEqual(u.pop([]), ['4']);
});

test('undo stack also keeps joystick maps, ignoring key order', () => {
  const u = createUndoStack();
  u.push({ b0: 'KeyZ', b1: 'AltLeft' });
  u.push({ b1: 'AltLeft', b0: 'KeyZ' });
  assert.equal(u.size, 1, 'the same map written in another order is one step');
  u.push({});
  const kept = { b0: 'MouseLeft' };
  u.push(kept);
  kept.b0 = 'KeyX';
  assert.deepEqual(u.pop({ b0: 'MouseLeft' }), {}, 'a pushed map is a copy and equal maps are skipped');
  assert.deepEqual(u.pop({}), { b0: 'KeyZ', b1: 'AltLeft' });
  assert.equal(u.pop({}), null);
});

test('normalizeGamePos keeps known controls with on-screen fractions, sorted', () => {
  const pos = normalizeGamePos({ KeyZ: [0.5, 0.25], [PAD_CROSS]: [1.4, -0.2], AltLeft: [0.123456, 0.9], Bogus: [0.1, 0.1], KeyX: [0.1], KeyY: ['a', 1], KeyQ: [NaN, 0.5] });
  assert.deepEqual(Object.keys(pos), ['AltLeft', 'KeyZ', 'cross']);
  assert.deepEqual(pos.cross, [1, 0], 'clamped to the screen');
  assert.deepEqual(pos.AltLeft, [0.1235, 0.9], 'rounded');
  assert.equal(normalizeGamePos([1, 2]), null);
  assert.equal(normalizeGamePos(null), null);
});

test('layout sync: button positions are shared and leave keys and joystick alone', async () => {
  const server = fakeLayoutServer({ keys: ['AltLeft', 'KeyZ'] });
  const phone = createLayoutSync({ fetchImpl: server.fetchImpl, storage: memoryStorage(), base: 'https://phone.example/' });
  const pc = createLayoutSync({ fetchImpl: server.fetchImpl, storage: memoryStorage(), base: 'https://pc.example/' });
  assert.deepEqual(await phone.pullPos(), { pos: {}, shared: true }, 'nothing placed yet');
  const saved = await phone.updatePos((pos) => ({ ...pos, KeyZ: [0.5, 0.2] }));
  assert.deepEqual(saved, { pos: { KeyZ: [0.5, 0.2] }, shared: true });
  server.state.pos = { ...server.state.pos, cross: [0.1, 0.8] }; // moved elsewhere
  const both = await pc.updatePos((pos) => ({ ...pos, AltLeft: [0.9, 0.9] }));
  assert.deepEqual(both.pos, { AltLeft: [0.9, 0.9], KeyZ: [0.5, 0.2], cross: [0.1, 0.8] });
  assert.deepEqual(server.state.keys, ['AltLeft', 'KeyZ'], 'game buttons untouched');
  assert.equal(server.state.pad, undefined, 'joystick map untouched');
  const offline = createLayoutSync({ fetchImpl: fakeLayoutServer({ down: true }).fetchImpl, storage: memoryStorage(), base: 'https://phone.example/' });
  assert.deepEqual(await offline.updatePos(() => ({ KeyZ: [0.3, 0.3] })), { pos: { KeyZ: [0.3, 0.3] }, shared: false });
  assert.deepEqual((await offline.pullPos()).pos, { KeyZ: [0.3, 0.3] }, 'kept in this browser');
});

test('undo stack treats a game layout with positions as one step', () => {
  const undo = createUndoStack();
  undo.push({ keys: ['AltLeft'], pos: {} });
  undo.push({ pos: {}, keys: ['AltLeft'] });
  assert.equal(undo.size, 1);
  undo.push({ keys: ['AltLeft'], pos: { AltLeft: [0.5, 0.5] } });
  assert.deepEqual(undo.pop({ keys: ['AltLeft'], pos: { AltLeft: [0.5, 0.5] } }), { keys: ['AltLeft'], pos: {} });
});

const BOX = { width: 400, height: 800 };
const rectAt = (x, y, w = 64, h = 64) => ({ left: x - w / 2, top: y - h / 2, right: x + w / 2, bottom: y + h / 2 });
const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

test('snapPlacement leaves a control alone when nothing is near', () => {
  assert.deepEqual(snapPlacement({ x: 200, y: 400, w: 64, h: 64 }, [rectAt(60, 60)], BOX), { x: 200, y: 400 });
});

test('snapPlacement sticks a control next to a neighbor, touching with the gap and lined up', () => {
  // Dropped 10px right of where it would touch Z's right side, 5px low.
  const z = rectAt(200, 400);
  const p = snapPlacement({ x: 200 + 64 + 8 + 10, y: 405, w: 64, h: 64 }, [z], BOX, { gap: 8, snap: 16 });
  assert.deepEqual(p, { x: 272, y: 400 });
  // Below Z, left edges lined up.
  const q = snapPlacement({ x: 206, y: 400 + 64 + 8 + 6, w: 64, h: 64 }, [z], BOX, { gap: 8, snap: 16 });
  assert.deepEqual(q, { x: 200, y: 472 });
});

test('snapPlacement never lets controls overlap; it picks the nearest free spot', () => {
  const z = rectAt(200, 400);
  // Dropped right on top of Z, a bit to the left: it goes to Z's left side.
  const p = snapPlacement({ x: 190, y: 400, w: 64, h: 64 }, [z], BOX, { gap: 8, snap: 0 });
  assert.deepEqual(p, { x: 128, y: 400 });
  const mine = rectAt(p.x, p.y);
  assert.equal(overlaps(mine, z), false);
  // Squeezed between two controls and the screen edge, it still finds room.
  const others = [rectAt(32, 400), rectAt(104, 400), rectAt(68, 330)];
  const q = snapPlacement({ x: 60, y: 400, w: 64, h: 64 }, others, BOX, { gap: 8 });
  const qr = rectAt(q.x, q.y);
  for (const o of others) assert.equal(overlaps(qr, o), false);
  assert.ok(qr.left >= 0 && qr.top >= 0 && qr.right <= BOX.width && qr.bottom <= BOX.height);
});

test('snapPlacement keeps the control on screen and gives up gracefully when the screen is full', () => {
  assert.deepEqual(snapPlacement({ x: -50, y: 900, w: 64, h: 64 }, [], BOX), { x: 32, y: 768 });
  const full = [{ left: 0, top: 0, right: 400, bottom: 800 }];
  assert.deepEqual(snapPlacement({ x: 200, y: 400, w: 64, h: 64 }, full, BOX), { x: 200, y: 400 });
});

test('made buttons: a combo keeps known keys in order and clamps its timing', () => {
  assert.deepEqual(normalizeMacro({ kind: 'combo', label: ' 점프공격 ', steps: ['AltLeft', 'Bogus', 'ArrowLeft', 'KeyX'], gap: 10.4, hold: 99999 }), {
    kind: 'combo', label: '점프공격', steps: ['AltLeft', 'ArrowLeft', 'KeyX'], gap: 10, hold: 2000,
  });
  assert.equal(normalizeMacro({ kind: 'combo', steps: [] }), null, 'needs a key');
  assert.deepEqual(normalizeMacro({ kind: 'combo', steps: ['KeyA'] }), { kind: 'combo', label: '', steps: ['KeyA'], gap: 20, hold: 60 }, 'defaults');
  assert.equal(normalizeMacro({ kind: 'combo', steps: Array(40).fill('KeyA') }).steps.length, 16);
});

test('made buttons: a sentence keeps its text and Enter choice', () => {
  assert.deepEqual(normalizeMacro({ kind: 'text', text: '안녕하세요', enter: 'both' }), { kind: 'text', label: '', text: '안녕하세요', enter: 'both' });
  assert.equal(normalizeMacro({ kind: 'text', text: '' }), null);
  assert.equal(normalizeMacro({ kind: 'text', text: 'x', enter: 'twice' }).enter, 'none');
  assert.equal([...normalizeMacro({ kind: 'text', text: '가'.repeat(900) }).text].length, 500);
  assert.equal(normalizeMacro({ kind: 'beep' }), null);
});

test('made buttons: the list drops bad ids and entries, ids sort by number', () => {
  const map = normalizeMacros({ M10: { kind: 'text', text: 'b' }, M2: { kind: 'text', text: 'a' }, X1: { kind: 'text', text: 'c' }, M3: { kind: 'combo', steps: [] } });
  assert.deepEqual(Object.keys(map), ['M2', 'M10']);
  assert.equal(nextId('M', map), 'M1');
  assert.equal(nextId('M', { M1: 1, M2: 1 }), 'M3');
  assert.ok(isMacroId('M12') && !isMacroId('KeyM') && !isMacroId('M'));
});

test('made buttons: made ids sit in the key list and keep their spots', () => {
  assert.deepEqual(normalizeGameKeys(['AltLeft', 'M1', 'M1', 'M99', 'Mx']), ['AltLeft', 'M1', 'M99']);
  assert.deepEqual(normalizeGamePos({ M1: [0.2, 0.3], Mx: [0.1, 0.1] }), { M1: [0.2, 0.3] });
});

test('made buttons: labels fall back to the keys or the start of the sentence', () => {
  assert.equal(macroLabel({ kind: 'combo', label: '', steps: ['ControlLeft', 'KeyC'] }), 'Ctrl›C');
  assert.equal(macroLabel({ kind: 'combo', label: '', steps: ['KeyA', 'KeyB', 'KeyC', 'KeyD'] }), 'A›B›C…');
  assert.equal(macroLabel({ kind: 'text', label: '', text: '파티 구해요 레벨 200' }), '파티 구해…');
  assert.equal(macroLabel({ kind: 'text', label: '인사', text: '안녕' }), '인사');
});

test('combo: keys go down and up in order with the hold and the gap between', async () => {
  const log = [];
  let t = 0;
  const api = { alive: () => true, down: (c) => log.push([t, 'down', c]), up: (c) => log.push([t, 'up', c]) };
  const wait = async (ms) => { t += ms; };
  const m = { kind: 'combo', steps: ['KeyA', 'KeyB', 'KeyC'], gap: 20, hold: 60 };
  assert.equal(await runCombo(api, m, wait), true);
  assert.deepEqual(log, [
    [0, 'down', 'KeyA'], [60, 'up', 'KeyA'],
    [80, 'down', 'KeyB'], [140, 'up', 'KeyB'],
    [160, 'down', 'KeyC'], [220, 'up', 'KeyC'],
  ]);
  assert.equal(comboDuration(m), 220);
});

test('combo: stops when input is reset, never leaving a key down', async () => {
  const log = [];
  let n = 0;
  const api = { alive: () => n < 1, down: (c) => log.push('down ' + c), up: (c) => { log.push('up ' + c); n++; } };
  assert.equal(await runCombo(api, { steps: ['KeyA', 'KeyB'], gap: 0, hold: 0 }, async () => {}), false);
  assert.deepEqual(log, ['down KeyA', 'up KeyA']);
});

test('profiles: P0 always exists, others keep their own keys and spots', () => {
  assert.deepEqual(normalizeProfiles(null, '기본'), { P0: { name: '기본' } });
  const p = normalizeProfiles({ P0: { name: '메이플', keys: ['KeyA'] }, P2: { name: '보스', keys: ['KeyZ', 'Bogus'], pos: { KeyZ: [0.5, 0.5] } }, Q1: { name: 'x' } }, '기본');
  assert.deepEqual(p, { P0: { name: '메이플' }, P2: { name: '보스', keys: ['KeyZ'], pos: { KeyZ: [0.5, 0.5] } } });
});

test('layout sync: each profile keeps its own buttons and spots; P0 stays at the top level', async () => {
  const server = fakeLayoutServer({ keys: ['AltLeft'] });
  let active = 'P0';
  const phone = createLayoutSync({ fetchImpl: server.fetchImpl, storage: memoryStorage(), base: 'https://phone.example/', profile: () => active, defaultProfileName: '기본' });
  const saved = await phone.updateProfiles((list) => ({ ...list, P1: { name: '보스', keys: ['KeyX'], pos: {} } }));
  assert.equal(saved.shared, true);
  assert.deepEqual(Object.keys(server.state.profiles), ['P0', 'P1']);
  active = 'P1';
  assert.deepEqual(await phone.pull(), { keys: ['KeyX'], shared: true });
  assert.deepEqual((await phone.update((keys) => [...keys, 'KeyC'])).keys, ['KeyX', 'KeyC']);
  await phone.updatePos((pos) => ({ ...pos, KeyC: [0.4, 0.4] }));
  assert.deepEqual(server.state.profiles.P1, { name: '보스', keys: ['KeyX', 'KeyC'], pos: { KeyC: [0.4, 0.4] } });
  assert.deepEqual(server.state.keys, ['AltLeft'], 'P0 untouched');
  assert.equal(server.state.pos, undefined, 'P0 spots untouched');
  active = 'P0';
  assert.deepEqual(await phone.pull(), { keys: ['AltLeft'], shared: true });
  assert.deepEqual(phone.cached(), ['AltLeft']);
  active = 'P1';
  assert.deepEqual(phone.cached(), ['KeyX', 'KeyC'], 'cached per profile');
});

test('layout sync: a profile deleted on another device reports missing', async () => {
  const server = fakeLayoutServer({ keys: ['AltLeft'] });
  server.state.profiles = { P0: { name: '기본' } };
  const sync = createLayoutSync({ fetchImpl: server.fetchImpl, storage: memoryStorage(), base: 'https://phone.example/', profile: () => 'P3' });
  const r = await sync.pull();
  assert.equal(r.missing, true);
  assert.deepEqual(r.keys, []);
});

test('layout sync: made buttons are shared and offline edits stay on this device', async () => {
  const server = fakeLayoutServer({ keys: ['AltLeft'] });
  const phone = createLayoutSync({ fetchImpl: server.fetchImpl, storage: memoryStorage(), base: 'https://phone.example/' });
  const pc = createLayoutSync({ fetchImpl: server.fetchImpl, storage: memoryStorage(), base: 'https://pc.example/' });
  await phone.updateMacros((m) => ({ ...m, M1: { kind: 'combo', steps: ['KeyA', 'KeyB'], gap: 10, hold: 60 } }));
  assert.deepEqual((await pc.pullMacros()).macros, { M1: { kind: 'combo', label: '', steps: ['KeyA', 'KeyB'], gap: 10, hold: 60 } });
  const offline = createLayoutSync({ fetchImpl: fakeLayoutServer({ down: true }).fetchImpl, storage: memoryStorage(), base: 'https://phone.example/' });
  const r = await offline.updateMacros(() => ({ M2: { kind: 'text', text: 'hi', enter: 'after' } }));
  assert.equal(r.shared, false);
  assert.deepEqual(offline.cachedMacros(), { M2: { kind: 'text', label: '', text: 'hi', enter: 'after' } });
});

test('arrow keys are labeled with arrows (combo editor and made-button names)', () => {
  assert.deepEqual(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].map(keyLabel), ['↑', '↓', '←', '→']);
  assert.equal(macroLabel({ kind: 'combo', label: '', steps: ['ArrowDown', 'ArrowRight', 'KeyZ'] }), '↓›→›Z');
});
