# HKT fork

This fork of [LewisOrton/tailremote](https://github.com/LewisOrton/tailremote) adds controls from the LAN Viewer at vnc.hktlabs.com to the TailRemote web viewer. Only the web viewer changes. The hosts (macOS, Windows, Linux) are the upstream ones.

## What the fork adds

| Feature | Where | Behavior |
|---|---|---|
| Move keys | Dock button left of the mouse dock (touch) | Shows the arrow keys and Alt without the soft keyboard. A key stays down while a finger holds it. Two fingers can chord, for example an arrow plus Alt. |
| Held keys in the key bar | Soft-keyboard bar | The arrows and Alt are held while touched instead of being one-shot taps or sticky. Ctrl, Shift and ⌘ stay sticky for the next key. |
| Minimum tap | Move keys and key bar | Every held key stays down at least 60 ms, so games that poll once per frame do not miss a quick tap. |
| Navigation row | Soft-keyboard bar | Adds Home, End, PgUp, PgDn, Backspace, Enter and an 입력 (Type) button that opens the text box. |
| Text box: 한 글자씩 (Live), default | Key bar → 입력 | Each character is sent as soon as the keyboard finishes it. A syllable that is still being composed stays local. A trailing loose jamo waits 450 ms because it may still move to the next syllable. Edits in the box become Backspaces plus the new text on the remote side. Backspace on an empty box and Enter go straight to the remote. The box clears itself after 3.5 s idle. |
| Text box: 문장 (Sentence) | Text box → 문장 | Type and edit a whole sentence, then press Send to send it once. Loose Hangul jamo (ㅎㅏㄴ) from some Android keyboards are joined into syllables. Up to 2,048 characters. The chosen mode is remembered per host. |
| View only | Toolbar → Controls | Drops all mouse, keyboard, wheel and text input from this viewer. A red badge shows while it is on. |
| Pointer speed | Toolbar → Controls (touch) | Multiplies trackpad cursor speed from ×0.4 to ×3. |
| Game Hangul input | Toolbar → Controls: Auto (default), Always, Off | Sends Hangul by putting it on the remote clipboard and pressing ⌘V (macOS host) or Ctrl+V. **Auto** pastes only while MapleStory is the frontmost app. The macOS side door answers `GET /hkt/front` with the front app name from `lsappinfo`, and the viewer polls it every second while a keyboard or the text box is open. On links without `/hkt/front` (the official :7443, the Windows host), Auto acts as Off. Back-to-back pastes wait about 2.4 s, so a game does not re-read the previous clipboard. Text typed during the wait joins the waiting paste. The remote clipboard keeps the last pasted text. |

The settings are stored per host in the browser's localStorage under `tailremote.hkt.<host name>`.

Why game Hangul input exists: the macOS host types text as key code 0 with a Unicode string (`PlatformInput.swift`, `case "text"`). Standard text fields show the Hangul, but MapleStory reads key code 0 as "a".

## Code

- `web/hkt-extras.js`: all fork UI and logic (held keys, move pad, text box, settings, Hangul routing, jamo assembly).
- `web/input.js`, `web/input-touch.js`, `web/mobile-ui.js`, `web/app.js`: small hooks marked `HKT fork`.
- `web/style.css`: one appended `HKT fork` section.
- `tests/hkt-extras.test.mjs`: unit tests. `scripts/hkt/e2e-live.mjs`: a live check against a running host. It runs as a phone-sized Chrome, captures input frames and clipboard writes, and does not forward them.

## Build and deploy

```sh
ESBUILD_PATH=/path/to/esbuild-0.28.2 scripts/hkt/build-web.sh /tmp/trweb
```

**Windows host:** copy `/tmp/trweb/Web/*` over `C:\Program Files\TailRemote\Web\`. The host reads the files on every request, so no restart is needed. A host update reinstalls the official `Web`, so copy the files again after each update.

**macOS host:** the web files are inside the signed app bundle (`TailRemote.app/Contents/Resources/Web`). Editing them breaks the code signature seal, which can revoke Screen Recording and Accessibility permissions. Do not edit the bundle in place. Install a side door on `:7444` instead:

```sh
scripts/hkt/install-mac.sh /tmp/trweb/Web      # run on the Mac itself
```

The script does three things:
- It copies `scripts/hkt/mac-proxy.mjs` and the fork `app.js`/`style.css` to `~/Library/Application Support/TailRemoteHKT/`.
- It runs them as the LaunchAgent `com.hktlabs.tailremote-hkt`. The log is `~/Library/Logs/tailremote-hkt.log`.
- It adds the tailnet-only Serve route `:7444 → 127.0.0.1:17582`.

How the proxy works:
- It serves the two fork files itself and forwards everything else to the host on `127.0.0.1:17581`.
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
