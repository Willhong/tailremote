import test from 'node:test';
import assert from 'node:assert/strict';
import { createInputHarness } from './input-harness.mjs';
import { HeldKeys, joinJamo, splitHangulRuns, createTextRouter, changeSince, LiveTyper } from '../web/hkt-extras.js';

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
