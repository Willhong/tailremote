# HKT fork

This fork of [LewisOrton/tailremote](https://github.com/LewisOrton/tailremote) adds controls from the former LAN Viewer to the TailRemote web viewer. https://vnc.hktlabs.com (LAN Viewer until 2026-12-23) is now a page that links to each host on `:7443`; its source is `deploy/vnc-hub` in the fleet repository. The web viewer changes; the hosts (macOS, Windows, Linux) are the upstream ones, except that the Windows host can be built from the fork with its own update manifest (below).

## What the fork adds

| Feature | Where | Behavior |
|---|---|---|
| Game mode (게임 모드) | Dock button left of the mouse dock (touch) | Shows the arrow keys plus a set of hold buttons without the soft keyboard (default: Alt). A key stays down while a finger holds it; two fingers can chord, for example an arrow plus Alt. **편집** shows − on each button (tap the − to remove), lets you drag any button, or the arrow cross as one piece, anywhere on the screen. It sticks to a neighbor within 16 px (touching with an 8 px gap, or lined up with its edge or center) and never overlaps another control, the tools or the window-view badge: dropped on something, it moves to the nearest free spot. It stays fully on screen; the spot is saved on release as a fraction of the screen, so phones and PCs show it in the same relative place; buttons never moved stay in the bottom-left group, and removing a button forgets its spot; saved spots are shown as placed, even when buttons sit close on a smaller screen, and only a spot that would cover the tools, the badge or the group is moved for display), shows **자리 초기화** (every button back to the group, the cross back to its corner, for every device) and **되돌리기** (undo the last add, remove, move or reset; up to 50 steps in this page). and **+** in the same tool row, which opens a key picker (modifiers, common keys, letters, digits, F1–F12, symbols; every key may be added once, 74 in all; made buttons are listed above the keys), so the bottom-left corner is free once every button is dragged out. While the window-view badge shows, the tools sit below it. The set is the same on every viewer device and host: each link's `/hkt-config.json` names one shared store (`GET/PUT /hkt/game-layout` on the macOS fork app or side door). Each edit is applied to the latest stored set, so an edit on another device in the meantime is kept. Without the store the set is kept in this browser and the edit screen says so. |
| Window view (창 보기) | Toolbar → 창 보기 (touch viewer, macOS fork app or side door) | Lists the open windows on the streamed display (`GET /hkt/windows`: app, title, bounds in points, plus display bounds keyed by the same display UUID the viewer uses). Picking one brings it to the front (`POST /hkt/windows/focus`, own origin only: activates the app and raises the window when the helper may use Accessibility) then crops the stream to that window (CSS `clip-path` on the video; everything outside it is black) and scales it to fill the screen. A pinch or pan still works inside the crop. The view follows the window every second while it moves or resizes; if it closes, the view returns to the whole screen. The × on the top badge or 전체 화면 보기 ends it. The crop is local; the host still streams the whole display, and the remote pointer can still move outside the window. Hidden on links without `/hkt/windows` (Windows host, official app). |
| Joystick (조이스틱) | Any viewer; 조작 → 조이스틱 → 키 설정 | A gamepad connected to the viewer device (Gamepad API; the browser exposes it after its first button press). The left stick (axes 0–1) moves the remote mouse: 15% dead zone, squared response, full tilt crosses the visible screen in about 1.2 s, scaled by the pointer-speed setting; the touch viewer pans a zoomed view like a trackpad drag. The right stick (axes 2–3) scrolls at the pointer: 20% dead zone, squared response, full tilt about 1600 px/s (about 13 notches/s on Windows), snapped to vertical or horizontal unless pushed diagonally, sent as whole-pixel wheel deltas at most every 40 ms. The joystick sheet has a scroll speed slider (×0.25–×3) and a reverse-scroll switch under the right-stick row; both are kept per host in this browser like the pointer speed. Buttons (`b<n>`) and any higher axes (`a<n>+`/`a<n>-`, on past 0.5, off under 0.35; hat values outside ±1 ignored) hold their mapped key or mouse button (left/right/middle click) while pressed, through the same held-key logic as game mode. Default: D-pad → arrows, A → Alt. **버튼 인식** waits for the next new button and opens the game-mode key picker (arrows and mouse clicks added) for it; picking a key maps it at once. Rows list the mappings (tap to change, × to remove, 기본값으로 resets); **되돌리기** in the sheet header undoes the last map change (detect, change, remove or reset) one step at a time, up to 50 steps in this page. Nothing is sent while the sheet or picker is open, in view-only mode, or after the page is hidden. The map is stored next to the game-mode buttons (`pad` in the same shared store), so every device and host uses the same mapping. |
| Held keys in the key bar | Soft-keyboard bar | The arrows and Alt are held while touched instead of being one-shot taps or sticky. Ctrl, Shift and ⌘ stay sticky for the next key. |
| Made buttons (조합키·문장) | Game mode → 편집 → + → **+ 조합키 만들기** / **+ 문장 만들기** | A **key combo** presses up to 16 keys one after another (arrows, modifiers, letters, digits, F-keys, symbols): each key is held for **키를 누르고 있는 시간** (0–2000 ms, default 60, so a game polling once per frame sees it), then released, then **키 사이 간격** (0–5000 ms, default 20; presets 0/10/20/50/100) passes before the next key. The editor shows the total time. Times are milliseconds: the browser timer and the network decide the real spacing, so a few ms of jitter is normal. A **sentence** (up to 500 characters) is typed the same way as the text box, so game Hangul input applies; it can press Enter after it, or before and after (for games that open chat with Enter). Made buttons sit in the key list as `M1`, `M2`, … (up to 60), can be placed and removed like keys, and are shared by every profile and device. The picker lists them first, with **수정** to edit or delete (delete takes a second tap). A button is ignored while its own combo is still running. |
| Layout profiles (프로필) | Game mode tool row → profile chip (hidden while editing) | Several button layouts (up to 20), each with its own buttons and spots. The sheet switches profiles, renames them, deletes them (second tap; the first profile cannot be deleted) and makes a new one empty (Alt only) or as a copy of the current layout. Which profile is in use is remembered per viewer device and host (`localStorage`), so a phone can show one layout for the Mac and another for the PC. The first profile (`P0`) is the top-level `keys`/`pos` of the store, so older viewers keep seeing it. Undo history is cleared on a switch. If the profile in use is deleted on another device, the viewer goes back to the first profile and says so. |
| Minimum tap | Game mode and key bar | Every held key stays down at least 60 ms, so games that poll once per frame do not miss a quick tap. |
| Navigation row | Soft-keyboard bar | Adds Home, End, PgUp, PgDn, Backspace, Enter and an 입력 (Type) button that opens the text box. |
| Text box: 한 글자씩 (Live), default | Key bar → 입력 | Each character is sent as soon as the keyboard finishes it. A syllable that is still being composed stays local. A trailing loose jamo waits 450 ms because it may still move to the next syllable. Edits in the box become Backspaces plus the new text on the remote side. Backspace on an empty box and Enter go straight to the remote. The box clears itself after 3.5 s idle. |
| Text box: 문장 (Sentence) | Text box → 문장 | Type and edit a whole sentence, then press Send to send it once. Loose Hangul jamo (ㅎㅏㄴ) from some Android keyboards are joined into syllables. Up to 2,048 characters. The chosen mode is remembered per host. |
| View only | Toolbar → Controls | Drops all mouse, keyboard, wheel and text input from this viewer. A red badge shows while it is on. |
| Pointer speed | Toolbar → Controls (touch) | Multiplies trackpad cursor speed from ×0.4 to ×3. |
| Align screen to top (화면 맨 위로 정렬) | Toolbar → Controls | Leaves spare vertical space below the remote screen or selected window. Off by default (centered). Changes take effect immediately and keep the same scale and horizontal position. |
| Game Hangul input | Toolbar → Controls: Auto (default), 키 입력 (Keys), 붙여넣기 (Paste), 끄기 (Off) | **Keys** switches the Mac to its Korean 2-set input source and presses Hangul as the keys a person would press (한 → G·K·S), so the Mac IME composes the syllables. This works in fields that refuse paste, such as the MapleStory security captcha. The Korean source stays on while typing continues. The source the Mac had before comes back after 2 s idle, or before ⌫/Delete, so the composition is committed and ⌫ erases whole syllables. Latin letters are pressed as keys under the previous source. **Paste** puts Hangul on the remote clipboard and presses ⌘V/Ctrl+V; back-to-back pastes wait about 2.4 s. **Auto** uses Keys (or Paste where the link cannot switch input sources) only while MapleStory is the frontmost app; the macOS fork app (or side door) answers `GET /hkt/front`, polled every second while a keyboard or the text box is open. The Windows fork host answers the same two routes itself (`windows/host/HKTRoutes.cpp`): `GET /hkt/front` gives the foreground process name (`MapleStory`) and window title, and `/hkt/input-source` reads and sets the Korean IME 한/영 mode of the focused window (read with `WM_IME_CONTROL`; Hangul is turned on with the 한/영 key, because setting the mode by message only changes the reported value on Windows 11, and turned off by message, which also commits the syllable being composed), so Keys and Auto work there too and the Windows IME composes the 2-set keys. On official hosts without the side door, Auto acts as Off. |

The settings are stored per host in the browser's localStorage under `tailremote.hkt.<host name>`.

Why game Hangul input exists: the macOS host types text as key code 0 with a Unicode string (`PlatformInput.swift`, `case "text"`). Standard text fields show the Hangul, but MapleStory reads key code 0 as "a".

## Code

- `web/hkt-extras.js`: all fork UI and logic (held keys, game mode and its shared layout, window view, text box, settings, Hangul routing, jamo assembly).
- `web/input.js`, `web/input-touch.js`, `web/mobile-ui.js`, `web/app.js`: small hooks marked `HKT fork`.
- `web/style.css`: one appended `HKT fork` section.
- `tests/hkt-extras.test.mjs`: unit tests. `scripts/hkt/e2e-live.mjs`: a live check against a running host. It runs as a phone-sized Chrome, captures input frames and clipboard writes, and does not forward them.

## Build and deploy

```sh
ESBUILD_PATH=/path/to/esbuild-0.28.2 scripts/hkt/build-web.sh /tmp/trweb
```

**Windows host:** either copy `/tmp/trweb/Web/*` (including `hkt-build.json`, which monitoring can fetch to see that the fork is still there) over `C:\Program Files\TailRemote\Web\` of the official host (no restart needed; a host update reinstalls the official `Web`), or build the host itself from this fork so the update button cannot bring the official viewer back:

```powershell
powershell -File scripts\hkt\build-windows.ps1 -Version 2.2.0 -WebDir <build-web.sh output>\Web `
  -UpdateManifestUrl https://<store-mac>:7443/hkt/updates/latest.json
```

It loads Visual Studio 2022 C++ tools, runs `windows/build.ps1` with `TAILREMOTE_UPDATE_MANIFEST_URL` (the update check, panel and web, reads that manifest instead of `updates.tailremote.com`; the official one is still used for driver mirror info), puts the fork web files into the build and packages `TailRemote-<v>-windows-x64.zip` and `-setup.exe` with PowerShell 7 (`release.ps1` does not run under Windows PowerShell 5.1). The build is unsigned; an unsigned host does not require signed updates, only the SHA-256 in the manifest. Publish the manifest (same format as `scripts/generate-latest-json.mjs`, keys `windows-x64-setup` and `windows-x64`) and the packages in the side door's `updates/` folder; they are served read-only at `/hkt/updates/<name>`. The manifest's version decides whether the button offers anything: list the installed version and nothing is offered.

**macOS host (fork app, preferred):** build `TailRemote.app` from this fork. It carries the fork web viewer and serves the `/hkt/*` routes itself (`macos/Sources/TailRemote/HKTRoutes.swift`) on the normal `https://<mac>:7443` link, so no side door is needed:

```sh
SIGN_IDENTITY="Apple Development: …" \
HKT_UPDATE_MANIFEST_URL=https://<store-mac>:7443/hkt/updates/latest-macos.json \
HKT_LAYOUT_STORE=https://<store-mac>:7443/hkt/game-layout \
  scripts/hkt/build-macos.sh --version 2.2.0
```

- Sign with the same certificate every time. The designated requirement then stays the same, so Screen Recording and Accessibility survive rebuilds. The first switch from the official app (another team) needs both permissions granted again; if System Settings still lists TailRemote but the app reports them off, `tccutil reset ScreenCapture com.reddawn.tailremote` (and `Accessibility`) and grant again.
- Same bundle id and path as the official app, so the login item keeps working. Data (`game-layout.json`, `backups/`, `updates/`) stays in `~/Library/Application Support/TailRemoteHKT/`, the folder the side door used.
- Publish the zip and the build's `latest.json` as `latest-macos.json` in `updates/` (the Windows host uses `latest.json` there).
- `GET /hkt/health` answers on `127.0.0.1:17581` and the `:7443` link (`fork`, `commit`, …).

**macOS host (official app + side door):** the web files are inside the signed app bundle (`TailRemote.app/Contents/Resources/Web`). Editing them breaks the code signature seal, which can revoke Screen Recording and Accessibility permissions. Do not edit the bundle in place. To keep the official app, install a side door on `:7444` instead:

```sh
scripts/hkt/install-mac.sh /tmp/trweb/Web      # run on the Mac itself
```

The script does three things:
- It copies `scripts/hkt/mac-proxy.mjs` and the fork `app.js`/`style.css` to `~/Library/Application Support/TailRemoteHKT/`.
- It runs them as the LaunchAgent `com.hktlabs.tailremote-hkt`. The log is `~/Library/Logs/tailremote-hkt.log`.
- It adds the tailnet-only Serve route `:7444 → 127.0.0.1:17582`.

How the proxy works:
- It serves the two fork files itself and forwards everything else to the host on `127.0.0.1:17581`.
- It serves `/hkt-config.json` (`{"layoutStore": $HKT_LAYOUT_STORE or "/hkt/game-layout"}`) and the shared game-mode layout `GET/PUT /hkt/game-layout`, stored in `game-layout.json` next to the proxy. The file holds `keys` (game-mode buttons of the first profile), `pad` (joystick id → key code), `pos` (button code or `cross` → `[x, y]` screen fractions of its center), `macros` (`M<n>` → `{kind:'combo', label, steps, gap, hold}` or `{kind:'text', label, text, enter:'none'|'after'|'both'}`, up to 60) and `profiles` (`P<n>` → `{name, keys, pos}`; `P0` holds only the name of the top-level layout; up to 20); keys up to 200, body up to 256 KB. A PUT may carry any of them, a missing field keeps the stored one, and one bad value rejects the whole PUT (400). The macOS fork app (`HKTRoutes.swift`) applies the same rules. Pages from any `*.<tailnet>.ts.net` origin may read it with CORS; a PUT needs such an Origin (others get 403). Pick one Mac as the store and point the others at it with `HKT_LAYOUT_STORE=https://<that-mac>:7443/hkt/game-layout` (fork app) or `:7444` (side door). For Windows, build with the same `HKT_LAYOUT_STORE` so `build-web.sh` writes `hkt-config.json` into the Web folder, and copy it with the other files.
- It serves files from `updates/` next to the proxy at `GET /hkt/updates/<name>` (names `[A-Za-z0-9._-]`, no folders), for fork-built hosts that check this side door for updates.
- It answers `GET /hkt/windows` and `POST /hkt/windows/focus` with a small helper compiled from `scripts/hkt/windows.swift` (CGWindowList for the list, NSRunningApplication/AX for focus).
- It answers `GET /hkt/input-source` (current source ID) and `POST /hkt/input-source {"id"}` (select; only from its own `:7444` origin, otherwise 403). A long-lived helper (`inputsource serve`, compiled from `scripts/hkt/inputsource.swift` by the installer) does the switching. Apps pick up a CJK input method change only when they are activated, so after each select the helper focuses a tiny transparent window for about 30 ms and hands focus back to the app in front (the `macism` trick). A switch takes about 80 ms.
- Version guard: `build-web.sh` writes `hkt-build.json` (`tailremote`: the upstream release tag the fork was merged from, `commit`, `dirty`, `built`). The proxy compares `tailremote` with the installed app's `CFBundleShortVersionString` (`TR_APP`, default `/Applications/TailRemote.app`), checked at most every 30 s. When they differ it stops serving the fork files: `app.js` comes from the host, and `style.css` is the host's file plus a notice ("HKT 포크 기능이 꺼졌습니다 …", fades after 15 s). `GET /hkt/health` returns the state (`fork`, `host`, `builtFor`, `commit`, `reason`, `layoutBackup`) with 200 while the fork is on and 503 when it is off, for uptime monitoring. Rebuild after merging the new upstream release to turn it back on.
- Backup: on the Mac that holds `game-layout.json`, the proxy copies it to `backups/game-layout-YYYY-MM-DD.json` (next to the proxy) shortly after start and every hour if it changed since the newest copy; the 60 newest copies are kept.
- It rewrites `Host` to the host's `:7443` authority. It rewrites `Origin` only when the request comes from its own `:7444` origin. Requests from any other site still get the host's 403.
- The official `https://<host>:7443` keeps working.

Rules for the `:7443` route:
- Do not add paths to it. TailRemote refuses to start unless `:7443` has exactly its own `/` handler (`TSAccess.isOwnServeWebEntry`).
- App updates keep the permissions and do not touch the side door. If an upstream release changes the web viewer, merge upstream, rebuild, and rerun the script.

## Sync with upstream

```sh
git fetch upstream && git merge upstream/main
node --test tests/*.test.mjs
```
