// HKT fork additions ported from LAN Viewer (vnc.hktlabs.com):
// held movement keys with an on-screen pad, extra navigation keys, a
// compose-then-send sentence box, view-only, pointer speed, and a clipboard
// paste path for Hangul in games that read text events as key code 0 ("a").

const isKorean = () =>
  /^ko\b/i.test(document.documentElement?.lang || '') ||
  /^ko\b/i.test((typeof navigator !== 'undefined' && navigator.language) || '');

const STRINGS = {
  ko: {
    controls: '조작',
    controlsTitle: '조작 설정',
    viewOnly: '보기 전용',
    viewOnlySub: '이 화면에서 보내는 마우스·키보드 입력을 막습니다',
    viewOnlyBadge: '보기 전용',
    alignTop: '화면 맨 위로 정렬',
    alignTopSub: '세로 공간이 남으면 아래쪽에만 여백을 둡니다',
    speed: '포인터 속도',
    speedSub: '터치패드로 움직일 때의 속도',
    gameHangul: '게임용 한글 입력',
    gameAuto: '자동',
    gameKeys: '키 입력',
    gameOn: '붙여넣기',
    gameOff: '끄기',
    gameAutoSub: '메이플스토리가 앞에 있을 때만 한글을 자판 키(한→G·K·S)로 누릅니다',
    gameAutoPasteSub: '메이플스토리가 앞에 있을 때만 한글을 붙여넣기로 보냅니다. 연달아 보내면 약 2.4초 간격이 생깁니다',
    gameKeysSub: 'Mac의 한국어 입력기를 잠깐 켜고 한글을 자판 키로 누릅니다. 붙여넣기를 막는 칸(보안 문자 등)에도 들어갑니다',
    gameKeysMissing: '이 링크에서는 입력기를 바꿀 수 없어 일반 입력으로 보냅니다. 상대 기기에 포크판 TailRemote가 있어야 합니다',
    gameOnSub: '모든 앱에서 한글을 붙여넣기로 보냅니다. 연달아 보내면 약 2.4초 간격이 생깁니다',
    gameOffSub: '한글을 일반 키 입력으로 보냅니다. 메이플스토리에서는 a로 찍힙니다',
    frontNow: '지금 앞 화면',
    frontUnknown: '이 링크에서는 앞 화면을 알 수 없어 자동이 꺼짐과 같습니다. 상대 기기에 포크판 TailRemote가 있어야 합니다',
    move: '게임 모드',
    moveClose: '게임 모드 닫기',
    windowMode: '창 보기',
    windowPick: '볼 창 고르기',
    windowPickSub: '고른 창을 앞으로 가져와 그 창만 잘라 화면에 꽉 차게 보여 줍니다. 창을 옮기면 따라갑니다',
    windowAll: '전체 화면 보기',
    windowNone: '보여 줄 창이 없습니다',
    windowLoading: '창 목록을 불러오는 중…',
    windowFailed: '창 목록을 불러오지 못했습니다',
    windowGone: '창이 닫혀 전체 화면으로 돌아왔습니다',
    windowExit: '창 보기 끝내기',
    gameEdit: '편집',
    gameDone: '완료',
    gameUndo: '되돌리기',
    gameReset: '자리 초기화',
    gameEditHint: '+로 버튼을 추가하고, 끌어 옮기면 옆 버튼에 자석처럼 붙습니다. −를 눌러 뺍니다',
    gameMove: '끌어서 화면 어디로든 이동',
    gameAdd: '버튼 추가',
    gameRemove: '빼기',
    gamePickTitle: '게임 모드 버튼',
    gamePickSub: '누르면 넣고, 다시 누르면 뺍니다',
    gameShared: '모든 기기에 같이 저장됩니다',
    gameLocal: '공유 저장소에 연결되지 않아 이 기기에만 저장됩니다',
    gameGroupMods: '수정키',
    gameGroupCommon: '자주 쓰는 키',
    gameGroupLetters: '글자',
    gameGroupDigits: '숫자',
    gameGroupF: '기능키',
    gameGroupSymbols: '기호',
    gameGroupArrows: '방향키',
    gameGroupMouse: '마우스',
    macroMine: '내가 만든 버튼',
    macroMineSub: '누르면 화면에 넣고, 다시 누르면 뺍니다',
    macroNewCombo: '+ 조합키 만들기',
    macroNewText: '+ 문장 만들기',
    macroCombo: '조합키',
    macroText: '문장',
    macroEdit: '수정',
    macroSave: '저장',
    macroCancel: '취소',
    macroDelete: '이 버튼 지우기',
    macroDeleteSure: '한 번 더 누르면 지웁니다',
    macroNewComboTitle: '조합키 만들기',
    macroNewTextTitle: '문장 만들기',
    macroEditComboTitle: '조합키 수정',
    macroEditTextTitle: '문장 수정',
    macroName: '버튼 이름',
    macroNameAuto: '비워 두면 자동으로 붙습니다',
    macroSteps: '누를 순서',
    macroStepsEmpty: '아래에서 키를 차례로 누르세요',
    macroStepsSub: '순서 안의 키를 누르면 뺍니다',
    macroClear: '모두 지우기',
    macroAddKey: '키 고르기',
    macroGap: '키 사이 간격',
    macroGapSub: '한 키를 뗀 뒤 다음 키를 누르기까지',
    macroHold: '키를 누르고 있는 시간',
    macroHoldSub: '게임이 놓치지 않게 잠깐 누르고 있습니다',
    macroTotal: '전체 약',
    macroTextLabel: '보낼 문장',
    macroTextPlaceholder: '예: 안녕하세요! 파티 구해요',
    macroEnter: 'Enter 누르기',
    macroEnterNone: '안 누름',
    macroEnterAfter: '끝에',
    macroEnterBoth: '앞뒤로',
    macroEnterSub: '채팅창을 Enter로 여는 게임은 \'앞뒤로\'를 고르세요',
    macroNeedSteps: '누를 키를 하나 이상 고르세요',
    macroNeedText: '보낼 문장을 쓰세요',
    macroFull: '버튼은 60개까지 만들 수 있습니다',
    profile: '프로필',
    profileTitle: '버튼 배치 프로필',
    profileSub: '고른 프로필은 이 기기에서 이 화면에 기억됩니다',
    profileButtons: '버튼 {n}개',
    profileNow: '사용 중',
    profileRename: '이름 바꾸기',
    profileDelete: '지우기',
    profileDeleteSure: '한 번 더 누르면 지웁니다',
    profileNewName: '새 프로필 이름',
    profileNewEmpty: '빈 배치로 만들기',
    profileNewCopy: '지금 배치 복사',
    profileFull: '프로필은 20개까지 만들 수 있습니다',
    profileDefault: '기본',
    profileGone: '고른 프로필이 다른 기기에서 지워져 기본 프로필로 돌아왔습니다',
    mouseLeft: '왼쪽 클릭',
    mouseRight: '오른쪽 클릭',
    mouseMiddle: '가운데 클릭',
    joyStickL: 'L 스틱',
    joyStickMouse: '마우스 이동',
    joyStickR: 'R 스틱',
    joyStickScroll: '스크롤',
    joyStickScrollInv: '스크롤 (반대)',
    joyScrollSpeed: '스크롤 속도',
    joyScrollInvert: '스크롤 방향 반대',
    joyScrollInvertSub: '스틱을 위로 밀면 아래로 스크롤합니다',
    joy: '조이스틱',
    joySub: '왼쪽 스틱은 마우스, 오른쪽 스틱은 스크롤, 버튼은 키보드 키나 클릭을 보냅니다',
    joySetup: '키 설정',
    joyTitle: '조이스틱 키 설정',
    joyNone: '연결된 조이스틱이 없습니다. 연결한 뒤 아무 버튼이나 누르세요',
    joyConnected: '연결됨',
    joyLearn: '버튼 인식',
    joyLearnWait: '조이스틱에서 바꿀 버튼을 누르세요',
    joyCancel: '취소',
    joyPickTitle: '{pad} 버튼에 줄 키',
    joyPickSub: '고르면 바로 연결됩니다',
    joyUnmap: '연결 끊기',
    joyReset: '기본값으로',
    joyEmpty: '연결된 버튼이 없습니다',
    joyToast: '조이스틱 연결됨 · 조작 ▸ 조이스틱에서 키를 바꿀 수 있습니다',
    sentence: '문장',
    live: '한 글자씩',
    textBox: '입력',
    sentencePlaceholder: '한글·문장을 입력한 뒤 보내기',
    livePlaceholder: '입력하는 대로 한 글자씩 보냅니다',
    send: '보내기',
    close: '닫기',
    tooLong: '한 번에 2,048자까지 보낼 수 있어요',
  },
  en: {
    controls: 'Controls',
    controlsTitle: 'Control settings',
    viewOnly: 'View only',
    viewOnlySub: 'Block mouse and keyboard input from this viewer',
    viewOnlyBadge: 'View only',
    alignTop: 'Align screen to top',
    alignTopSub: 'Keep any extra vertical space below the remote screen',
    speed: 'Pointer speed',
    speedSub: 'Trackpad cursor speed',
    gameHangul: 'Game Hangul input',
    gameAuto: 'Auto',
    gameKeys: 'Keys',
    gameOn: 'Paste',
    gameOff: 'Off',
    gameAutoSub: 'While MapleStory is in front, press Hangul as 2-set keys (한 → G·K·S)',
    gameAutoPasteSub: 'Paste Hangul only while MapleStory is in front. Back-to-back pastes wait about 2.4 s',
    gameKeysSub: 'Briefly switch the Mac to the Korean input source and press Hangul as keys. Works in fields that block paste',
    gameKeysMissing: 'This link cannot switch the input source, so text is sent as is. The other device needs the HKT fork of TailRemote',
    gameOnSub: 'Paste Hangul in every app. Back-to-back pastes wait about 2.4 s',
    gameOffSub: 'Type Hangul as key events. MapleStory shows them as "a"',
    frontNow: 'Front app now',
    frontUnknown: 'This link cannot see the front app, so Auto acts as Off. The other device needs the HKT fork of TailRemote',
    move: 'Game mode',
    moveClose: 'Close game mode',
    windowMode: 'Window',
    windowPick: 'Pick a window',
    windowPickSub: 'Brings the window to the front and zooms it to fill the screen. Follows it when it moves',
    windowAll: 'Whole screen',
    windowNone: 'No windows to show',
    windowLoading: 'Loading windows…',
    windowFailed: 'Could not load the window list',
    windowGone: 'The window closed; back to the whole screen',
    windowExit: 'Stop window view',
    gameEdit: 'Edit',
    gameDone: 'Done',
    gameUndo: 'Undo',
    gameReset: 'Reset spots',
    gameEditHint: 'Tap + to add a button; drag buttons and arrows anywhere, they snap to neighbors. Tap − to remove',
    gameMove: 'drag anywhere on screen',
    gameAdd: 'Add button',
    gameRemove: 'Remove',
    gamePickTitle: 'Game mode buttons',
    gamePickSub: 'Tap to add, tap again to remove',
    gameShared: 'Saved for every device',
    gameLocal: 'Shared store unreachable; saved on this device only',
    gameGroupMods: 'Modifiers',
    gameGroupCommon: 'Common',
    gameGroupLetters: 'Letters',
    gameGroupDigits: 'Digits',
    gameGroupF: 'Function keys',
    gameGroupSymbols: 'Symbols',
    gameGroupArrows: 'Arrows',
    gameGroupMouse: 'Mouse',
    macroMine: 'Your buttons',
    macroMineSub: 'Tap to put on screen, tap again to remove',
    macroNewCombo: '+ New key combo',
    macroNewText: '+ New sentence',
    macroCombo: 'Combo',
    macroText: 'Sentence',
    macroEdit: 'Edit',
    macroSave: 'Save',
    macroCancel: 'Cancel',
    macroDelete: 'Delete this button',
    macroDeleteSure: 'Tap again to delete',
    macroNewComboTitle: 'New key combo',
    macroNewTextTitle: 'New sentence',
    macroEditComboTitle: 'Edit key combo',
    macroEditTextTitle: 'Edit sentence',
    macroName: 'Button name',
    macroNameAuto: 'Leave empty for an automatic name',
    macroSteps: 'Keys in order',
    macroStepsEmpty: 'Tap keys below in order',
    macroStepsSub: 'Tap a key in the list to remove it',
    macroClear: 'Clear',
    macroAddKey: 'Pick keys',
    macroGap: 'Gap between keys',
    macroGapSub: 'From releasing one key to pressing the next',
    macroHold: 'Hold each key for',
    macroHoldSub: 'Held briefly so games do not miss it',
    macroTotal: 'About',
    macroTextLabel: 'Sentence to send',
    macroTextPlaceholder: 'e.g. Hi! Looking for a party',
    macroEnter: 'Press Enter',
    macroEnterNone: 'No',
    macroEnterAfter: 'After',
    macroEnterBoth: 'Before and after',
    macroEnterSub: 'Pick "Before and after" for games that open chat with Enter',
    macroNeedSteps: 'Pick at least one key',
    macroNeedText: 'Write the sentence to send',
    macroFull: 'Up to 60 buttons can be made',
    profile: 'Profile',
    profileTitle: 'Button layout profiles',
    profileSub: 'This device remembers the chosen profile for this screen',
    profileButtons: '{n} buttons',
    profileNow: 'In use',
    profileRename: 'Rename',
    profileDelete: 'Delete',
    profileDeleteSure: 'Tap again to delete',
    profileNewName: 'New profile name',
    profileNewEmpty: 'Start empty',
    profileNewCopy: 'Copy current layout',
    profileFull: 'Up to 20 profiles',
    profileDefault: 'Default',
    profileGone: 'The chosen profile was deleted on another device; back to the default profile',
    mouseLeft: 'Left click',
    mouseRight: 'Right click',
    mouseMiddle: 'Middle click',
    joyStickL: 'Left stick',
    joyStickMouse: 'Move mouse',
    joyStickR: 'Right stick',
    joyStickScroll: 'Scroll',
    joyStickScrollInv: 'Scroll (reversed)',
    joyScrollSpeed: 'Scroll speed',
    joyScrollInvert: 'Reverse scroll',
    joyScrollInvertSub: 'Push the stick up to scroll down',
    joy: 'Joystick',
    joySub: 'Left stick moves the mouse, right stick scrolls; buttons send keys or clicks',
    joySetup: 'Set keys',
    joyTitle: 'Joystick keys',
    joyNone: 'No joystick. Connect one and press any button',
    joyConnected: 'Connected',
    joyLearn: 'Detect button',
    joyLearnWait: 'Press the joystick button to map',
    joyCancel: 'Cancel',
    joyPickTitle: 'Key for {pad}',
    joyPickSub: 'Pick a key to map it',
    joyUnmap: 'Unmap',
    joyReset: 'Reset to default',
    joyEmpty: 'No buttons mapped',
    joyToast: 'Joystick connected · change keys in Controls ▸ Joystick',
    sentence: 'Sentence',
    live: 'Live',
    textBox: 'Type',
    sentencePlaceholder: 'Type a sentence, then send',
    livePlaceholder: 'Each character is sent as you type',
    send: 'Send',
    close: 'Close',
    tooLong: 'Up to 2,048 characters at a time',
  },
};
const tr = (key) => (isKorean() ? STRINGS.ko : STRINGS.en)[key] ?? STRINGS.en[key] ?? key;

export const MAX_SENTENCE = 2048;
export const GAME_PASTE_GAP_MS = 2400;
export const MIN_TAP_MS = 60;

// ---------------------------------------------------------------------------
// Hangul jamo assembly. Some Android keyboards insert compatibility jamo one
// by one without composition events; assemble only contiguous jamo runs.

const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const JUNG = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ';
const JONG = ['', ...'ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ'];
const VOWEL_PAIRS = { ㅗㅏ: 'ㅘ', ㅗㅐ: 'ㅙ', ㅗㅣ: 'ㅚ', ㅜㅓ: 'ㅝ', ㅜㅔ: 'ㅞ', ㅜㅣ: 'ㅟ', ㅡㅣ: 'ㅢ' };
const FINAL_PAIRS = {
  ㄱㅅ: 'ㄳ', ㄴㅈ: 'ㄵ', ㄴㅎ: 'ㄶ', ㄹㄱ: 'ㄺ', ㄹㅁ: 'ㄻ', ㄹㅂ: 'ㄼ',
  ㄹㅅ: 'ㄽ', ㄹㅌ: 'ㄾ', ㄹㅍ: 'ㄿ', ㄹㅎ: 'ㅀ', ㅂㅅ: 'ㅄ',
};
const FINAL_SPLIT = Object.fromEntries(Object.entries(FINAL_PAIRS).map(([pair, c]) => [c, [...pair]]));
const isVowel = (c) => JUNG.includes(c);

function assembleRun(letters) {
  let out = '';
  let cho = null;
  let jung = null;
  let jong = null;
  const flush = () => {
    if (cho && jung) {
      out += String.fromCharCode(
        0xac00 + (CHO.indexOf(cho) * 21 + JUNG.indexOf(jung)) * 28 + JONG.indexOf(jong || ''),
      );
    } else {
      out += (cho || '') + (jung || '');
    }
    cho = jung = jong = null;
  };
  for (const c of letters) {
    if (isVowel(c)) {
      if (cho && jung && jong) {
        const split = FINAL_SPLIT[jong];
        const nextCho = split ? split[1] : jong;
        jong = split ? split[0] : null;
        flush();
        cho = nextCho;
        jung = c;
      } else if (jung && !jong && VOWEL_PAIRS[jung + c]) {
        jung = VOWEL_PAIRS[jung + c];
      } else if (cho && !jung) {
        jung = c;
      } else {
        flush();
        jung = c;
      }
    } else if (cho && jung && !jong && JONG.includes(c)) {
      jong = c;
    } else if (cho && jung && jong && FINAL_PAIRS[jong + c]) {
      jong = FINAL_PAIRS[jong + c];
    } else {
      flush();
      if (CHO.includes(c)) cho = c;
      else out += c;
    }
  }
  flush();
  return out;
}

export const joinJamo = (text) => String(text).replace(/[ㄱ-ㅎㅏ-ㅣ]+/gu, (run) => assembleRun([...run]));

export const HANGUL_RE = /[\u1100-\u11ff\u3130-\u318f\ua960-\ua97f\uac00-\ud7a3\ud7b0-\ud7ff]/u;

// Split text into runs that contain Hangul (pasted) and runs that do not
// (typed). Spaces and punctuation between Hangul words stay in the paste.
export function splitHangulRuns(text) {
  const runs = [];
  const chars = [...String(text)];
  let i = 0;
  while (i < chars.length) {
    if (HANGUL_RE.test(chars[i])) {
      let j = i + 1;
      let lastHangul = i;
      while (j < chars.length) {
        if (HANGUL_RE.test(chars[j])) lastHangul = j;
        else if (!/[\s.,!?~'"()\-:;^]/u.test(chars[j])) break;
        j++;
      }
      runs.push({ hangul: true, text: chars.slice(i, lastHangul + 1).join('') });
      i = lastHangul + 1;
    } else {
      let j = i + 1;
      while (j < chars.length && !HANGUL_RE.test(chars[j])) j++;
      runs.push({ hangul: false, text: chars.slice(i, j).join('') });
      i = j;
    }
  }
  return runs;
}

// ---------------------------------------------------------------------------
// One press per finger or button. Releasing one finger must not release a
// key that another finger still holds; short taps last at least minTap so a
// game polling once per frame still sees them.

export class HeldKeys {
  // Timer functions are wrapped: browsers throw "Illegal invocation" when
  // window.setTimeout is called as a method of another object.
  constructor({ down, up, show = () => {}, minTap = MIN_TAP_MS, now = () => performance.now(), setTimer = (fn, ms) => setTimeout(fn, ms), clearTimer = (t) => clearTimeout(t) }) {
    Object.assign(this, { down, up, show, minTap, now, setTimer, clearTimer });
    this.owners = new Map();
    this.keys = new Map();
  }

  press(owner, code, modifiers = []) {
    if (this.owners.has(owner)) return;
    const codes = [...new Set([...modifiers, code])];
    this.owners.set(owner, codes);
    for (const k of codes) {
      let state = this.keys.get(k);
      if (state?.timer) {
        // A quick repeat still needs a distinct up/down edge.
        this.finish(k);
        state = null;
      }
      if (!state) {
        state = { count: 0, since: this.now(), timer: null };
        this.keys.set(k, state);
        this.down(k);
        this.show(k, true);
      }
      state.count++;
    }
  }

  release(owner, cancel = false) {
    const codes = this.owners.get(owner);
    if (!codes) return;
    this.owners.delete(owner);
    const main = this.keys.get(codes.at(-1));
    const delay = cancel || !main ? 0 : this.minTap - (this.now() - main.since);
    for (const k of [...codes].reverse()) {
      const state = this.keys.get(k);
      if (!state || --state.count > 0) continue;
      if (delay > 0) state.timer = this.setTimer(() => this.finish(k), delay);
      else this.finish(k);
    }
  }

  finish(code) {
    const state = this.keys.get(code);
    if (!state) return;
    this.clearTimer(state.timer);
    this.keys.delete(code);
    this.up(code);
    this.show(code, false);
  }

  releaseAll() {
    this.owners.clear();
    for (const code of [...this.keys.keys()].reverse()) this.finish(code);
  }

  isHeld(code) {
    return this.keys.has(code);
  }
}

// ---------------------------------------------------------------------------
// Hangul as real key presses. Games such as MapleStory (Wine) ignore pasted
// text in some fields and read Unicode text events as "a". Switching the Mac
// to its Korean 2-set input source and pressing the keys a person would press
// lets the Mac IME compose the syllables itself.

export const KOREAN_SOURCE = 'com.apple.inputmethod.Korean.2SetKorean';
export const LATIN_SOURCE = 'com.apple.keylayout.ABC';
const isKoreanSource = (id) => /korean/i.test(id || '');

// Dubeolsik (2-set) layout: jamo -> Latin key letter (upper case = Shift).
const JAMO_KEY = {
  ㄱ: 'r', ㄲ: 'R', ㄴ: 's', ㄷ: 'e', ㄸ: 'E', ㄹ: 'f', ㅁ: 'a', ㅂ: 'q', ㅃ: 'Q', ㅅ: 't', ㅆ: 'T',
  ㅇ: 'd', ㅈ: 'w', ㅉ: 'W', ㅊ: 'c', ㅋ: 'z', ㅌ: 'x', ㅍ: 'v', ㅎ: 'g',
  ㅏ: 'k', ㅐ: 'o', ㅑ: 'i', ㅒ: 'O', ㅓ: 'j', ㅔ: 'p', ㅕ: 'u', ㅖ: 'P', ㅗ: 'h', ㅛ: 'y',
  ㅜ: 'n', ㅠ: 'b', ㅡ: 'm', ㅣ: 'l',
  ㅘ: 'hk', ㅙ: 'ho', ㅚ: 'hl', ㅝ: 'nj', ㅞ: 'np', ㅟ: 'nl', ㅢ: 'ml',
  ㄳ: 'rt', ㄵ: 'sw', ㄶ: 'sg', ㄺ: 'fr', ㄻ: 'fa', ㄼ: 'fq', ㄽ: 'ft', ㄾ: 'fx', ㄿ: 'fv', ㅀ: 'fg', ㅄ: 'qt',
};
// US keyboard: printable ASCII -> [code, shift].
const US_KEYS = (() => {
  const map = { ' ': ['Space', false], '\n': ['Enter', false], '\t': ['Tab', false] };
  for (let i = 0; i < 26; i++) {
    const lower = String.fromCharCode(97 + i);
    map[lower] = ['Key' + lower.toUpperCase(), false];
    map[lower.toUpperCase()] = ['Key' + lower.toUpperCase(), true];
  }
  const shifted = ')!@#$%^&*(';
  for (let d = 0; d < 10; d++) {
    map[String(d)] = ['Digit' + d, false];
    map[shifted[d]] = ['Digit' + d, true];
  }
  const pairs = [
    ['Minus', '-', '_'], ['Equal', '=', '+'], ['BracketLeft', '[', '{'], ['BracketRight', ']', '}'],
    ['Backslash', '\\', '|'], ['Semicolon', ';', ':'], ['Quote', "'", '"'], ['Comma', ',', '<'],
    ['Period', '.', '>'], ['Slash', '/', '?'], ['Backquote', '`', '~'],
  ];
  for (const [code, plain, shift] of pairs) {
    map[plain] = [code, false];
    map[shift] = [code, true];
  }
  return map;
})();
// Keys the Korean IME may turn into something else (₩ for backslash, etc.).
const LATIN_ONLY = new Set(['\\', '|', '`', '~']);

function letterKeys(letters) {
  return [...letters].map((c) => US_KEYS[c]);
}

// Keys for one Hangul syllable or compatibility jamo, or null.
export function hangulKeys(ch) {
  const code = ch.codePointAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) {
    const index = code - 0xac00;
    const cho = CHO[Math.floor(index / 588)];
    const jung = JUNG[Math.floor((index % 588) / 28)];
    const jong = JONG[index % 28];
    return letterKeys(JAMO_KEY[cho] + JAMO_KEY[jung] + (jong ? JAMO_KEY[jong] : ''));
  }
  if (JAMO_KEY[ch]) return letterKeys(JAMO_KEY[ch]);
  return null;
}

// Split text into segments typed under one input source:
// ko (Korean IME keys), latin (US keys), any (digits, space and punctuation
// without letters around them: same keys under both sources), raw (sent as text).
export function keySegments(text) {
  const segments = [];
  const neutral = [];
  const push = (kind, ch, keys) => {
    let last = segments[segments.length - 1];
    if (!last || last.kind !== kind) {
      last = { kind, text: '', keys: [] };
      segments.push(last);
    }
    last.text += ch;
    if (keys) last.keys.push(...keys);
  };
  const flushNeutral = (kind) => {
    for (const ch of neutral.splice(0)) push(kind, ch, [US_KEYS[ch]]);
  };
  for (const ch of Array.from(String(text).normalize('NFC'))) {
    const ko = hangulKeys(ch);
    if (ko) {
      flushNeutral('ko');
      push('ko', ch, ko);
    } else if (/[a-z]/i.test(ch) || LATIN_ONLY.has(ch)) {
      flushNeutral('latin');
      push('latin', ch, [US_KEYS[ch]]);
    } else if (US_KEYS[ch]) {
      // Digits, space and punctuation type the same under both sources:
      // keep them with the surrounding segment to avoid extra switches.
      if (segments.length) push(segments[segments.length - 1].kind === 'raw' ? 'any' : segments[segments.length - 1].kind, ch, [US_KEYS[ch]]);
      else neutral.push(ch);
    } else {
      flushNeutral('any');
      push('raw', ch, null);
    }
  }
  flushNeutral('any');
  return segments;
}

// Talks to the macOS side door: GET/POST /hkt/input-source.
export function createInputSourceClient({ fetchImpl } = {}) {
  const doFetch = fetchImpl || ((...args) => fetch(...args));
  return {
    // The host can type a given character with a real key press whatever its
    // input source is (macOS fork app). Known after the first get().
    keyText: false,
    async get() {
      const res = await doFetch('/hkt/input-source', { cache: 'no-store' });
      if (!res.ok) throw new Error('input source ' + res.status);
      const data = await res.json();
      this.keyText = data.keyText === true;
      return String(data.id || '');
    },
    async select(id) {
      const res = await doFetch('/hkt/input-source', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      return res.ok;
    },
  };
}

export const KEY_IDLE_RESTORE_MS = 2000;

// canReadSource: false on hosts without /hkt/input-source.
// canSwitchForPlain: whether pressKeys may turn Hangul off for Latin letters.
export function createKeyTyper({ input, source, canReadSource = () => true, canSwitchForPlain = () => true, holdMs = MIN_TAP_MS, sleep, settleMs = 30, keyGapMs = 8, idleMs = KEY_IDLE_RESTORE_MS, setTimer = (fn, ms) => setTimeout(fn, ms), clearTimer = (t) => clearTimeout(t), onUnsupported }) {
  const wait = sleep || ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  // One typing session keeps the Korean source on between calls, so a burst
  // of characters costs one switch. It ends (composition committed, original
  // source back) after idleMs without typing, or before an erasing key.
  const session = { original: null, currentId: null, composing: false, timer: null };

  async function use(id) {
    if (session.currentId === id) return true;
    let ok = false;
    try {
      ok = await source.select(id);
    } catch {}
    if (!ok) return false;
    session.currentId = id;
    if (settleMs) await wait(settleMs);
    return true;
  }
  const latinId = () => (isKoreanSource(session.original) || !session.original ? LATIN_SOURCE : session.original);

  async function finish() {
    if (session.original === null) return;
    if (session.composing && isKoreanSource(session.currentId)) await use(latinId());
    if (session.original && session.currentId !== session.original) await use(session.original);
    session.original = session.currentId = null;
    session.composing = false;
  }
  function end() {
    clearTimer(session.timer);
    session.timer = null;
    if (session.original === null && !session.composing) return false;
    return input.sequence(() => finish());
  }
  function armIdle() {
    clearTimer(session.timer);
    session.timer = setTimer(() => {
      session.timer = null;
      end();
    }, idleMs);
  }
  // Backspace/Delete inside a live composition would erase one jamo, not the
  // syllable the viewer expects, so commit first.
  input.onBeforeKey?.((code) => {
    if (session.composing && (code === 'Backspace' || code === 'Delete')) end();
  });

  // plain: text without Hangul outside game Hangul mode. It is pressed even
  // when the input source is unknown, like a game-mode button would be.
  function press(text, plain) {
    const segments = keySegments(text);
    if (!segments.length) return true;
    clearTimer(session.timer);
    // One key is held as long as a game-mode button tap, so a game polling
    // once per frame sees it. Longer text is typed quickly.
    const hold = segments.length === 1 && segments[0].keys.length === 1 ? holdMs : 0;
    return input.sequence(async ({ tap, down, up, text: sendRaw, alive }) => {
      const needsSource = !(plain && source.keyText) && segments.some((s) => s.kind === 'ko' || s.kind === 'latin');
      if (needsSource && session.original === null && !(plain && !canReadSource())) {
        try {
          session.original = await source.get();
          session.currentId = session.original;
        } catch {
          if (!plain) {
            onUnsupported?.();
            sendRaw(text);
            return;
          }
        }
      }
      for (const segment of segments) {
        if (!alive()) break;
        if (segment.kind === 'raw') {
          sendRaw(segment.text);
          continue;
        }
        // Plain segments have one key per character.
        const chars = plain && source.keyText ? [...segment.text] : [];
        if (plain && segment.kind === 'latin') {
          // Letters pressed while Hangul is on would come out as Hangul,
          // unless the key press carries its character.
          if (!source.keyText && isKoreanSource(session.currentId) && !(canSwitchForPlain() && (await use(latinId())))) {
            sendRaw(segment.text);
            continue;
          }
        } else if (segment.kind !== 'any' && !(await use(segment.kind === 'ko' ? KOREAN_SOURCE : latinId()))) {
          if (segment.kind === 'ko') onUnsupported?.();
          sendRaw(segment.text);
          continue;
        }
        for (const [i, [code, shift]] of segment.keys.entries()) {
          const char = chars[i] > ' ' ? chars[i] : '';
          if (hold) {
            if (!alive()) break;
            if (shift) down('ShiftLeft');
            down(code, char);
            await wait(hold);
            up(code, char);
            if (shift) up('ShiftLeft');
          } else if (!tap(code, shift, char)) break;
          if (keyGapMs) await wait(keyGapMs);
        }
        if (segment.kind !== 'any') session.composing = segment.kind === 'ko';
      }
      if (session.original !== null) armIdle();
    });
  }

  return {
    end,
    get active() {
      return session.original !== null;
    },
    type: (text) => press(text, false),
    pressKeys: (text) => press(text, true),
  };
}

// ---------------------------------------------------------------------------
// Route soft-keyboard and sentence text. Digits, Latin letters and symbols are
// pressed as real keys, like game-mode buttons: hosts type a text event as
// Unicode, which games that read keys ignore. When game Hangul is on, Hangul runs
// become clipboard pastes; consecutive pastes are spaced so a game does not
// re-read the previous clipboard, and text typed while a paste is waiting is
// merged into it as long as nothing else was queued in between.

// Longer text goes as one text event: pressing it key by key would keep the
// input queue (mouse included) busy for seconds.
export const MAX_KEY_TEXT = 200;

export function createTextRouter({ input, getHost, isEnabled, strategy, keyTyper, hasLatched = () => false, gapMs = GAME_PASTE_GAP_MS, now = () => performance.now(), sleep }) {
  // strategy() -> 'raw' | 'paste' | 'keys'. isEnabled() is the older
  // paste-or-raw switch, kept for callers that only paste.
  const pick = strategy || (() => (isEnabled?.() ? 'paste' : 'raw'));
  const wait = sleep || ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  let chain = Promise.resolve();
  let lastFiredAt = null;
  let pending = null;

  const pasteModifier = () => (getHost?.()?.platform === 'macos' ? 'MetaLeft' : 'ControlLeft');

  function pasteHangul(text) {
    if (pending && !pending.started && input.queueMark() === pending.mark) {
      pending.text += text;
      return;
    }
    const item = { text, started: false, mark: 0 };
    const payload = chain.then(async () => {
      const remaining = lastFiredAt === null ? 0 : lastFiredAt + gapMs - now();
      if (remaining > 0) await wait(remaining);
      item.started = true;
      lastFiredAt = now();
      return { kind: 'text', text: item.text };
    });
    chain = payload.catch(() => {});
    pending = item;
    if (!input.pasteText(payload, pasteModifier())) {
      pending = null;
      input.sendRawText(text);
      return;
    }
    item.mark = input.queueMark();
  }

  return function route(text) {
    if (!text) return;
    const how = pick();
    if (how === 'keys' && keyTyper) {
      pending = null;
      if (!keyTyper.type(text)) input.sendRawText(text);
      return;
    }
    // A word typed while Ctrl or ⌘ is latched must not become shortcuts.
    const length = [...text].length;
    const asKeys = keyTyper?.pressKeys && length <= MAX_KEY_TEXT && (length === 1 || !hasLatched());
    for (const run of splitHangulRuns(text)) {
      if (run.hangul && how === 'paste') {
        pasteHangul(run.text);
        continue;
      }
      pending = null;
      if (run.hangul || !asKeys || !keyTyper.pressKeys(run.text)) input.sendRawText(run.text);
    }
  };
}

// ---------------------------------------------------------------------------
// Live typing: send each finished character as soon as the IME commits it.
// IMEs may rewrite the previous syllable or word, so only the changed suffix
// is sent, after Backspaces for the characters that changed.

export function changeSince(previous, next) {
  const a = Array.from(previous.normalize('NFC'));
  const b = Array.from(next.normalize('NFC'));
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return { erase: a.length - i, text: b.slice(i).join('') };
}

const endsInJamo = /[ㄱ-ㅎㅏ-ㅣ]$/u;

export class LiveTyper {
  constructor({ getValue, setValue, sendText, keyTap, jamoWaitMs = 450, scrubMs = 3500, setTimer = (fn, ms) => setTimeout(fn, ms), clearTimer = (t) => clearTimeout(t) }) {
    Object.assign(this, { getValue, setValue, sendText, keyTap, jamoWaitMs, scrubMs, setTimer, clearTimer });
    this.committed = '';
    this.composing = false;
    this.jamoTimer = null;
    this.scrubTimer = null;
  }

  sync(waitForJamo = false) {
    if (this.composing) return;
    const raw = this.getValue();
    let next = joinJamo(raw);
    this.clearTimer(this.jamoTimer);
    if (waitForJamo && endsInJamo.test(raw)) {
      // A final consonant may still move to the next syllable. Keep the last
      // syllable local until the next input or a short pause.
      this.clearTimer(this.scrubTimer);
      this.jamoTimer = this.setTimer(() => this.sync(), this.jamoWaitMs);
      const stable = Array.from(next).slice(0, -1).join('');
      if (this.committed.startsWith(stable)) return;
      next = stable;
    }
    const { erase, text } = changeSince(this.committed, next);
    if (!erase && !text) return;
    for (let i = 0; i < erase; i++) this.keyTap('Backspace');
    if (text) this.sendText(text);
    this.committed = next;
    // Android invalidates its input connection when script rewrites the
    // field, so the field is only emptied after the user pauses.
    this.clearTimer(this.scrubTimer);
    this.scrubTimer = this.setTimer(() => {
      if (!this.composing) this.clear();
    }, this.scrubMs);
  }

  flush() {
    this.composing = false;
    this.sync();
    this.clear();
  }

  clear() {
    this.committed = '';
    this.clearTimer(this.jamoTimer);
    this.clearTimer(this.scrubTimer);
    this.composing = false;
    this.setValue('');
  }
}

// ---------------------------------------------------------------------------
// Game mode layout: arrows plus a user-chosen set of hold buttons. The set is
// shared by every viewer device and host: /hkt-config.json names the store
// (the macOS side door serves it; the Windows Web folder carries a copy) and
// the last known layout is cached in this browser for offline use.

const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
export const GAME_KEY_GROUPS = [
  ['gameGroupMods', ['ShiftLeft', 'ControlLeft', 'AltLeft', 'MetaLeft']],
  ['gameGroupCommon', ['Space', 'Enter', 'Escape', 'Tab', 'Backspace', 'Delete', 'Insert', 'Home', 'End', 'PageUp', 'PageDown']],
  ['gameGroupLetters', range(26, (i) => 'Key' + String.fromCharCode(65 + i))],
  ['gameGroupDigits', range(10, (i) => 'Digit' + ((i + 1) % 10))],
  ['gameGroupF', range(12, (i) => 'F' + (i + 1))],
  ['gameGroupSymbols', ['Minus', 'Equal', 'BracketLeft', 'BracketRight', 'Backslash', 'Semicolon', 'Quote', 'Comma', 'Period', 'Slash', 'Backquote']],
];
const GAME_KEY_SET = new Set(GAME_KEY_GROUPS.flatMap(([, codes]) => codes));
export const DEFAULT_GAME_KEYS = ['AltLeft'];
// User-made buttons ("macros"): a key combo pressed in order, or a saved
// sentence. Their ids (M1, M2, …) sit in the key list next to key codes.
export const MAX_MACROS = 60;
export const MAX_MACRO_STEPS = 16;
export const MAX_MACRO_TEXT = 500;
export const MAX_MACRO_GAP = 5000;
export const MAX_MACRO_HOLD = 2000;
export const MACRO_GAP_DEFAULT = 20;
export const MACRO_HOLD_DEFAULT = MIN_TAP_MS;
export const MACRO_ENTER = ['none', 'after', 'both'];
const MACRO_ID_RE = /^M\d{1,3}$/;
export const isMacroId = (id) => typeof id === 'string' && MACRO_ID_RE.test(id);
// Every key in the picker and every made button may be added once.
export const MAX_GAME_KEYS = GAME_KEY_SET.size + MAX_MACROS;
// Keys a combo may press: the picker keys plus the arrows.
export const COMBO_KEY_GROUPS = [['gameGroupArrows', ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']], ...GAME_KEY_GROUPS];
const COMBO_KEY_SET = new Set(COMBO_KEY_GROUPS.flatMap(([, codes]) => codes));
const clampInt = (v, max, fallback) => (Number.isFinite(v) ? Math.round(Math.max(0, Math.min(max, v))) : fallback);
const cut = (v, n) => [...String(v ?? '')].slice(0, n).join('');
export function normalizeMacro(m) {
  if (!m || typeof m !== 'object' || Array.isArray(m)) return null;
  const label = cut(m.label, 24).trim();
  if (m.kind === 'combo') {
    const steps = Array.isArray(m.steps) ? m.steps.filter((k) => COMBO_KEY_SET.has(k)).slice(0, MAX_MACRO_STEPS) : [];
    if (!steps.length) return null;
    return { kind: 'combo', label, steps, gap: clampInt(m.gap, MAX_MACRO_GAP, MACRO_GAP_DEFAULT), hold: clampInt(m.hold, MAX_MACRO_HOLD, MACRO_HOLD_DEFAULT) };
  }
  if (m.kind === 'text') {
    const text = cut(m.text, MAX_MACRO_TEXT);
    if (!text) return null;
    return { kind: 'text', label, text, enter: MACRO_ENTER.includes(m.enter) ? m.enter : 'none' };
  }
  return null;
}
export function normalizeMacros(map) {
  if (!map || typeof map !== 'object' || Array.isArray(map)) return {};
  const out = {};
  for (const id of Object.keys(map).filter(isMacroId).sort((a, b) => a.slice(1) - b.slice(1))) {
    if (Object.keys(out).length >= MAX_MACROS) break;
    const m = normalizeMacro(map[id]);
    if (m) out[id] = m;
  }
  return out;
}
// The smallest free id with the given prefix (M1, M2, … or P1, P2, …).
export function nextId(prefix, map, max = 999) {
  for (let i = 1; i <= max; i++) if (!(prefix + i in (map || {}))) return prefix + i;
  return null;
}
export function macroLabel(m) {
  if (!m) return '?';
  if (m.label) return m.label;
  if (m.kind === 'combo') {
    const names = m.steps.map(keyLabel);
    return names.length > 3 ? names.slice(0, 3).join('›') + '…' : names.join('›');
  }
  const text = [...m.text.replace(/\s+/g, ' ').trim()];
  return text.length > 6 ? text.slice(0, 5).join('') + '…' : text.join('');
}
// How long a combo takes: every key is held `hold` ms, with `gap` ms between.
export const comboDuration = (m) => m.steps.length * m.hold + Math.max(0, m.steps.length - 1) * m.gap;
// Press a combo through an input sequence (`api` from input.sequence): each
// key goes down, stays `hold` ms, comes up, then `gap` ms before the next.
// Stops early when input is reset, always releasing the key it pressed.
export async function runCombo(api, m, wait) {
  for (let i = 0; i < m.steps.length; i++) {
    if (!api.alive()) return false;
    const code = m.steps[i];
    api.down(code);
    if (m.hold) await wait(m.hold);
    api.up(code);
    if (i < m.steps.length - 1 && m.gap) await wait(m.gap);
  }
  return true;
}
// Layout profiles: P0 is the layout stored at the top level (keys/pos); the
// others carry their own keys/pos. Only P0 cannot be deleted.
export const MAX_PROFILES = 20;
const PROFILE_ID_RE = /^P\d{1,3}$/;
export const isProfileId = (id) => typeof id === 'string' && PROFILE_ID_RE.test(id);
export function normalizeProfiles(map, defaultName = 'Default') {
  const src = map && typeof map === 'object' && !Array.isArray(map) ? map : {};
  const out = { P0: { name: cut(src.P0?.name, 24).trim() || defaultName } };
  for (const id of Object.keys(src).filter((k) => isProfileId(k) && k !== 'P0').sort((a, b) => a.slice(1) - b.slice(1))) {
    if (Object.keys(out).length >= MAX_PROFILES) break;
    const p = src[id];
    if (!p || typeof p !== 'object') continue;
    out[id] = { name: cut(p.name, 24).trim() || id, keys: normalizeGameKeys(p.keys) || [], pos: normalizeGamePos(p.pos) || {} };
  }
  return out;
}
const KEY_LABELS = {
  ShiftLeft: 'Shift', ControlLeft: 'Ctrl', AltLeft: 'Alt', MetaLeft: 'Cmd', Space: 'Space', Enter: 'Enter',
  Escape: 'Esc', Tab: 'Tab', Backspace: '⌫', Delete: 'Del', Insert: 'Ins', Home: 'Home', End: 'End',
  PageUp: 'PgUp', PageDown: 'PgDn', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']',
  Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backquote: '`',
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
};
export function keyLabel(code) {
  if (KEY_LABELS[code]) return KEY_LABELS[code];
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit\d$/.test(code)) return code.slice(5);
  return code;
}
// Moves `code` to index `to` (clamped); other keys keep their order.
export function moveGameKey(keys, code, to) {
  if (!Array.isArray(keys) || !keys.includes(code)) return keys;
  const rest = keys.filter((k) => k !== code);
  rest.splice(Math.max(0, Math.min(rest.length, to)), 0, code);
  return rest;
}
// Undo history of whole layouts: game-key lists or joystick maps. push()
// ignores a layout equal to the last one; pop() skips layouts equal to
// `current` so undo always changes something.
const layoutId = (v) => JSON.stringify(Array.isArray(v) || !v || typeof v !== 'object' ? v ?? null : Object.keys(v).sort().map((k) => [k, v[k]]));
export function createUndoStack(max = 50) {
  const items = [];
  return {
    push(layout) {
      if (!layout || typeof layout !== 'object') return;
      if (items.length && layoutId(items.at(-1)) === layoutId(layout)) return;
      items.push(Array.isArray(layout) ? [...layout] : { ...layout });
      if (items.length > max) items.shift();
    },
    pop(current = null) {
      while (items.length) {
        const layout = items.pop();
        if (layoutId(layout) !== layoutId(current)) return layout;
      }
      return null;
    },
    get size() {
      return items.length;
    },
  };
}
// Free positions of game-mode controls: { code | 'cross': [fx, fy] }, the
// control's center as a fraction (0-1) of the screen, so every device size
// shows it in the same relative spot. Keys come out sorted so equal maps
// compare equal.
export const PAD_CROSS = 'cross';
export function normalizeGamePos(pos) {
  if (!pos || typeof pos !== 'object' || Array.isArray(pos)) return null;
  const out = {};
  for (const code of Object.keys(pos).sort()) {
    if (Object.keys(out).length >= MAX_GAME_KEYS + 1) break;
    const v = pos[code];
    if (code !== PAD_CROSS && !GAME_KEY_SET.has(code) && !isMacroId(code)) continue;
    if (!Array.isArray(v) || v.length !== 2 || !v.every((n) => typeof n === 'number' && Number.isFinite(n))) continue;
    out[code] = v.map((n) => Math.round(Math.max(0, Math.min(1, n)) * 10000) / 10000);
  }
  return out;
}
// Magnet placement for a game-mode control, in pixels. `want` is the wanted
// center and the control's size ({x, y, w, h}); `others` are rects
// ({left, top, right, bottom}) to keep clear of; `box` is the screen
// ({width, height}). Within `snap` px of a neighbor, an edge sticks to it
// (touching with `gap`, or lined up with its edge or center). Then, if the
// control would still overlap something, it moves to the nearest spot that
// overlaps nothing and stays on screen. Returns the center {x, y}.
export function snapPlacement(want, others = [], box, { gap = 8, snap = 16 } = {}) {
  const hw = want.w / 2;
  const hh = want.h / 2;
  const fitX = (v) => Math.max(hw, Math.min(box.width - hw, v));
  const fitY = (v) => Math.max(hh, Math.min(box.height - hh, v));
  let x = fitX(want.x);
  let y = fitY(want.y);
  if (snap > 0) {
    let bx = null;
    let by = null;
    for (const o of others) {
      const apartX = Math.max(o.left - (x + hw), x - hw - o.right, 0);
      const apartY = Math.max(o.top - (y + hh), y - hh - o.bottom, 0);
      if (apartX > snap + gap || apartY > snap + gap) continue;
      const midX = (o.left + o.right) / 2;
      const midY = (o.top + o.bottom) / 2;
      for (const c of [o.right + gap + hw, o.left - gap - hw, o.left + hw, o.right - hw, midX]) {
        if (Math.abs(c - x) <= snap && (bx === null || Math.abs(c - x) < Math.abs(bx - x))) bx = c;
      }
      for (const c of [o.bottom + gap + hh, o.top - gap - hh, o.top + hh, o.bottom - hh, midY]) {
        if (Math.abs(c - y) <= snap && (by === null || Math.abs(c - y) < Math.abs(by - y))) by = c;
      }
    }
    if (bx !== null) x = fitX(bx);
    if (by !== null) y = fitY(by);
  }
  const EPS = 0.5;
  const hits = (cx, cy) =>
    others.some((o) => cx + hw + gap > o.left + EPS && cx - hw - gap < o.right - EPS && cy + hh + gap > o.top + EPS && cy - hh - gap < o.bottom - EPS);
  if (!hits(x, y)) return { x, y };
  // The nearest free spot has each coordinate either unchanged or touching an
  // obstacle edge (or the screen edge, via fitX/fitY), so trying every such
  // combination finds it.
  const xs = [x];
  const ys = [y];
  for (const o of others) {
    xs.push(o.left - gap - hw, o.right + gap + hw);
    ys.push(o.top - gap - hh, o.bottom + gap + hh);
  }
  let best = null;
  for (const x0 of xs) {
    for (const y0 of ys) {
      const cx = fitX(x0);
      const cy = fitY(y0);
      if (hits(cx, cy)) continue;
      const d = Math.hypot(cx - x, cy - y);
      if (!best || d < best.d) best = { x: cx, y: cy, d };
    }
  }
  return best ? { x: best.x, y: best.y } : { x, y };
}
export function normalizeGameKeys(keys) {
  if (!Array.isArray(keys)) return null;
  return [...new Set(keys.filter((k) => GAME_KEY_SET.has(k) || isMacroId(k)))].slice(0, MAX_GAME_KEYS);
}

// Shared game-mode layout. `profile()` names the layout in use: P0 is the
// top-level keys/pos, other profiles live under `profiles`. Made buttons
// (`macros`) are shared by every profile.
export function createLayoutSync({ fetchImpl, storage, configUrl = '/hkt-config.json', base, profile = () => 'P0', defaultProfileName = 'Default' } = {}) {
  const doFetch = fetchImpl || ((...args) => fetch(...args));
  const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
  let urlPromise = null;
  const readCache = (name, norm, fallback) => {
    try {
      const v = norm(JSON.parse(store?.getItem(name) || 'null'));
      if (v) return v;
    } catch {}
    return fallback();
  };
  const writeCache = (name, value) => {
    try {
      store?.setItem(name, JSON.stringify(value));
    } catch {}
  };
  const CACHE = 'tailremote.hkt.gameLayout';
  const cachedP0 = () => readCache(CACHE, (v) => normalizeGameKeys(v?.keys), () => [...DEFAULT_GAME_KEYS]);
  const cache = (keys) => writeCache(CACHE, { keys });
  const PAD_CACHE = 'tailremote.hkt.padMap';
  const cachedPad = () => readCache(PAD_CACHE, normalizePadMap, () => ({ ...DEFAULT_PAD_MAP }));
  const cachePad = (pad) => writeCache(PAD_CACHE, pad);
  const POS_CACHE = 'tailremote.hkt.gamePos';
  const cachedP0Pos = () => readCache(POS_CACHE, normalizeGamePos, () => ({}));
  const cachePos = (pos) => writeCache(POS_CACHE, pos);
  const MACRO_CACHE = 'tailremote.hkt.gameMacros';
  const cachedMacros = () => readCache(MACRO_CACHE, (v) => (v ? normalizeMacros(v) : null), () => ({}));
  const PROFILE_CACHE = 'tailremote.hkt.gameProfiles';
  const cachedProfiles = () => readCache(PROFILE_CACHE, (v) => (v ? normalizeProfiles(v, defaultProfileName) : null), () => normalizeProfiles(null, defaultProfileName));
  const pid = () => {
    const id = profile?.();
    return isProfileId(id) ? id : 'P0';
  };
  function storeUrl() {
    urlPromise ||= (async () => {
      try {
        const res = await doFetch(configUrl, { cache: 'no-store' });
        if (!res.ok) return null;
        const url = (await res.json())?.layoutStore;
        return url ? new URL(url, base || location.href).href : null;
      } catch {
        return null;
      }
    })();
    return urlPromise;
  }
  // GET the whole store document; null when unreachable.
  async function getDoc() {
    const url = await storeUrl();
    if (!url) return null;
    try {
      const res = await doFetch(url, { cache: 'no-store' });
      if (!res.ok) throw new Error(String(res.status));
      return (await res.json()) || {};
    } catch {
      return null;
    }
  }
  // PUT some fields; the saved document, or null when unreachable.
  async function putDoc(body) {
    const url = await storeUrl();
    if (!url) return null;
    try {
      const res = await doFetch(url, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      if (!res.ok) throw new Error(String(res.status));
      return (await res.json()) || {};
    } catch {
      return null;
    }
  }
  async function pullProfiles() {
    const doc = await getDoc();
    if (!doc) return { profiles: cachedProfiles(), shared: false };
    const profiles = normalizeProfiles(doc.profiles, defaultProfileName);
    writeCache(PROFILE_CACHE, profiles);
    return { profiles, shared: true };
  }
  async function putProfiles(profiles) {
    const clean = normalizeProfiles(profiles, defaultProfileName);
    writeCache(PROFILE_CACHE, clean);
    const doc = await putDoc({ profiles: clean });
    if (!doc) return { profiles: clean, shared: false };
    const saved = normalizeProfiles(doc.profiles, defaultProfileName);
    writeCache(PROFILE_CACHE, saved);
    return { profiles: saved, shared: true };
  }
  // One field (keys or pos) of a profile other than P0.
  async function pullOther(field) {
    const { profiles, shared } = await pullProfiles();
    const p = profiles[pid()];
    return p ? { [field]: p[field], shared } : { [field]: field === 'keys' ? [] : {}, shared, missing: true };
  }
  async function pushOther(field, value) {
    const id = pid();
    const latest = await pullProfiles();
    if (!latest.profiles[id]) return { [field]: value, shared: latest.shared, missing: true };
    latest.profiles[id] = { ...latest.profiles[id], [field]: value };
    const saved = latest.shared ? await putProfiles(latest.profiles) : (writeCache(PROFILE_CACHE, latest.profiles), { profiles: latest.profiles, shared: false });
    return { [field]: saved.profiles[id]?.[field] ?? value, shared: saved.shared };
  }
  return {
    cached: () => (pid() === 'P0' ? cachedP0() : cachedProfiles()[pid()]?.keys ?? []),
    // -> { keys, shared }: shared is false when the store is unreachable;
    // missing is true when the profile in use no longer exists.
    async pull() {
      if (pid() !== 'P0') return pullOther('keys');
      const doc = await getDoc();
      if (!doc) return { keys: cachedP0(), shared: false };
      const keys = normalizeGameKeys(doc.keys);
      if (!keys) return this.push(cachedP0());
      cache(keys);
      return { keys, shared: true };
    },
    // Apply one change (add/remove) to the latest shared layout, so edits
    // made on another device in the meantime are kept.
    async update(change) {
      const latest = await this.pull();
      return this.push(change(latest.keys));
    },
    async push(keys) {
      const clean = normalizeGameKeys(keys) || [];
      if (pid() !== 'P0') return pushOther('keys', clean);
      cache(clean);
      const doc = await putDoc({ keys: clean });
      if (!doc) return { keys: clean, shared: false };
      return { keys: normalizeGameKeys(doc.keys) || clean, shared: true };
    },
    // Joystick mapping lives in the same store under `pad`; null = defaults.
    async pullPad() {
      const doc = await getDoc();
      if (!doc) return { pad: cachedPad(), shared: false };
      const pad = normalizePadMap(doc.pad) || { ...DEFAULT_PAD_MAP };
      cachePad(pad);
      return { pad, shared: true };
    },
    async updatePad(change) {
      const latest = await this.pullPad();
      const pad = normalizePadMap(change({ ...latest.pad })) || {};
      cachePad(pad);
      const doc = await putDoc({ pad });
      if (!doc) return { pad, shared: false };
      return { pad: normalizePadMap(doc.pad) || pad, shared: true };
    },
    cachedPad,
    // Free button positions: `pos` (P0) or the profile's own.
    cachedPos: () => (pid() === 'P0' ? cachedP0Pos() : cachedProfiles()[pid()]?.pos ?? {}),
    async pullPos() {
      if (pid() !== 'P0') return pullOther('pos');
      const doc = await getDoc();
      if (!doc) return { pos: cachedP0Pos(), shared: false };
      const pos = normalizeGamePos(doc.pos) || {};
      cachePos(pos);
      return { pos, shared: true };
    },
    async updatePos(change) {
      const latest = await this.pullPos();
      const pos = normalizeGamePos(change({ ...latest.pos })) || {};
      if (pid() !== 'P0') return pushOther('pos', pos);
      cachePos(pos);
      const doc = await putDoc({ pos });
      if (!doc) return { pos, shared: false };
      return { pos: normalizeGamePos(doc.pos) || pos, shared: true };
    },
    // Made buttons, shared by every profile.
    cachedMacros,
    async pullMacros() {
      const doc = await getDoc();
      if (!doc) return { macros: cachedMacros(), shared: false };
      const macros = normalizeMacros(doc.macros);
      writeCache(MACRO_CACHE, macros);
      return { macros, shared: true };
    },
    async updateMacros(change) {
      const latest = await this.pullMacros();
      const macros = normalizeMacros(change({ ...latest.macros }));
      writeCache(MACRO_CACHE, macros);
      const doc = latest.shared ? await putDoc({ macros }) : null;
      if (!doc) return { macros, shared: false };
      const saved = normalizeMacros(doc.macros);
      writeCache(MACRO_CACHE, saved);
      return { macros: saved, shared: true };
    },
    // Profile list: { P0: {name}, P1: {name, keys, pos}, … }.
    cachedProfiles,
    pullProfiles,
    async updateProfiles(change) {
      const latest = await pullProfiles();
      const next = change(structuredClone(latest.profiles));
      if (!latest.shared) {
        const clean = normalizeProfiles(next, defaultProfileName);
        writeCache(PROFILE_CACHE, clean);
        return { profiles: clean, shared: false };
      }
      return putProfiles(next);
    },
  };
}

// ---------------------------------------------------------------------------
// Joystick (Gamepad API). Each physical input has an id: `b<n>` for button n,
// `a<n>+` / `a<n>-` for axis n pushed past the threshold. The map from ids to
// keyboard codes is shared like the game-mode layout.

export const PAD_ARROWS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
// Mouse buttons a joystick button can hold (value = pointer button number).
export const PAD_MOUSE = { MouseLeft: 0, MouseMiddle: 1, MouseRight: 2 };
export const PAD_KEY_GROUPS = [['gameGroupArrows', PAD_ARROWS], ['gameGroupMouse', ['MouseLeft', 'MouseRight', 'MouseMiddle']], ...GAME_KEY_GROUPS];
// Axes 0-3 are the two sticks of a standard pad: they move the mouse and are
// never mapped to keys. Higher axes (hat switches on other pads) can be.
export const MOUSE_AXES = 4;
const PAD_KEY_SET = new Set(PAD_KEY_GROUPS.flatMap(([, codes]) => codes));
export const DEFAULT_PAD_MAP = {
  b12: 'ArrowUp', b13: 'ArrowDown', b14: 'ArrowLeft', b15: 'ArrowRight',
  b0: 'AltLeft',
};
export const MAX_PAD_INPUTS = 40;
const PAD_ID_RE = /^(b\d{1,2}|a\d[+-])$/;
export function normalizePadMap(map) {
  if (!map || typeof map !== 'object' || Array.isArray(map)) return null;
  const out = {};
  for (const [id, code] of Object.entries(map)) {
    if (Object.keys(out).length >= MAX_PAD_INPUTS) break;
    const axis = /^a(\d)/.exec(id);
    if (axis && +axis[1] < MOUSE_AXES) continue;
    if (PAD_ID_RE.test(id) && PAD_KEY_SET.has(code)) out[id] = code;
  }
  return out;
}
// Labels follow the W3C "standard" layout (Xbox names; position for others).
const PAD_BUTTONS = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'L3', 'R3', 'D-pad ↑', 'D-pad ↓', 'D-pad ←', 'D-pad →', 'Home'];
const PAD_AXES = [['L ←', 'L →'], ['L ↑', 'L ↓'], ['R ←', 'R →'], ['R ↑', 'R ↓']];
export function padInputLabel(id, standard = true) {
  let m = /^b(\d+)$/.exec(id);
  if (m) return standard && PAD_BUTTONS[+m[1]] ? PAD_BUTTONS[+m[1]] : '#' + m[1];
  m = /^a(\d)([+-])$/.exec(id);
  if (m) return standard && PAD_AXES[+m[1]] ? PAD_AXES[+m[1]][m[2] === '+' ? 1 : 0] : 'Axis ' + m[1] + m[2];
  return id;
}
export function padInputOrder(id) {
  const m = /^([ab])(\d+)([+-]?)$/.exec(id);
  return m ? (m[1] === 'b' ? 0 : 1000) + +m[2] * 2 + (m[3] === '+' ? 1 : 0) : 9999;
}
// Ids active on one gamepad. Axes use hysteresis: they turn on past `on` and
// stay on until they fall under `off`, so a stick resting near the line does
// not chatter.
export function readPadInputs(gp, previous = new Set(), on = 0.5, off = 0.35, firstKeyAxis = MOUSE_AXES) {
  const active = new Set();
  (gp?.buttons || []).forEach((b, i) => {
    if (b && (b.pressed || (typeof b === 'object' && b.value > 0.5))) active.add('b' + i);
  });
  (gp?.axes || []).forEach((v, i) => {
    // Hat switches rest outside -1..1; ignore those values.
    if (i < firstKeyAxis || !(Math.abs(v) <= 1.05)) return;
    for (const [dir, sign] of [['+', 1], ['-', -1]]) {
      const id = 'a' + i + dir;
      const x = v * sign;
      if (x >= on || (previous.has(id) && x >= off)) active.add(id);
    }
  });
  return active;
}
// Stick deflection as a velocity in -1..1 per axis, with a radial dead zone
// and a squared curve for fine aiming. The left stick (axes 0, 1) moves the
// mouse; pass [[2, 3]] for the right stick.
export function stickVector(gp, deadzone = 0.15, sticks = [[0, 1]]) {
  const a = gp?.axes || [];
  let x = 0;
  let y = 0;
  for (const [ix, iy] of sticks) {
    const sx = Number(a[ix]) || 0;
    const sy = Number(a[iy]) || 0;
    if (Math.abs(sx) > 1.05 || Math.abs(sy) > 1.05) continue;
    const mag = Math.min(1, Math.hypot(sx, sy));
    if (mag <= deadzone) continue;
    const t = (mag - deadzone) / (1 - deadzone);
    const k = (t * t) / mag;
    x += sx * k;
    y += sy * k;
  }
  return { x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y)) };
}
// Right stick as a scroll velocity. A mostly vertical push scrolls only
// vertically (and the other way round) so a slightly crooked thumb does not
// also scroll sideways.
export function scrollVector(gp, deadzone = 0.2) {
  const v = stickVector(gp, deadzone, [[2, 3]]);
  if (Math.abs(v.x) < Math.abs(v.y) * 0.5) v.x = 0;
  else if (Math.abs(v.y) < Math.abs(v.x) * 0.5) v.y = 0;
  return v;
}
// Collects stick scroll as wheel pixels and sends whole pixels at most every
// `interval` ms, so the host gets a steady stream of integer deltas instead
// of one fraction per frame (Windows drops fractions).
export function createWheelPacer({ send, rate = 1600, interval = 40 }) {
  let ax = 0;
  let ay = 0;
  let last = -Infinity;
  return {
    add(x, y, dtMs, now) {
      ax += (x * rate * dtMs) / 1000;
      ay += (y * rate * dtMs) / 1000;
      if (now - last < interval) return false;
      const dx = Math.trunc(ax) || 0;
      const dy = Math.trunc(ay) || 0;
      if (!dx && !dy) return false;
      ax -= dx;
      ay -= dy;
      last = now;
      send(dx, dy);
      return true;
    },
    reset() {
      ax = 0;
      ay = 0;
    },
  };
}
// Turns gamepad snapshots into key presses. press/release take an owner so
// HeldKeys can share one key between a stick and a D-pad. While `learning`,
// the next new input goes to onLearn instead of the remote.
export function createPadDriver({ getMap, press, release, move = () => {}, scroll = () => {}, onLearn = () => {}, onInput = () => {}, isBlocked = () => false }) {
  const states = new Map(); // gamepad index -> Set of active ids
  const owned = new Set();
  const driver = {
    learning: false,
    poll(gamepads, dtMs = 16) {
      const seen = new Set();
      let mx = 0;
      let my = 0;
      let sx = 0;
      let sy = 0;
      for (const gp of gamepads || []) {
        if (!gp || gp.connected === false) continue;
        seen.add(gp.index);
        const prev = states.get(gp.index) || new Set();
        const now = readPadInputs(gp, prev);
        states.set(gp.index, now);
        const v = stickVector(gp);
        mx += v.x;
        my += v.y;
        const w = scrollVector(gp);
        sx += w.x;
        sy += w.y;
        for (const id of prev) if (!now.has(id)) driver.up(gp.index, id);
        for (const id of now) {
          if (prev.has(id)) continue;
          onInput(id, gp);
          if (driver.learning) {
            driver.learning = false;
            onLearn(id, gp);
            continue;
          }
          const code = getMap()[id];
          if (!code || isBlocked()) continue;
          const owner = 'pad' + gp.index + ':' + id;
          owned.add(owner);
          press(owner, code);
        }
      }
      for (const index of [...states.keys()]) {
        if (seen.has(index)) continue;
        for (const id of states.get(index)) driver.up(index, id);
        states.delete(index);
      }
      if (driver.learning || isBlocked()) return;
      const dt = Math.max(0, Math.min(50, dtMs));
      const clamp = (v) => Math.max(-1, Math.min(1, v));
      if (mx || my) move(clamp(mx), clamp(my), dt);
      scroll(clamp(sx), clamp(sy), dt);
    },
    up(index, id) {
      const owner = 'pad' + index + ':' + id;
      if (owned.delete(owner)) release(owner);
    },
    releaseAll() {
      for (const owner of [...owned]) {
        owned.delete(owner);
        release(owner);
      }
    },
    learn(on = true) {
      driver.releaseAll();
      driver.learning = on;
    },
  };
  return driver;
}

// ---------------------------------------------------------------------------
// Window mode: zoom the stream to one host window. The macOS side door lists
// windows and display bounds in global points (/hkt/windows); the stream shows
// one display, so a window becomes a fraction of that display.

export function pickDisplay(displays, displayId) {
  if (!Array.isArray(displays) || !displays.length) return null;
  const id = String(displayId || '').toLowerCase();
  return displays.find((d) => d.id && d.id.toLowerCase() === id) || displays.find((d) => d.main) || displays[0];
}

// Window rectangle as fractions of the display, clipped to it; null if the
// window is not on that display.
export function windowFraction(win, display) {
  if (!win || !display || !(display.w > 0) || !(display.h > 0)) return null;
  const left = Math.max(win.x, display.x);
  const top = Math.max(win.y, display.y);
  const right = Math.min(win.x + win.w, display.x + display.w);
  const bottom = Math.min(win.y + win.h, display.y + display.h);
  if (right - left < 20 || bottom - top < 20) return null;
  return {
    x: (left - display.x) / display.w,
    y: (top - display.y) / display.h,
    w: (right - left) / display.w,
    h: (bottom - top) / display.h,
  };
}

// zoomAt arguments that fit `rect` (fractions of the stream) in the viewport.
export function zoomForRect(frame, viewport, scale, rect, margin = 0.96) {
  if (!frame || !viewport || !rect) return null;
  const baseWidth = frame.width / scale;
  const baseHeight = frame.height / scale;
  const next = Math.max(1, Math.min(viewport.width / (baseWidth * rect.w), viewport.height / (baseHeight * rect.h)) * margin);
  return {
    scale: next,
    anchor: { x: frame.left + (rect.x + rect.w / 2) * frame.width, y: frame.top + (rect.y + rect.h / 2) * frame.height },
    target: { x: viewport.left + viewport.width / 2, y: viewport.top + viewport.height / 2 },
  };
}

// CSS clip-path that keeps only `rect` (fractions of the stream) of the video.
export function cropInset(rect) {
  if (!rect) return '';
  const pct = (v) => Math.max(0, Math.min(100, v * 100)).toFixed(3) + '%';
  return 'inset(' + [rect.y, 1 - rect.x - rect.w, 1 - rect.y - rect.h, rect.x].map(pct).join(' ') + ')';
}

const sameRect = (a, b) => a && b && ['x', 'y', 'w', 'h'].every((k) => Math.abs(a[k] - b[k]) < 0.003);

// ---------------------------------------------------------------------------
// Settings stored per host in this browser.

const SCROLL_SPEED_MIN = 0.25;
const SCROLL_SPEED_MAX = 3;
function loadSettings(hostKey) {
  let raw = {};
  try {
    raw = JSON.parse(localStorage.getItem('tailremote.hkt.' + hostKey)) ?? {};
  } catch {}
  return {
    viewOnly: Boolean(raw.viewOnly),
    alignTop: raw.alignTop === true,
    speed: Number.isFinite(raw.speed) ? Math.min(3, Math.max(0.4, raw.speed)) : 1,
    gameHangul: raw.gameHangul === true || raw.gameHangul === 'on' ? 'on' : ['off', 'keys'].includes(raw.gameHangul) ? raw.gameHangul : 'auto',
    typing: raw.typing === 'sentence' ? 'sentence' : 'live',
    scrollSpeed: Number.isFinite(raw.scrollSpeed) ? Math.min(SCROLL_SPEED_MAX, Math.max(SCROLL_SPEED_MIN, raw.scrollSpeed)) : 1,
    scrollInvert: Boolean(raw.scrollInvert),
    profile: isProfileId(raw.profile) ? raw.profile : 'P0',
  };
}

function saveSettings(hostKey, settings) {
  try {
    localStorage.setItem('tailremote.hkt.' + hostKey, JSON.stringify(settings));
  } catch {}
}

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === 'text') node.textContent = value;
    else if (key === 'class') node.className = value;
    else node.setAttribute(key, value);
  }
  node.append(...children);
  return node;
}

const ARROWS = [
  ['ArrowUp', '▲'],
  ['ArrowLeft', '◀'],
  ['ArrowDown', '▼'],
  ['ArrowRight', '▶'],
];
const GAME_APP_RE = /maplestory|메이플/i;
const HOLD_CODES = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'AltLeft']);

export function installHktExtras({ input, getHost, touchViewer, toolbar, restoreStageFocus, zoom }) {
  const viewer = document.getElementById('viewer') || document.body;
  const hostKey = () => getHost?.()?.name || 'default';
  let settingsKey = null;
  let settings;
  const current = () => {
    const key = hostKey();
    if (key !== settingsKey) {
      settingsKey = key;
      settings = loadSettings(key);
      paintViewOnly();
    }
    return settings;
  };
  const update = (patch) => {
    Object.assign(current(), patch);
    saveSettings(settingsKey, settings);
  };

  // Held keys shared by the move pad and the soft-keyboard bar.
  const held = new HeldKeys({
    down: (code) => input.keyDown(code),
    up: (code) => input.keyUp(code),
    show: (code, down) => {
      for (const btn of document.querySelectorAll('[data-hkt-hold="' + code + '"]')) {
        btn.classList.toggle('held', down);
        btn.setAttribute('aria-pressed', String(down));
      }
    },
  });
  input.onReleaseAll(() => held.releaseAll());
  // Front app watcher: fork hosts (macOS app, Windows host) answer /hkt/front
  // with the frontmost app. Official hosts return 404, which turns Auto off.
  const front = { app: '', supported: null, timer: null };
  async function refreshFront() {
    if (front.supported === false) return;
    try {
      const res = await fetch('/hkt/front', { cache: 'no-store' });
      if (!res.ok) {
        front.supported = false;
        return;
      }
      front.app = String((await res.json()).app || '');
      front.supported = true;
    } catch {}
  }
  const frontIsGame = () => GAME_APP_RE.test(front.app);
  function watchFront(active) {
    clearInterval(front.timer);
    front.timer = null;
    if (!active || current().gameHangul !== 'auto') return;
    refreshFront();
    front.timer = setInterval(refreshFront, 1000);
  }
  // Input source switching (macOS side door only). null = not checked yet.
  const keys = { supported: null };
  const sourceClient = createInputSourceClient();
  async function checkKeys() {
    if (keys.supported !== null) return keys.supported;
    try {
      await sourceClient.get();
      keys.supported = true;
    } catch {
      keys.supported = false;
    }
    return keys.supported;
  }
  checkKeys();
  const keyTyper = createKeyTyper({
    input,
    source: sourceClient,
    canReadSource: () => keys.supported !== false,
    // The macOS fork app types the character itself (keyText). On a Mac behind
    // the side door each switch takes the focus for a moment, which would close
    // Spotlight or an open menu, so letters go as text while Hangul is on.
    canSwitchForPlain: () => getHost?.()?.platform !== 'macos',
    onUnsupported: () => (keys.supported = false),
  });
  const hasLatched = () => ['ShiftLeft', 'ControlLeft', 'AltLeft', 'MetaLeft'].some((code) => input.hasModifier(code));
  // Enter and navigation keys are held like a game-mode button tap. Erasing
  // keys stay instant so key repeat keeps up; latched modifiers need keyTap.
  function pressKey(code) {
    if (code === 'Backspace' || code === 'Delete' || hasLatched()) {
      input.keyTap(code);
      return;
    }
    input.sequence(async ({ down, up }) => {
      down(code);
      await new Promise((resolve) => setTimeout(resolve, MIN_TAP_MS));
      up(code);
    });
  }
  input.setKeySender(pressKey);
  const textStrategy = () => {
    const mode = current().gameHangul;
    if (mode === 'on') return 'paste';
    if (mode === 'keys') return keys.supported === false ? 'raw' : 'keys';
    if (mode === 'auto' && frontIsGame()) return keys.supported === false ? 'paste' : 'keys';
    return 'raw';
  };
  input.setTextSender(createTextRouter({ input, getHost, strategy: textStrategy, keyTyper, hasLatched }));
  const softKeyboard = document.getElementById('softKeyboard');
  softKeyboard?.addEventListener('focus', () => watchFront(true));
  softKeyboard?.addEventListener('blur', () => {
    if (document.activeElement !== field) watchFront(false);
  });

  function bindHold(button, code) {
    button.dataset.hktHold = code;
    button.setAttribute('aria-pressed', 'false');
    button.onclick = null;
    const owner = (e) => code + ':' + e.pointerId;
    button.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (current().viewOnly || button.closest?.('#hktMovePad.editing')) return;
      try { button.setPointerCapture?.(e.pointerId); } catch {}
      held.press(owner(e), code);
    });
    const end = (cancel) => (e) => {
      e.stopPropagation();
      held.release(owner(e), cancel);
    };
    button.addEventListener('pointerup', end(false));
    button.addEventListener('pointercancel', end(true));
    button.addEventListener('lostpointercapture', end(false));
    button.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  // --- View-only badge -----------------------------------------------------
  const badge = el('div', { id: 'hktViewOnlyBadge', role: 'status', text: tr('viewOnlyBadge') });
  badge.hidden = true;
  viewer.append(badge);
  function paintViewOnly() {
    badge.hidden = !settings.viewOnly;
    document.body.classList.toggle('hkt-view-only', settings.viewOnly);
  }

  // --- Settings sheet -------------------------------------------------------
  const sheet = el('div', { id: 'hktSheet', role: 'dialog', 'aria-label': tr('controlsTitle') });
  sheet.hidden = true;
  viewer.append(sheet);

  function toggleRow(label, sub, checked, onChange) {
    const box = el('input', { type: 'checkbox', role: 'switch' });
    box.checked = checked;
    box.addEventListener('change', () => onChange(box.checked));
    return el('label', { class: 'hktRow' }, [
      el('span', { class: 'hktRowText' }, [el('span', { class: 'hktRowTitle', text: label }), el('span', { class: 'hktRowSub', text: sub })]),
      box,
    ]);
  }

  function renderSheet() {
    const s = current();
    const rows = [
      el('div', { class: 'hktSheetTitle', text: tr('controlsTitle') }),
      toggleRow(tr('viewOnly'), tr('viewOnlySub'), s.viewOnly, (on) => {
        if (on) input.releaseAll();
        update({ viewOnly: on });
        paintViewOnly();
      }),
      toggleRow(tr('alignTop'), tr('alignTopSub'), s.alignTop, (on) => {
        update({ alignTop: on });
        zoom.setAlignTop(on);
      }),
    ];
    if (touchViewer) {
      const value = el('span', { class: 'hktSpeedValue', text: '×' + s.speed.toFixed(1) });
      const range = el('input', { type: 'range', min: '0.4', max: '3', step: '0.1', 'aria-label': tr('speed') });
      range.value = String(s.speed);
      range.addEventListener('input', () => {
        const speed = Number(range.value);
        value.textContent = '×' + speed.toFixed(1);
        update({ speed });
      });
      rows.push(
        el('div', { class: 'hktRow hktSpeed' }, [
          el('span', { class: 'hktRowText' }, [el('span', { class: 'hktRowTitle', text: tr('speed') }), el('span', { class: 'hktRowSub', text: tr('speedSub') })]),
          value,
          range,
        ]),
      );
    }
    const gameSub = el('span', { class: 'hktRowSub' });
    const paintGame = () => {
      const mode = current().gameHangul;
      let text;
      if (mode === 'on') text = tr('gameOnSub');
      else if (mode === 'off') text = tr('gameOffSub');
      else if (mode === 'keys') text = tr(keys.supported === false ? 'gameKeysMissing' : 'gameKeysSub');
      else {
        text = tr(keys.supported === false ? 'gameAutoPasteSub' : 'gameAutoSub');
        text += front.supported === false ? '. ' + tr('frontUnknown') : front.app ? ` (${tr('frontNow')}: ${front.app})` : '';
      }
      gameSub.textContent = text;
      for (const b of gameModes.children) b.setAttribute('aria-pressed', String(b.getAttribute('data-game') === mode));
    };
    const gameModes = el('div', { class: 'hktSegmented', role: 'group', 'aria-label': tr('gameHangul') });
    for (const [mode, label] of [['auto', tr('gameAuto')], ['keys', tr('gameKeys')], ['on', tr('gameOn')], ['off', tr('gameOff')]]) {
      const b = el('button', { type: 'button', 'data-game': mode, text: label });
      b.addEventListener('click', () => {
        update({ gameHangul: mode });
        paintGame();
      });
      gameModes.append(b);
    }
    rows.push(el('div', { class: 'hktRow hktGame' }, [
      el('span', { class: 'hktRowText' }, [el('span', { class: 'hktRowTitle', text: tr('gameHangul') }), gameSub]),
      gameModes,
    ]));
    paintGame();
    Promise.all([refreshFront(), checkKeys()]).then(paintGame);
    const joyOpen = el('button', { type: 'button', class: 'hktJoyOpen', text: tr('joySetup') });
    joyOpen.addEventListener('click', () => setJoySheet(true));
    rows.push(el('div', { class: 'hktRow hktJoySetting' }, [
      el('span', { class: 'hktRowText' }, [el('span', { class: 'hktRowTitle', text: tr('joy') }), el('span', { class: 'hktRowSub', 'data-joy-status': '', text: joyStatusText() })]),
      joyOpen,
    ]));
    sheet.replaceChildren(...rows);
  }

  const controlsButton = el('button', { id: 'hktControlsButton', type: 'button', 'aria-label': tr('controls'), 'aria-haspopup': 'dialog', 'aria-expanded': 'false' });
  controlsButton.innerHTML =
    '<svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M3 4h10M3 8h10M3 12h10"/><circle cx="6" cy="4" r="1.4" fill="currentColor"/><circle cx="10.5" cy="8" r="1.4" fill="currentColor"/><circle cx="5" cy="12" r="1.4" fill="currentColor"/></svg>';
  controlsButton.append(el('span', { class: 'btnLabel', text: tr('controls') }));
  const anchor = toolbar?.querySelector('#updateButton');
  if (anchor) anchor.before(controlsButton);
  else toolbar?.append(controlsButton);

  function setSheet(open) {
    sheet.hidden = !open;
    controlsButton.setAttribute('aria-expanded', String(open));
    if (open) renderSheet();
    else restoreStageFocus?.(controlsButton);
  }
  controlsButton.addEventListener('click', (e) => {
    e.stopPropagation();
    setSheet(sheet.hidden);
  });
  document.addEventListener('pointerdown', (e) => {
    if (sheet.hidden || sheet.contains(e.target) || controlsButton.contains(e.target)) return;
    setSheet(false);
  });

  // --- Window mode (zoom to one host window) --------------------------------
  const windowButton = el('button', { id: 'hktWindowButton', type: 'button', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'aria-label': tr('windowMode') });
  windowButton.innerHTML =
    '<svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><rect x="1.75" y="2.75" width="12.5" height="10.5" rx="1.75"/><path d="M1.75 5.75h12.5"/><rect x="4.5" y="8" width="5" height="3" rx=".6"/></svg>';
  windowButton.append(el('span', { class: 'btnLabel', text: tr('windowMode') }));
  windowButton.hidden = true;
  controlsButton.before(windowButton);
  const windowSheet = el('div', { id: 'hktWindowSheet', role: 'dialog', 'aria-label': tr('windowPick') });
  windowSheet.hidden = true;
  viewer.append(windowSheet);
  const windowBadge = el('div', { id: 'hktWindowBadge', role: 'status' });
  windowBadge.hidden = true;
  viewer.append(windowBadge);
  const win = { target: null, rect: null, timer: null };
  const canZoom = Boolean(zoom?.zoomAt);
  const currentDisplayId = () => decodeURIComponent((location.pathname.match(/\/display\/([^/]+)/) || [])[1] || '');

  async function fetchWindows() {
    const res = await fetch('/hkt/windows', { cache: 'no-store' });
    if (!res.ok) throw new Error(String(res.status));
    const data = await res.json();
    const display = pickDisplay(data.displays, currentDisplayId());
    const list = (data.windows || [])
      .map((w) => ({ ...w, rect: windowFraction(w, display) }))
      .filter((w) => w.rect);
    return list;
  }
  if (canZoom) {
    fetch('/hkt/windows', { cache: 'no-store' })
      .then((res) => (windowButton.hidden = !res.ok))
      .catch(() => {});
  }
  const screen = document.getElementById('screen');
  function zoomToWindow(rect) {
    const plan = zoomForRect(zoom.frame, zoom.viewport, zoom.scale, rect, 1);
    if (!plan) return false;
    zoom.zoomAt(plan.scale, plan.anchor, plan.target, rect);
    if (screen) screen.style.clipPath = cropInset(rect);
    win.rect = rect;
    return true;
  }
  let refitTimer = null;
  window.addEventListener('resize', () => {
    if (!win.rect) return;
    clearTimeout(refitTimer);
    refitTimer = setTimeout(() => win.rect && zoomToWindow(win.rect), 150);
  });
  function paintWindowBadge(note) {
    windowBadge.replaceChildren();
    if (note) {
      windowBadge.append(el('span', { text: note }));
      windowBadge.hidden = false;
      setTimeout(() => {
        if (!win.target) windowBadge.hidden = true;
      }, 3000);
      return;
    }
    windowBadge.hidden = !win.target;
    if (!win.target) return;
    const exit = el('button', { type: 'button', class: 'hktWindowExit', 'aria-label': tr('windowExit'), text: '×' });
    exit.addEventListener('click', () => exitWindowMode());
    const { app, title } = win.target;
    windowBadge.append(el('span', { class: 'hktWindowName', text: title && title !== app ? app + ' · ' + title : app }), exit);
  }
  function exitWindowMode(note) {
    clearInterval(win.timer);
    win.timer = null;
    win.target = win.rect = null;
    if (screen) screen.style.clipPath = '';
    if (zoom?.viewport) {
      const vp = zoom.viewport;
      const mid = { x: vp.left + vp.width / 2, y: vp.top + vp.height / 2 };
      zoom.zoomAt(1, mid, mid, null);
    }
    document.body.classList.remove('hkt-window-mode');
    paintWindowBadge(note);
  }
  async function followWindow() {
    if (!win.target) return;
    let list;
    try {
      list = await fetchWindows();
    } catch {
      return;
    }
    if (!win.target) return;
    const found = list.find((w) => w.id === win.target.id);
    if (!found) return exitWindowMode(tr('windowGone'));
    if (!sameRect(found.rect, win.rect)) zoomToWindow(found.rect);
  }
  async function enterWindowMode(w) {
    setWindowSheet(false);
    win.target = { id: w.id, pid: w.pid, app: w.app, title: w.title };
    document.body.classList.add('hkt-window-mode');
    paintWindowBadge();
    if (!current().viewOnly) {
      try {
        await fetch('/hkt/windows/focus', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pid: w.pid, id: w.id }) });
      } catch {}
    }
    zoomToWindow(w.rect);
    clearInterval(win.timer);
    win.timer = setInterval(followWindow, 1000);
    setTimeout(followWindow, 400);
  }
  async function renderWindowSheet() {
    const head = el('div', { class: 'hktRowText' }, [el('span', { class: 'hktSheetTitle', text: tr('windowPick') }), el('span', { class: 'hktRowSub', text: tr('windowPickSub') })]);
    const status = el('div', { class: 'hktRowSub', text: tr('windowLoading') });
    windowSheet.replaceChildren(head, status);
    let list;
    try {
      list = await fetchWindows();
    } catch {
      status.textContent = tr('windowFailed');
      return;
    }
    const rows = [];
    const all = el('button', { type: 'button', class: 'hktWindowRow' + (win.target ? '' : ' current'), 'data-window': 'all' }, [el('span', { class: 'hktRowTitle', text: tr('windowAll') })]);
    all.addEventListener('click', () => {
      setWindowSheet(false);
      exitWindowMode();
    });
    rows.push(all);
    for (const w of list) {
      const b = el('button', { type: 'button', class: 'hktWindowRow' + (win.target?.id === w.id ? ' current' : ''), 'data-window': String(w.id) }, [
        el('span', { class: 'hktRowTitle', text: w.app || '?' }),
        el('span', { class: 'hktRowSub', text: (w.title && w.title !== w.app ? w.title + ' · ' : '') + Math.round(w.w) + '×' + Math.round(w.h) }),
      ]);
      b.addEventListener('click', () => enterWindowMode(w));
      rows.push(b);
    }
    if (!list.length) rows.push(el('div', { class: 'hktRowSub', text: tr('windowNone') }));
    windowSheet.replaceChildren(head, el('div', { class: 'hktWindowList' }, rows));
  }
  function setWindowSheet(open) {
    windowSheet.hidden = !open;
    windowButton.setAttribute('aria-expanded', String(open));
    if (open) {
      setSheet(false);
      renderWindowSheet();
    } else restoreStageFocus?.(windowButton);
  }
  windowButton.addEventListener('click', (e) => {
    e.stopPropagation();
    setWindowSheet(windowSheet.hidden);
  });
  document.addEventListener('pointerdown', (e) => {
    if (windowSheet.hidden || windowSheet.contains(e.target) || windowButton.contains(e.target)) return;
    setWindowSheet(false);
  });

  // --- Game mode (arrows + user-chosen hold buttons) ------------------------
  const pad = el('div', { id: 'hktMovePad', role: 'group', 'aria-label': tr('move') });
  pad.hidden = true;
  const actions = el('div', { class: 'hktPadActions' });
  const cross = el('div', { class: 'hktPadCross' });
  for (const [code, label] of ARROWS) {
    const b = el('button', { type: 'button', class: 'hktPadKey', 'data-dir': code, 'aria-label': code.replace('Arrow', ''), text: label });
    bindHold(b, code);
    cross.append(b);
  }
  const closePad = el('button', { type: 'button', class: 'hktPadClose', 'aria-label': tr('moveClose'), text: '×' });
  const editPad = el('button', { type: 'button', class: 'hktPadEdit', 'aria-pressed': 'false', text: tr('gameEdit') });
  const undoPad = el('button', { type: 'button', class: 'hktPadUndo', 'aria-label': tr('gameUndo') }, [el('span', { 'aria-hidden': 'true', text: '↶' }), el('span', { text: tr('gameUndo') })]);
  undoPad.hidden = true;
  const resetPad = el('button', { type: 'button', class: 'hktPadReset', text: tr('gameReset') });
  resetPad.hidden = true;
  // "+" lives in the tool row (edit mode only), so the bottom-left corner is
  // free for placed buttons once every button has been dragged out.
  const addPad = el('button', { type: 'button', class: 'hktPadAdd', 'aria-label': tr('gameAdd'), title: tr('gameAdd'), text: '+' });
  addPad.hidden = true;
  addPad.addEventListener('click', () => {
    sheetMode = 'keys';
    setPicker(true);
  });
  // Profile chip: the layout in use; tap to switch, add or rename layouts.
  const profilePad = el('button', { type: 'button', class: 'hktPadProfile', 'aria-haspopup': 'dialog' }, [el('span', { class: 'hktProfileIcon', 'aria-hidden': 'true', text: '▤' }), el('span', { class: 'hktProfileName' })]);
  const padTools = el('div', { class: 'hktPadTools' }, [profilePad, undoPad, resetPad, addPad, editPad, closePad]);
  const padNote = el('div', { class: 'hktPadNote', role: 'status' });
  // Buttons the user placed somewhere sit in `free`; the rest stay in the
  // bottom-left group. The tools come last so a placed button never covers them.
  const free = el('div', { class: 'hktPadFree' });
  pad.append(actions, cross, free, padTools, padNote);
  viewer.append(pad);

  const layoutSync = createLayoutSync({ profile: () => current().profile, defaultProfileName: tr('profileDefault') });
  const game = { keys: layoutSync.cached(), pos: layoutSync.cachedPos(), macros: layoutSync.cachedMacros(), profiles: layoutSync.cachedProfiles(), shared: null, editing: false, dragging: false, pending: null, pendingPos: null };
  const undo = createUndoStack();
  const snapshot = () => ({ keys: [...game.keys], pos: { ...game.pos } });
  const picker = el('div', { id: 'hktKeyPicker', role: 'dialog', 'aria-label': tr('gamePickTitle') });
  picker.hidden = true;
  viewer.append(picker);

  function placeAt(node, xy) {
    node.classList.toggle('hktPlaced', Boolean(xy));
    if (xy) {
      node.style.setProperty('--fx', String(xy[0]));
      node.style.setProperty('--fy', String(xy[1]));
    } else {
      node.style.removeProperty('--fx');
      node.style.removeProperty('--fy');
    }
  }
  function renderActions() {
    held.releaseAll();
    const grouped = [];
    const placed = [];
    for (const code of game.keys) {
      const macro = isMacroId(code) ? game.macros[code] : null;
      if (isMacroId(code) && !macro) continue; // deleted on another device
      const label = macro ? macroLabel(macro) : keyLabel(code);
      const b = el('button', { type: 'button', class: 'hktPadKey hktPadAction' + (code === 'AltLeft' ? ' hktPadAlt' : '') + (macro ? ' hktPadMacro' : ''), 'data-code': code, 'aria-label': macro ? label + ', ' + tr(macro.kind === 'combo' ? 'macroCombo' : 'macroText') : label });
      if (macro) b.dataset.kind = macro.kind;
      b.append(el('span', { class: 'hktPadLabel', text: label }));
      if (macro) b.append(el('span', { class: 'hktPadKind', 'aria-hidden': 'true', text: macro.kind === 'combo' ? '⇉' : '❝' }));
      if (game.editing) {
        b.append(el('span', { class: 'hktPadRemove', 'aria-hidden': 'true', text: '−' }));
        b.setAttribute('aria-label', label + ', ' + tr('gameMove'));
        bindPlace(b, code);
      } else if (macro) {
        bindMacro(b, code);
      } else {
        bindHold(b, code);
      }
      placeAt(b, game.pos[code]);
      (game.pos[code] ? placed : grouped).push(b);
    }
    addPad.hidden = !game.editing;
    paintProfile();
    actions.replaceChildren(...grouped);
    free.replaceChildren(...placed);
    showFirstButtons();
    placeAt(cross, game.pos[PAD_CROSS]);
    cross.setAttribute('aria-label', game.editing ? tr('move') + ', ' + tr('gameMove') : tr('move'));
    padNote.textContent = game.editing ? tr('gameEditHint') + ' · ' + tr(game.shared === false ? 'gameLocal' : 'gameShared') : '';
    padNote.classList.toggle('warn', game.editing && game.shared === false);
    undoPad.hidden = !game.editing;
    undoPad.disabled = undo.size === 0;
    resetPad.hidden = !game.editing;
    resetPad.disabled = Object.keys(game.pos).length === 0;
    if (!picker.hidden) renderPicker();
    settlePlaced();
  }
  // The group wraps upward from the bottom-left (first buttons in the bottom
  // row). When it is taller than its box it scrolls; start at the bottom so
  // the first buttons, not the last, are the ones on screen.
  function showFirstButtons() {
    if (!pad.hidden) actions.scrollTop = actions.scrollHeight;
  }
  // Rects (relative to the screen) a placed control must keep clear of: the
  // bottom-left group, the cross, the other placed buttons, the tools and the
  // window-view badge.
  function rectOf(node, box) {
    if (!node || node.hidden || !node.isConnected) return null;
    const r = node.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    return { left: r.left - box.left, top: r.top - box.top, right: r.right - box.left, bottom: r.bottom - box.top };
  }
  function fixedRects(box, except = null) {
    const nodes = [...actions.children, padTools, windowBadge];
    if (!cross.classList.contains('hktPlaced')) nodes.push(cross);
    return nodes.filter((n) => n !== except).map((n) => rectOf(n, box)).filter(Boolean);
  }
  // Keep saved spots exactly where the user put them, even when two placed
  // buttons sit close or overlap: they were placed that way on purpose. Only a
  // spot that would cover the tools, the window badge or the group is moved,
  // for display only (the saved spot stays).
  function settlePlaced() {
    if (pad.hidden || game.dragging) return;
    const box = pad.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const taken = fixedRects(box);
    const placed = [cross, ...free.children].filter((n) => n.classList.contains('hktPlaced'));
    for (const node of placed) {
      const xy = game.pos[node === cross ? PAD_CROSS : node.dataset.code];
      const r = rectOf(node, box);
      if (!xy || !r) continue;
      const w = r.right - r.left;
      const h = r.bottom - r.top;
      const p = snapPlacement({ x: xy[0] * box.width, y: xy[1] * box.height, w, h }, taken, box, { snap: 0, gap: 0 });
      node.style.setProperty('--fx', String(p.x / box.width));
      node.style.setProperty('--fy', String(p.y / box.height));
    }
    scheduleReveal();
  }
  window.addEventListener('resize', () => settlePlaced());
  // The game-mode buttons cover part of the screen. While the remote cursor
  // (the drawn touch cursor) is over a button, that button fades out so what
  // is under it shows. It still works when pressed (so a key does not turn
  // into a click), and nothing fades while editing.
  const touchCursorEl = document.getElementById('touchCursor');
  // Live collection includes the tool row and follows layout/profile changes.
  const padButtons = pad.getElementsByTagName('button');
  let revealFrame = 0;
  function revealUnderCursor() {
    revealFrame = 0;
    let p = null;
    if (!pad.hidden && !game.editing && !game.dragging && touchCursorEl && !touchCursorEl.hidden) {
      const r = touchCursorEl.getBoundingClientRect();
      if (r.width || r.height) p = { x: r.left, y: r.top };
    }
    for (const n of padButtons) {
      let under = false;
      if (p && !n.hidden) {
        const r = n.getBoundingClientRect();
        under = p.x >= r.left - 4 && p.x <= r.right + 4 && p.y >= r.top - 4 && p.y <= r.bottom + 4;
      }
      n.classList.toggle('hktCursorUnder', under);
    }
  }
  const scheduleReveal = () => {
    if (!revealFrame) revealFrame = requestAnimationFrame(revealUnderCursor);
  };
  if (touchCursorEl) new MutationObserver(scheduleReveal).observe(touchCursorEl, { attributes: true, attributeFilter: ['style', 'hidden'] });
  new MutationObserver(() => settlePlaced()).observe(windowBadge, { attributes: true, attributeFilter: ['hidden'], childList: true });
  // Edit mode: drag a button (or the arrow cross) anywhere on the screen; it
  // stays fully on screen. Its spot is saved to the shared store on release,
  // as a fraction of the screen. A tap on a button's − badge removes it.
  function bindPlace(node, code) {
    node.addEventListener('pointerdown', (e) => {
      if (!game.editing || e.button > 0 || game.dragging) return;
      e.preventDefault();
      e.stopPropagation();
      const onRemove = code !== PAD_CROSS && Boolean(e.target.closest?.('.hktPadRemove'));
      const start = { x: e.clientX, y: e.clientY };
      const r0 = node.getBoundingClientRect();
      const grab = { x: e.clientX - (r0.left + r0.width / 2), y: e.clientY - (r0.top + r0.height / 2) };
      let xy = null;
      // Moving the button out of its group drops pointer capture, so follow
      // the pointer on the window instead.
      const id = e.pointerId;
      const follow = (ev) => {
        if (ev.pointerId !== id) return;
        if (!xy && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < 8) return;
        if (!xy) {
          game.dragging = true;
          node.classList.add('dragging');
          if (node.parentNode === actions) free.append(node);
        }
        // Magnet: stick to nearby controls, never overlap them.
        const box = pad.getBoundingClientRect();
        const movable = [cross, ...free.children].filter((n) => n !== node && n.classList.contains('hktPlaced'));
        const others = [...fixedRects(box, node), ...movable.map((n) => rectOf(n, box)).filter(Boolean)];
        const p = snapPlacement({ x: ev.clientX - grab.x - box.left, y: ev.clientY - grab.y - box.top, w: r0.width, h: r0.height }, others, box);
        xy = [p.x / box.width, p.y / box.height];
        placeAt(node, xy);
      };
      const finish = (ev) => {
        if (ev.pointerId !== id) return;
        window.removeEventListener('pointermove', follow, true);
        window.removeEventListener('pointerup', finish, true);
        window.removeEventListener('pointercancel', finish, true);
        node.classList.remove('dragging');
        game.dragging = false;
        if (xy) changeGamePos((pos) => ({ ...pos, [code]: xy }), true);
        else if (onRemove && ev.type === 'pointerup') removeKey(code);
        if (game.pending) applyLayout(game.pending);
        if (game.pendingPos) applyPos(game.pendingPos);
      };
      window.addEventListener('pointermove', follow, true);
      window.addEventListener('pointerup', finish, true);
      window.addEventListener('pointercancel', finish, true);
    }, code === PAD_CROSS);
  }
  // The cross listens in the capture phase so a drag in edit mode wins over
  // its arrow buttons' own handlers.
  bindPlace(cross, PAD_CROSS);
  function applyLayout(layout) {
    const { keys, shared } = layout;
    if (game.dragging) {
      game.pending = layout;
      return;
    }
    game.pending = null;
    game.shared = shared;
    if (keys.join() !== game.keys.join() || game.editing) {
      game.keys = keys;
      renderActions();
    }
  }
  function applyPos(layout) {
    if (game.dragging) {
      game.pendingPos = layout;
      return;
    }
    game.pendingPos = null;
    if (JSON.stringify(layout.pos) !== JSON.stringify(game.pos)) {
      game.pos = layout.pos;
      renderActions();
    }
  }
  async function changeGameKeys(change, record = false) {
    if (record) undo.push(snapshot());
    game.keys = normalizeGameKeys(change(game.keys)) || [];
    renderActions();
    applyLayout(await layoutSync.update(change));
    renderActions();
  }
  async function changeGamePos(change, record = false) {
    if (record) undo.push(snapshot());
    game.pos = normalizeGamePos(change({ ...game.pos })) || {};
    renderActions();
    applyPos(await layoutSync.updatePos(change));
  }
  // Removing a button also forgets its spot, so adding it again puts it back
  // in the group; one undo step brings back both.
  const removeKey = (code) => {
    undo.push(snapshot());
    changeGameKeys((keys) => keys.filter((k) => k !== code));
    if (game.pos[code]) changeGamePos((pos) => { delete pos[code]; return pos; });
  };
  const addKey = (code) => changeGameKeys((keys) => (keys.includes(code) ? keys : [...keys, code]), true);
  // Every button back to the bottom-left group and the cross back to the
  // bottom-right; one undo step brings the spots back.
  resetPad.addEventListener('click', () => {
    if (Object.keys(game.pos).length) changeGamePos(() => ({}), true);
  });
  undoPad.addEventListener('click', () => {
    const prev = undo.pop(snapshot());
    if (!prev) return renderActions();
    if (prev.keys.join() !== game.keys.join()) changeGameKeys(() => prev.keys);
    if (JSON.stringify(normalizeGamePos(prev.pos)) !== JSON.stringify(game.pos)) changeGamePos(() => ({ ...prev.pos }));
    renderActions();
  });
  let pickFor = null; // joystick input id while the picker maps a joystick button
  // What the bottom sheet shows: the key list, the made-button editor, or
  // the profile list.
  let sheetMode = 'keys';
  let macroDraft = null; // made button being edited: { id, kind, label, steps, gap, hold, text, enter }
  let sureDelete = null; // id whose delete button was pressed once
  const pickHead = (title, sub, buttons) =>
    el('div', { class: 'hktPickHead' }, [
      el('span', { class: 'hktRowText' }, [el('span', { class: 'hktRowTitle', text: title }), sub ? el('span', { class: 'hktRowSub', text: sub }) : null].filter(Boolean)),
      el('div', { class: 'hktPickButtons' }, buttons),
    ]);
  const pickButton = (text, onClick, cls = 'hktPickDone') => {
    const b = el('button', { type: 'button', class: cls, text });
    b.addEventListener('click', onClick);
    return b;
  };

  // --- Made buttons: key combos and saved sentences -------------------------
  const running = new Set();
  const paintRunning = (code) => {
    for (const b of pad.querySelectorAll('.hktPadMacro[data-code="' + code + '"]')) b.classList.toggle('held', running.has(code));
  };
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  function fireMacro(code) {
    const m = game.macros[code];
    if (!m || current().viewOnly || running.has(code)) return;
    running.add(code);
    paintRunning(code);
    const done = () => {
      running.delete(code);
      paintRunning(code);
    };
    if (m.kind === 'combo') {
      const ok = input.sequence(async (api) => {
        try {
          await runCombo(api, m, sleep);
        } finally {
          done();
        }
      });
      if (!ok) done();
      return;
    }
    // A sentence goes the same way as the text box (game Hangul included).
    // Enter before opens a game's chat box; Enter after sends it.
    const enter = (before) =>
      input.sequence(async (api) => {
        if (!before) await sleep(80);
        if (!api.down('Enter')) return;
        await sleep(MIN_TAP_MS);
        api.up('Enter');
        if (before) await sleep(150);
      });
    if (m.enter === 'both') enter(true);
    input.sendText(m.text);
    if (m.enter !== 'none') enter(false);
    if (!input.sequence(async () => done())) done();
  }
  function bindMacro(button, code) {
    button.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.button > 0 || current().viewOnly || game.editing) return;
      fireMacro(code);
    });
    button.addEventListener('pointerup', (e) => e.stopPropagation());
    button.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  function applyMacros({ macros }) {
    if (JSON.stringify(macros) === JSON.stringify(game.macros)) return;
    game.macros = macros;
    renderActions();
  }
  function openMacro(id, kind) {
    const m = id ? game.macros[id] : null;
    macroDraft = m
      ? { id, ...structuredClone(m) }
      : { id: null, kind, label: '', steps: [], gap: MACRO_GAP_DEFAULT, hold: MACRO_HOLD_DEFAULT, text: '', enter: 'none' };
    macroDraft.steps ||= [];
    macroDraft.gap ??= MACRO_GAP_DEFAULT;
    macroDraft.hold ??= MACRO_HOLD_DEFAULT;
    macroDraft.text ??= '';
    macroDraft.enter ??= 'none';
    sureDelete = null;
    sheetMode = 'macro';
    renderPicker();
    picker.scrollTop = 0;
  }
  function closeMacro() {
    macroDraft = null;
    sheetMode = 'keys';
    renderPicker();
  }
  async function saveMacro() {
    const m = normalizeMacro(macroDraft);
    if (!m) {
      showToast(tr(macroDraft.kind === 'combo' ? 'macroNeedSteps' : 'macroNeedText'));
      return;
    }
    const isNew = !macroDraft.id;
    const id = macroDraft.id || nextId('M', game.macros);
    if (isNew && (!id || Object.keys(game.macros).length >= MAX_MACROS)) {
      showToast(tr('macroFull'));
      return;
    }
    closeMacro();
    game.macros = { ...game.macros, [id]: m };
    renderActions();
    const saved = await layoutSync.updateMacros((map) => ({ ...map, [id]: m }));
    applyMacros(saved);
    if (isNew) addKey(id);
  }
  async function deleteMacro(id) {
    closeMacro();
    if (game.keys.includes(id)) removeKey(id);
    const { [id]: _gone, ...rest } = game.macros;
    game.macros = rest;
    renderActions();
    applyMacros(await layoutSync.updateMacros((map) => {
      delete map[id];
      return map;
    }));
  }
  const numberField = (value, max, onChange) => {
    const box = el('input', { type: 'number', inputmode: 'numeric', min: '0', max: String(max), step: '1', value: String(value), class: 'hktMacroNumber' });
    box.addEventListener('input', () => {
      const n = Number(box.value);
      if (box.value !== '' && Number.isFinite(n)) onChange(Math.max(0, Math.min(max, Math.round(n))), false);
    });
    box.addEventListener('change', () => onChange(Math.max(0, Math.min(max, Math.round(Number(box.value) || 0))), true));
    return box;
  };
  function msRow(title, sub, key, max, presets) {
    const chips = presets.map((ms) => {
      const b = el('button', { type: 'button', class: 'hktMsChip', 'data-ms': String(ms), 'aria-pressed': String(macroDraft[key] === ms), text: ms + 'ms' });
      b.addEventListener('click', () => {
        macroDraft[key] = ms;
        renderPicker();
      });
      return b;
    });
    const box = numberField(macroDraft[key], max, (n, commit) => {
      macroDraft[key] = n;
      for (const c of chips) c.setAttribute('aria-pressed', String(Number(c.dataset.ms) === n));
      paintTotal();
      if (commit) box.value = String(n);
    });
    box.setAttribute('aria-label', title + ' (ms)');
    box.dataset.field = key;
    return el('div', { class: 'hktMacroRow' }, [
      el('div', { class: 'hktMacroLabel' }, [el('span', { text: title }), el('span', { class: 'hktRowSub', text: sub })]),
      el('div', { class: 'hktMsLine' }, [...chips, el('label', { class: 'hktMsCustom' }, [box, el('span', { text: 'ms' })])]),
    ]);
  }
  let paintTotal = () => {};
  function renderMacroEditor() {
    const d = macroDraft;
    const combo = d.kind === 'combo';
    const title = tr(d.id ? (combo ? 'macroEditComboTitle' : 'macroEditTextTitle') : combo ? 'macroNewComboTitle' : 'macroNewTextTitle');
    const rows = [pickHead(title, '', [pickButton(tr('macroCancel'), closeMacro, 'hktPickCancel'), pickButton(tr('macroSave'), saveMacro)])];
    const name = el('input', { type: 'text', class: 'hktMacroName', maxlength: '24', value: d.label, placeholder: tr('macroNameAuto'), 'aria-label': tr('macroName') });
    name.addEventListener('input', () => (d.label = name.value));
    rows.push(el('div', { class: 'hktMacroRow' }, [el('div', { class: 'hktMacroLabel' }, [el('span', { text: tr('macroName') })]), name]));
    if (combo) {
      const list = el('div', { class: 'hktComboSteps', role: 'list' });
      d.steps.forEach((code, i) => {
        const b = el('button', { type: 'button', class: 'hktComboStep', role: 'listitem', 'aria-label': i + 1 + ': ' + keyLabel(code) }, [el('span', { class: 'hktStepNo', text: String(i + 1) }), el('span', { text: keyLabel(code) }), el('span', { class: 'hktStepX', 'aria-hidden': 'true', text: '×' })]);
        b.addEventListener('click', () => {
          d.steps.splice(i, 1);
          renderPicker();
        });
        if (i) list.append(el('span', { class: 'hktStepArrow', 'aria-hidden': 'true', text: '›' }));
        list.append(b);
      });
      if (!d.steps.length) list.append(el('span', { class: 'hktRowSub', text: tr('macroStepsEmpty') }));
      const clear = pickButton(tr('macroClear'), () => {
        d.steps = [];
        renderPicker();
      }, 'hktPickCancel');
      clear.disabled = !d.steps.length;
      rows.push(el('div', { class: 'hktMacroRow' }, [el('div', { class: 'hktMacroLabel hktMacroLabelRow' }, [el('span', { text: tr('macroSteps') + ' (' + d.steps.length + '/' + MAX_MACRO_STEPS + ')' }), clear]), list, d.steps.length ? el('span', { class: 'hktRowSub', text: tr('macroStepsSub') }) : null].filter(Boolean)));
      rows.push(msRow(tr('macroGap'), tr('macroGapSub'), 'gap', MAX_MACRO_GAP, [0, 10, 20, 50, 100]));
      rows.push(msRow(tr('macroHold'), tr('macroHoldSub'), 'hold', MAX_MACRO_HOLD, [30, 60, 100]));
      const total = el('div', { class: 'hktMacroTotal', role: 'status' });
      paintTotal = () => (total.textContent = d.steps.length ? tr('macroTotal') + ' ' + comboDuration(d) + 'ms' : '');
      paintTotal();
      rows.push(total);
      rows.push(el('div', { class: 'hktPickGroup', text: tr('macroAddKey') }));
      for (const [group, codes] of COMBO_KEY_GROUPS) {
        const grid = el('div', { class: 'hktPickGrid' });
        for (const code of codes) {
          const b = el('button', { type: 'button', 'data-code': code, text: keyLabel(code) });
          b.disabled = d.steps.length >= MAX_MACRO_STEPS;
          b.addEventListener('click', () => {
            if (d.steps.length >= MAX_MACRO_STEPS) return;
            d.steps.push(code);
            renderPicker();
          });
          grid.append(b);
        }
        rows.push(el('div', { class: 'hktPickGroup', text: tr(group) }), grid);
      }
    } else {
      const text = el('textarea', { class: 'hktMacroText', rows: '3', maxlength: String(MAX_MACRO_TEXT), placeholder: tr('macroTextPlaceholder'), 'aria-label': tr('macroTextLabel') });
      text.value = d.text;
      text.addEventListener('input', () => (d.text = text.value));
      text.addEventListener('keydown', (e) => e.stopPropagation());
      text.addEventListener('keyup', (e) => e.stopPropagation());
      rows.push(el('div', { class: 'hktMacroRow' }, [el('div', { class: 'hktMacroLabel' }, [el('span', { text: tr('macroTextLabel') })]), text]));
      const choices = MACRO_ENTER.map((v) => {
        const b = el('button', { type: 'button', class: 'hktMsChip', 'data-enter': v, 'aria-pressed': String(d.enter === v), text: tr('macroEnter' + v[0].toUpperCase() + v.slice(1)) });
        b.addEventListener('click', () => {
          d.enter = v;
          for (const c of choices) c.setAttribute('aria-pressed', String(c === b));
        });
        return b;
      });
      rows.push(el('div', { class: 'hktMacroRow' }, [el('div', { class: 'hktMacroLabel' }, [el('span', { text: tr('macroEnter') }), el('span', { class: 'hktRowSub', text: tr('macroEnterSub') })]), el('div', { class: 'hktMsLine' }, choices)]));
    }
    name.addEventListener('keydown', (e) => e.stopPropagation());
    name.addEventListener('keyup', (e) => e.stopPropagation());
    if (d.id) {
      const del = pickButton(tr(sureDelete === d.id ? 'macroDeleteSure' : 'macroDelete'), () => {
        if (sureDelete === d.id) return deleteMacro(d.id);
        sureDelete = d.id;
        renderPicker();
      }, 'hktPickDanger');
      rows.push(el('div', { class: 'hktMacroRow hktMacroFoot' }, [del]));
    }
    picker.replaceChildren(...rows);
  }
  function renderMacroList() {
    const rows = [el('div', { class: 'hktPickGroup', text: tr('macroMine') + ' · ' + tr('macroMineSub') })];
    const list = el('div', { class: 'hktMacroList' });
    for (const [id, m] of Object.entries(game.macros)) {
      const on = game.keys.includes(id);
      const toggle = el('button', { type: 'button', class: 'hktMacroToggle', 'data-code': id, 'aria-pressed': String(on) }, [
        el('span', { class: 'hktMacroKind', text: tr(m.kind === 'combo' ? 'macroCombo' : 'macroText') }),
        el('span', { class: 'hktMacroTitle', text: macroLabel(m) }),
        el('span', { class: 'hktRowSub', text: m.kind === 'combo' ? m.steps.map(keyLabel).join(' › ') + ' · ' + m.gap + 'ms' : m.text }),
      ]);
      toggle.addEventListener('click', () => (on ? removeKey(id) : addKey(id)));
      const edit = el('button', { type: 'button', class: 'hktMacroEdit', 'data-edit': id, text: tr('macroEdit') });
      edit.addEventListener('click', () => openMacro(id));
      list.append(el('div', { class: 'hktMacroItem' }, [toggle, edit]));
    }
    const full = Object.keys(game.macros).length >= MAX_MACROS;
    const newCombo = pickButton(tr('macroNewCombo'), () => openMacro(null, 'combo'), 'hktMacroNew');
    const newText = pickButton(tr('macroNewText'), () => openMacro(null, 'text'), 'hktMacroNew');
    newCombo.dataset.new = 'combo';
    newText.dataset.new = 'text';
    newCombo.disabled = newText.disabled = full;
    rows.push(list, el('div', { class: 'hktMacroNewRow' }, [newCombo, newText]));
    return rows;
  }

  // --- Layout profiles -------------------------------------------------------
  let renaming = null; // profile id whose name is being edited
  let newName = '';
  const profileName = (id) => game.profiles[id]?.name || tr('profileDefault');
  function paintProfile() {
    profilePad.hidden = game.editing;
    const name = profileName(current().profile);
    profilePad.querySelector('.hktProfileName').textContent = name;
    profilePad.setAttribute('aria-label', tr('profile') + ': ' + name);
    scheduleReveal();
  }
  function applyProfiles({ profiles }) {
    game.profiles = profiles;
    if (!profiles[current().profile]) {
      if (current().profile !== 'P0') showToast(tr('profileGone'));
      return switchProfile('P0');
    }
    paintProfile();
    if (sheetMode === 'profiles' && !picker.hidden) renderPicker();
  }
  function switchProfile(id) {
    if (current().profile === id && game.profiles[id]) return;
    update({ profile: id });
    held.releaseAll();
    while (undo.size) undo.pop();
    game.keys = layoutSync.cached();
    game.pos = layoutSync.cachedPos();
    renderActions();
    layoutSync.pull().then((r) => (r.missing ? null : applyLayout(r)));
    layoutSync.pullPos().then((r) => (r.missing ? null : applyPos(r)));
    if (sheetMode === 'profiles' && !picker.hidden) renderPicker();
  }
  async function changeProfiles(change) {
    const next = change(structuredClone(game.profiles));
    game.profiles = normalizeProfiles(next, tr('profileDefault'));
    renderPicker();
    paintProfile();
    applyProfiles(await layoutSync.updateProfiles(change));
  }
  function createProfile(copy) {
    const name = [...newName.trim()].slice(0, 24).join('');
    const id = nextId('P', game.profiles);
    if (!id || Object.keys(game.profiles).length >= MAX_PROFILES) return showToast(tr('profileFull'));
    const entry = { name: name || tr('profile') + ' ' + id.slice(1), keys: copy ? [...game.keys] : [...DEFAULT_GAME_KEYS], pos: copy ? { ...game.pos } : {} };
    newName = '';
    // A new profile is switched to at once, like picking one from the list.
    setPicker(false);
    changeProfiles((list) => ({ ...list, [id]: entry })).then(() => switchProfile(id));
  }
  function renderProfiles() {
    const rows = [pickHead(tr('profileTitle'), tr('profileSub'), [pickButton(tr('close'), () => setPicker(false))])];
    const list = el('div', { class: 'hktProfileList', role: 'radiogroup', 'aria-label': tr('profileTitle') });
    for (const [id, p] of Object.entries(game.profiles)) {
      const on = current().profile === id;
      const count = (id === current().profile ? game.keys : id === 'P0' ? null : p.keys)?.filter((k) => !isMacroId(k) || game.macros[k]).length;
      if (renaming === id) {
        const box = el('input', { type: 'text', class: 'hktMacroName', maxlength: '24', value: p.name, 'aria-label': tr('profileRename') });
        box.addEventListener('keydown', (e) => {
          e.stopPropagation();
          if (e.key === 'Enter' && !e.isComposing) save.click();
        });
        box.addEventListener('keyup', (e) => e.stopPropagation());
        const save = pickButton(tr('macroSave'), () => {
          const name = [...box.value.trim()].slice(0, 24).join('');
          renaming = null;
          if (!name || name === p.name) return renderPicker();
          changeProfiles((list) => ({ ...list, [id]: { ...list[id], name } }));
        });
        list.append(el('div', { class: 'hktProfileItem' }, [box, save]));
        setTimeout(() => box.focus({ preventScroll: true }), 0);
        continue;
      }
      const pick = el('button', { type: 'button', class: 'hktProfilePick', role: 'radio', 'data-profile': id, 'aria-checked': String(on) }, [
        el('span', { class: 'hktProfileCheck', 'aria-hidden': 'true', text: on ? '●' : '○' }),
        el('span', { class: 'hktMacroTitle', text: p.name }),
        el('span', { class: 'hktRowSub', text: on ? tr('profileNow') : count == null ? '' : tr('profileButtons').replace('{n}', String(count)) }),
      ]);
      pick.addEventListener('click', () => {
        switchProfile(id);
        setPicker(false);
      });
      const rename = pickButton(tr('profileRename'), () => {
        renaming = id;
        sureDelete = null;
        renderPicker();
      }, 'hktMacroEdit');
      const parts = [pick, rename];
      if (id !== 'P0') {
        const del = pickButton(tr(sureDelete === id ? 'profileDeleteSure' : 'profileDelete'), () => {
          if (sureDelete !== id) {
            sureDelete = id;
            return renderPicker();
          }
          sureDelete = null;
          if (current().profile === id) switchProfile('P0');
          changeProfiles((list) => {
            delete list[id];
            return list;
          });
        }, 'hktMacroEdit hktPickDanger');
        del.dataset.delete = id;
        parts.push(del);
      }
      list.append(el('div', { class: 'hktProfileItem' }, parts));
    }
    rows.push(list);
    const name = el('input', { type: 'text', class: 'hktMacroName', maxlength: '24', value: newName, placeholder: tr('profileNewName'), 'aria-label': tr('profileNewName') });
    name.addEventListener('input', () => (newName = name.value));
    name.addEventListener('keydown', (e) => e.stopPropagation());
    name.addEventListener('keyup', (e) => e.stopPropagation());
    const empty = pickButton(tr('profileNewEmpty'), () => createProfile(false), 'hktMacroNew');
    const copy = pickButton(tr('profileNewCopy'), () => createProfile(true), 'hktMacroNew');
    empty.dataset.new = 'empty';
    copy.dataset.new = 'copy';
    empty.disabled = copy.disabled = Object.keys(game.profiles).length >= MAX_PROFILES;
    rows.push(el('div', { class: 'hktProfileNew' }, [name, el('div', { class: 'hktMacroNewRow' }, [empty, copy])]));
    picker.replaceChildren(...rows);
  }
  profilePad.addEventListener('click', () => {
    if (!picker.hidden && sheetMode === 'profiles') return setPicker(false);
    sheetMode = 'profiles';
    renaming = null;
    sureDelete = null;
    setPicker(true);
    layoutSync.pullProfiles().then(applyProfiles);
  });

  function renderPicker() {
    picker.classList.toggle('hktMacroSheet', !pickFor && sheetMode !== 'keys');
    if (pickFor) return renderJoyPicker();
    if (sheetMode === 'macro' && macroDraft) return renderMacroEditor();
    if (sheetMode === 'profiles') return renderProfiles();
    const rows = [pickHead(tr('gamePickTitle'), tr('gamePickSub'), [pickButton(tr('gameDone'), () => setPicker(false))]), ...renderMacroList()];
    for (const [group, codes] of GAME_KEY_GROUPS) {
      const grid = el('div', { class: 'hktPickGrid' });
      for (const code of codes) {
        const on = game.keys.includes(code);
        const b = el('button', { type: 'button', 'data-code': code, 'aria-pressed': String(on), text: keyLabel(code) });
        b.addEventListener('click', () => (on ? removeKey(code) : addKey(code)));
        grid.append(b);
      }
      rows.push(el('div', { class: 'hktPickGroup', text: tr(group) }), grid);
    }
    picker.replaceChildren(...rows);
  }
  function setPicker(open) {
    picker.hidden = !open;
    if (!open) {
      pickFor = null;
      sheetMode = 'keys';
      macroDraft = null;
      renaming = null;
      sureDelete = null;
    }
    picker.classList.toggle('hktJoyPick', Boolean(open && pickFor));
    picker.classList.toggle('hktMacroSheet', Boolean(open && sheetMode !== 'keys'));
    picker.setAttribute('aria-label', pickFor ? tr('joyTitle') : sheetMode === 'profiles' ? tr('profileTitle') : tr('gamePickTitle'));
    if (open) renderPicker();
  }
  function setEditing(on) {
    game.editing = on;
    editPad.textContent = tr(on ? 'gameDone' : 'gameEdit');
    editPad.setAttribute('aria-pressed', String(on));
    pad.classList.toggle('editing', on);
    if (!on) setPicker(false);
    renderActions();
  }
  editPad.addEventListener('click', () => {
    setEditing(!game.editing);
    if (game.editing) {
      layoutSync.pull().then(applyLayout);
      layoutSync.pullPos().then(applyPos);
      layoutSync.pullMacros().then(applyMacros);
    }
  });
  renderActions();
  for (const node of [picker]) node.addEventListener('pointerdown', (e) => e.stopPropagation());

  // --- Joystick: buttons and sticks -> keyboard keys ------------------------
  const joy = { pad: layoutSync.cachedPad(), shared: null, name: '', standard: true, raf: 0 };
  const joySheet = el('div', { id: 'hktJoySheet', role: 'dialog', 'aria-label': tr('joyTitle') });
  joySheet.hidden = true;
  viewer.append(joySheet);
  const toast = el('div', { id: 'hktToast', role: 'status' });
  toast.hidden = true;
  viewer.append(toast);
  let toastTimer = null;
  function showToast(text) {
    toast.textContent = text;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (toast.hidden = true), 3500);
  }
  function joyStatusText() {
    if (!joy.name) return tr('joyNone');
    return tr('joyConnected') + ': ' + joy.name.replace(/\s*\(.*\)\s*$/, '');
  }
  function paintJoyStatus() {
    for (const n of document.querySelectorAll('[data-joy-status]')) n.textContent = joyStatusText();
  }
  function noteGamepad(gp) {
    const name = String(gp?.id || '');
    const standard = gp?.mapping === 'standard';
    if (name === joy.name && standard === joy.standard) return;
    joy.name = name;
    joy.standard = standard;
    paintJoyStatus();
  }
  const padKeyLabel = (code) => {
    if (code in PAD_MOUSE) return tr(code === 'MouseLeft' ? 'mouseLeft' : code === 'MouseRight' ? 'mouseRight' : 'mouseMiddle');
    if (PAD_ARROWS.includes(code)) return ARROWS.find(([c]) => c === code)?.[1] || code;
    return keyLabel(code);
  };
  const mouseOwners = new Map();
  // Full stick tilt crosses the visible screen width in about 1.2 s; the
  // pointer-speed setting applies on top (movePointerBy).
  const STICK_SCREENS_PER_SEC = 0.8;
  // Full right-stick tilt scrolls about 1600 px (Windows: ~13 notches) a second.
  const wheel = createWheelPacer({ send: (dx, dy) => input.wheelBy?.(dx, dy) });
  const driver = createPadDriver({
    getMap: () => joy.pad,
    press: (owner, code) => {
      if (code in PAD_MOUSE) {
        if (input.pointerButton?.('down', PAD_MOUSE[code])) mouseOwners.set(owner, PAD_MOUSE[code]);
      } else held.press(owner, code);
    },
    release: (owner) => {
      if (mouseOwners.has(owner)) {
        const button = mouseOwners.get(owner);
        mouseOwners.delete(owner);
        input.pointerButton?.('up', button);
      } else held.release(owner);
    },
    move: (x, y, dt) => {
      const width = zoom?.viewport?.width || window.innerWidth;
      const step = (STICK_SCREENS_PER_SEC * width * dt) / 1000;
      input.movePointerBy?.(x * step, y * step);
    },
    scroll: (x, y, dt) => {
      if (!x && !y) wheel.reset();
      else {
        const { scrollSpeed = 1, scrollInvert = false } = current();
        const k = scrollSpeed * (scrollInvert ? -1 : 1);
        wheel.add(x * k, y * k, dt, performance.now());
      }
    },
    isBlocked: () => current().viewOnly || !joySheet.hidden || Boolean(pickFor),
    onInput: (id, gp) => {
      noteGamepad(gp);
      if (!joySheet.hidden) flashJoyRow(id);
    },
    onLearn: (id, gp) => {
      noteGamepad(gp);
      renderJoySheet();
      openJoyPicker(id);
    },
  });
  function flashJoyRow(id) {
    const row = joySheet.querySelector('[data-pad="' + id + '"]');
    if (!row) return;
    row.classList.add('hit');
    setTimeout(() => row.classList.remove('hit'), 260);
  }
  function applyPad({ pad, shared }) {
    joy.pad = pad;
    joy.shared = shared;
    if (!joySheet.hidden) renderJoySheet();
    if (pickFor && !picker.hidden) renderPicker();
  }
  // Every joystick map change can be undone, one step at a time, from the
  // sheet header (history kept for this page only).
  const padUndo = createUndoStack();
  function changePad(change) {
    padUndo.push(joy.pad);
    joy.pad = change({ ...joy.pad });
    renderJoySheet();
    layoutSync.updatePad(change).then(applyPad);
  }
  function setPadKey(id, code) {
    changePad((map) => {
      if (code) map[id] = code;
      else delete map[id];
      return map;
    });
  }
  function undoPadMap() {
    const prev = padUndo.pop(joy.pad);
    if (!prev) return renderJoySheet();
    joy.pad = { ...prev };
    renderJoySheet();
    layoutSync.updatePad(() => ({ ...prev })).then(applyPad);
  }
  function openJoyPicker(id) {
    pickFor = id;
    setPicker(true);
  }
  function renderJoyPicker() {
    const id = pickFor;
    const mapped = joy.pad[id];
    const buttons = [];
    if (mapped) {
      const unmap = el('button', { type: 'button', class: 'hktPickUnmap', text: tr('joyUnmap') });
      unmap.addEventListener('click', () => {
        setPadKey(id, null);
        setPicker(false);
      });
      buttons.push(unmap);
    }
    const cancel = el('button', { type: 'button', class: 'hktPickDone', text: tr(mapped ? 'gameDone' : 'joyCancel') });
    cancel.addEventListener('click', () => setPicker(false));
    buttons.push(cancel);
    const rows = [
      el('div', { class: 'hktPickHead' }, [
        el('span', { class: 'hktRowText' }, [
          el('span', { class: 'hktRowTitle', text: tr('joyPickTitle').replace('{pad}', padInputLabel(id, joy.standard)) }),
          el('span', { class: 'hktRowSub', text: tr('joyPickSub') }),
        ]),
        el('span', { class: 'hktPickButtons' }, buttons),
      ]),
    ];
    for (const [group, codes] of PAD_KEY_GROUPS) {
      const grid = el('div', { class: 'hktPickGrid' });
      for (const code of codes) {
        const b = el('button', { type: 'button', 'data-code': code, 'aria-pressed': String(mapped === code), text: padKeyLabel(code) });
        b.addEventListener('click', () => {
          setPadKey(id, code);
          setPicker(false);
        });
        grid.append(b);
      }
      rows.push(el('div', { class: 'hktPickGroup', text: tr(group) }), grid);
    }
    picker.replaceChildren(...rows);
  }
  function renderJoySheet() {
    const done = el('button', { type: 'button', class: 'hktJoyDone', text: tr('gameDone') });
    done.addEventListener('click', () => setJoySheet(false));
    const undoBtn = el('button', { type: 'button', class: 'hktJoyUndo', 'aria-label': tr('gameUndo') }, [el('span', { 'aria-hidden': 'true', text: '↶' }), el('span', { text: tr('gameUndo') })]);
    undoBtn.disabled = padUndo.size === 0;
    undoBtn.addEventListener('click', undoPadMap);
    const nodes = [
      el('div', { class: 'hktJoyHead' }, [el('span', { class: 'hktSheetTitle', text: tr('joyTitle') }), el('span', { class: 'hktJoyHeadTools' }, [undoBtn, done])]),
      el('div', { class: 'hktRowSub hktJoyStatus', 'data-joy-status': '', text: joyStatusText() }),
    ];
    if (driver.learning) {
      const cancel = el('button', { type: 'button', class: 'hktJoyCancel', text: tr('joyCancel') });
      cancel.addEventListener('click', () => {
        driver.learn(false);
        renderJoySheet();
      });
      nodes.push(el('div', { class: 'hktJoyLearn waiting', role: 'status' }, [el('span', { class: 'hktJoyPulse', 'aria-hidden': 'true' }), el('span', { text: tr('joyLearnWait') }), cancel]));
    } else {
      const learn = el('button', { type: 'button', class: 'hktJoyLearnBtn', text: '+ ' + tr('joyLearn') });
      learn.addEventListener('click', () => {
        driver.learn(true);
        renderJoySheet();
      });
      nodes.push(learn);
    }
    const ids = Object.keys(joy.pad).sort((a, b) => padInputOrder(a) - padInputOrder(b));
    const list = el('div', { class: 'hktJoyList' });
    const s = current();
    for (const [pad, label, what] of [['stick-l', 'joyStickL', 'joyStickMouse'], ['stick-r', 'joyStickR', s.scrollInvert ? 'joyStickScrollInv' : 'joyStickScroll']]) {
      list.append(el('div', { class: 'hktJoyRow hktJoyFixed', 'data-pad': pad }, [
        el('span', { class: 'hktJoyMap' }, [
          el('span', { class: 'hktJoyPad', text: tr(label) }),
          el('span', { class: 'hktJoyArrow', 'aria-hidden': 'true', text: '→' }),
          el('span', { class: 'hktJoyKey', text: tr(what) }),
        ]),
      ]));
    }
    list.append(renderScrollSettings());
    for (const id of ids) {
      const code = joy.pad[id];
      const map = el('button', { type: 'button', class: 'hktJoyMap' }, [
        el('span', { class: 'hktJoyPad', text: padInputLabel(id, joy.standard) }),
        el('span', { class: 'hktJoyArrow', 'aria-hidden': 'true', text: '→' }),
        el('span', { class: 'hktJoyKey', text: padKeyLabel(code) }),
      ]);
      map.addEventListener('click', () => openJoyPicker(id));
      const remove = el('button', { type: 'button', class: 'hktJoyRemove', 'aria-label': padInputLabel(id, joy.standard) + ' ' + tr('gameRemove'), text: '×' });
      remove.addEventListener('click', () => setPadKey(id, null));
      list.append(el('div', { class: 'hktJoyRow', 'data-pad': id }, [map, remove]));
    }
    if (!ids.length) list.append(el('div', { class: 'hktRowSub', text: tr('joyEmpty') }));
    nodes.push(list);
    const reset = el('button', { type: 'button', class: 'hktJoyReset', text: tr('joyReset') });
    reset.addEventListener('click', () => changePad(() => ({ ...DEFAULT_PAD_MAP })));
    const note = el('div', { class: 'hktRowSub hktJoyNote' + (joy.shared === false ? ' warn' : ''), text: tr(joy.shared === false ? 'gameLocal' : 'gameShared') });
    nodes.push(el('div', { class: 'hktJoyFoot' }, [note, reset]));
    joySheet.replaceChildren(...nodes);
  }
  // Right-stick scroll speed and direction, per host in this browser like the
  // pointer speed.
  function renderScrollSettings() {
    const s = current();
    const value = el('span', { class: 'hktSpeedValue', text: '×' + s.scrollSpeed.toFixed(2).replace(/0$/, '') });
    const range = el('input', { type: 'range', min: String(SCROLL_SPEED_MIN), max: String(SCROLL_SPEED_MAX), step: '0.25', 'aria-label': tr('joyScrollSpeed'), 'data-scroll-speed': '' });
    range.value = String(s.scrollSpeed);
    range.addEventListener('input', () => {
      const scrollSpeed = Number(range.value);
      value.textContent = '×' + scrollSpeed.toFixed(2).replace(/0$/, '');
      update({ scrollSpeed });
    });
    const invert = el('input', { type: 'checkbox', role: 'switch', 'data-scroll-invert': '' });
    invert.checked = s.scrollInvert;
    invert.addEventListener('change', () => {
      update({ scrollInvert: invert.checked });
      const key = joySheet.querySelector('.hktJoyFixed[data-pad="stick-r"] .hktJoyKey');
      if (key) key.textContent = tr(invert.checked ? 'joyStickScrollInv' : 'joyStickScroll');
    });
    return el('div', { class: 'hktJoyScroll' }, [
      el('div', { class: 'hktJoyScrollSpeed' }, [el('span', { class: 'hktRowTitle', text: tr('joyScrollSpeed') }), value, range]),
      el('label', { class: 'hktJoyScrollInvert' }, [
        el('span', { class: 'hktRowText' }, [el('span', { class: 'hktRowTitle', text: tr('joyScrollInvert') }), el('span', { class: 'hktRowSub', text: tr('joyScrollInvertSub') })]),
        invert,
      ]),
    ]);
  }
  function setJoySheet(open) {
    joySheet.hidden = !open;
    if (open) {
      setSheet(false);
      toast.hidden = true;
      driver.releaseAll();
      renderJoySheet();
      layoutSync.pullPad().then(applyPad);
      startPads();
    } else {
      driver.learn(false);
      if (pickFor) setPicker(false);
      restoreStageFocus?.();
    }
  }
  document.addEventListener('pointerdown', (e) => {
    if (joySheet.hidden || joySheet.contains(e.target) || picker.contains(e.target)) return;
    setJoySheet(false);
  });
  function padList() {
    try {
      return [...(navigator.getGamepads?.() || [])];
    } catch {
      return [];
    }
  }
  function pollPads(ts) {
    joy.raf = 0;
    const pads = padList();
    const dt = joy.last ? ts - joy.last : 16;
    joy.last = ts;
    driver.poll(pads, dt);
    if (pads.some((p) => p && p.connected !== false)) joy.raf = requestAnimationFrame(pollPads);
    else if (joy.name) {
      joy.name = '';
      paintJoyStatus();
    }
  }
  function startPads() {
    if (joy.raf) return;
    joy.last = 0;
    joy.raf = requestAnimationFrame(pollPads);
  }
  window.addEventListener('gamepadconnected', (e) => {
    noteGamepad(e.gamepad);
    showToast(tr('joyToast'));
    layoutSync.pullPad().then(applyPad);
    startPads();
  });
  window.addEventListener('gamepaddisconnected', () => startPads());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) driver.releaseAll();
    else startPads();
  });
  startPads();
  layoutSync.pullPad().then(applyPad);

  const moveButton = el('button', { id: 'hktMoveButton', type: 'button', class: 'touch-only', 'aria-label': tr('move'), 'aria-pressed': 'false' });
  moveButton.innerHTML =
    '<svg class="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.6 4.25h6.8a3.1 3.1 0 0 1 3.03 2.45l.8 3.75a1.9 1.9 0 0 1-3.3 1.65L10.6 10.6H5.4l-1.33 1.5a1.9 1.9 0 0 1-3.3-1.65l.8-3.75A3.1 3.1 0 0 1 4.6 4.25Z"/><path d="M4.75 6.5v2M3.75 7.5h2"/><circle cx="10.75" cy="6.9" r=".45" fill="currentColor"/><circle cx="11.9" cy="8.1" r=".45" fill="currentColor"/></svg>';
  moveButton.hidden = !touchViewer;
  viewer.append(moveButton);

  function setPad(open) {
    if (!open) {
      held.releaseAll();
      if (game.editing) setEditing(false);
    } else {
      layoutSync.pullProfiles().then((r) => {
        applyProfiles(r);
        layoutSync.pull().then((x) => (x.missing ? null : applyLayout(x)));
        layoutSync.pullPos().then((x) => (x.missing ? null : applyPos(x)));
      });
      layoutSync.pullMacros().then(applyMacros);
    }
    pad.hidden = !open;
    document.body.classList.toggle('hkt-move-open', open);
    scheduleReveal();
    moveButton.setAttribute('aria-pressed', String(open));
    if (open) {
      showFirstButtons();
      settlePlaced();
    }
  }
  moveButton.addEventListener('click', (e) => {
    e.stopPropagation();
    input.closeSoftKeyboard?.();
    setPad(pad.hidden);
  });
  closePad.addEventListener('click', () => setPad(false));
  for (const node of [pad, moveButton]) {
    node.addEventListener('pointerdown', (e) => e.preventDefault());
  }

  const keyBar = document.getElementById('keyBar');
  if (keyBar && touchViewer) {
    const sync = () => moveButton.classList.toggle('dock-hidden', !keyBar.hidden);
    new MutationObserver(sync).observe(keyBar, { attributes: true, attributeFilter: ['hidden'] });
    sync();
  }

  // --- Text box: live (한 글자씩) or sentence (문장) -----------------------
  // Live mode keeps a zero-width guard character so Backspace on an empty
  // box still produces an input event that can be forwarded.
  const GUARD = '\u200b';
  const field = el('textarea', { rows: '1', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': tr('textBox') });
  const liveBtn = el('button', { type: 'button', class: 'hktModeBtn', 'data-mode': 'live', text: tr('live') });
  const sentenceBtn = el('button', { type: 'button', class: 'hktModeBtn', 'data-mode': 'sentence', text: tr('sentence') });
  const modes = el('div', { class: 'hktModes', role: 'group' }, [liveBtn, sentenceBtn]);
  const sendBtn = el('button', { type: 'button', class: 'hktComposerSend', text: tr('send') });
  const closeBtn = el('button', { type: 'button', class: 'hktComposerClose', 'aria-label': tr('close'), text: '×' });
  const composer = el('div', { id: 'hktComposer', role: 'group', 'aria-label': tr('textBox') }, [modes, field, sendBtn, closeBtn]);
  composer.hidden = true;
  viewer.append(composer);

  const isLive = () => current().typing === 'live';
  const fieldText = () => (field.value.startsWith(GUARD) ? field.value.slice(1) : field.value);
  const live = new LiveTyper({
    getValue: fieldText,
    setValue: (text) => {
      field.value = isLive() ? GUARD + text : text;
      try { field.setSelectionRange(field.value.length, field.value.length); } catch {}
    },
    sendText: (text) => input.sendText(text),
    keyTap: (code) => input.keyTap(code),
  });
  let draft = '';

  function paintMode() {
    const liveMode = isLive();
    liveBtn.setAttribute('aria-pressed', String(liveMode));
    sentenceBtn.setAttribute('aria-pressed', String(!liveMode));
    sendBtn.hidden = liveMode;
    field.placeholder = liveMode ? tr('livePlaceholder') : tr('sentencePlaceholder');
    field.maxLength = liveMode ? MAX_SENTENCE + 1 : MAX_SENTENCE;
  }
  function setMode(mode) {
    if (current().typing === mode) return;
    if (isLive()) {
      live.flush();
      update({ typing: mode });
      field.value = draft;
      draft = '';
    } else {
      draft = field.value;
      update({ typing: mode });
      live.clear();
    }
    paintMode();
    field.focus({ preventScroll: true });
  }

  const placeComposer = () => {
    const vv = window.visualViewport;
    const offset = vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
    composer.style.bottom = offset + 'px';
  };
  window.visualViewport?.addEventListener('resize', placeComposer);
  window.visualViewport?.addEventListener('scroll', placeComposer);

  function openComposer() {
    if (current().viewOnly) return;
    composer.hidden = false;
    paintMode();
    if (isLive()) live.clear();
    placeComposer();
    field.focus({ preventScroll: true });
    setTimeout(placeComposer, 120);
  }
  function closeComposer() {
    if (isLive()) live.flush();
    field.value = '';
    draft = '';
    composer.hidden = true;
    field.blur();
    restoreStageFocus?.(closeBtn);
  }
  function submit() {
    const text = joinJamo(field.value);
    if (!text) return;
    if ([...text].length > MAX_SENTENCE) {
      field.setCustomValidity?.(tr('tooLong'));
      field.reportValidity?.();
      return;
    }
    field.value = '';
    input.sendText(text);
    field.focus({ preventScroll: true });
  }
  for (const b of [sendBtn, closeBtn, liveBtn, sentenceBtn]) b.addEventListener('pointerdown', (e) => e.preventDefault());
  sendBtn.addEventListener('click', submit);
  closeBtn.addEventListener('click', closeComposer);
  liveBtn.addEventListener('click', () => setMode('live'));
  sentenceBtn.addEventListener('click', () => setMode('sentence'));

  field.addEventListener('compositionstart', () => {
    live.composing = true;
  });
  field.addEventListener('compositionend', () => {
    live.composing = false;
    // Browsers disagree on whether the last input precedes compositionend.
    if (isLive()) setTimeout(() => { if (!live.composing) live.sync(); }, 0);
  });
  field.addEventListener('beforeinput', (e) => {
    if (!isLive() || e.isComposing || live.composing) return;
    if ((e.inputType === 'insertLineBreak' || e.inputType === 'insertParagraph') && e.cancelable) {
      e.preventDefault();
      live.flush();
      pressKey('Enter');
    }
  });
  field.addEventListener('input', (e) => {
    if (!isLive() || e.isComposing || live.composing) return;
    const text = fieldText();
    if (e.inputType?.startsWith('delete') && !text && !live.committed && field.value !== GUARD) {
      // Backspace on an empty box deletes on the remote side.
      input.keyTap(e.inputType.endsWith('Forward') ? 'Delete' : 'Backspace');
      live.clear();
      return;
    }
    live.sync(e.inputType === 'insertText' || e.inputType === 'deleteContentBackward');
  });
  field.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing || e.keyCode === 229) return;
    e.preventDefault();
    if (isLive()) {
      live.flush();
      pressKey('Enter');
    } else {
      submit();
    }
  });
  field.addEventListener('keyup', (e) => e.stopPropagation());
  field.addEventListener('focus', () => watchFront(true));
  field.addEventListener('blur', () => {
    if (document.activeElement !== softKeyboard) watchFront(false);
  });

  // --- Soft-keyboard bar: hold arrows/Alt, add navigation keys -------------
  function decorateKeyBar(bar) {
    for (const btn of bar.querySelectorAll('button[data-code]')) {
      const code = btn.getAttribute('data-code');
      if (HOLD_CODES.has(code)) bindHold(btn, code);
    }
    const row = el('div', { class: 'keyBarRow hktNavRow' });
    const sentence = el('button', { type: 'button', class: 'hktSentenceKey', text: tr('textBox') });
    sentence.addEventListener('pointerdown', (e) => e.preventDefault());
    sentence.addEventListener('click', openComposer);
    row.append(sentence);
    for (const [code, label] of [['Home', 'Home'], ['End', 'End'], ['PageUp', 'PgUp'], ['PageDown', 'PgDn'], ['Backspace', '⌫'], ['Enter', '⏎']]) {
      const b = el('button', { type: 'button', 'data-code': code, text: label });
      b.addEventListener('pointerdown', (e) => e.preventDefault());
      b.addEventListener('click', () => pressKey(code));
      row.append(b);
    }
    bar.prepend(row);
  }

  return {
    decorateKeyBar,
    alignTop: () => current().alignTop,
    isViewOnly: () => current().viewOnly,
    pointerSpeed: () => current().speed,
  };
}
