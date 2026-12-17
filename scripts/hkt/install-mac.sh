#!/usr/bin/env bash
# Install the HKT fork viewer on a macOS TailRemote host as a side door on
# https://<host>:7444. The signed TailRemote.app and its :7443 route stay as-is.
# Usage: install-mac.sh <built-Web-dir> [public-host]
# HKT_LAYOUT_STORE=<url> shares the game-mode layout with another host's
# store (e.g. https://<mac>:7444/hkt/game-layout); unset = this Mac is the store.
set -euo pipefail
web_src="${1:?usage: install-mac.sh <built-Web-dir> [public-host]}"
here="$(cd "$(dirname "$0")" && pwd)"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
ts="$(command -v tailscale)"
node="$(command -v node)"
public_host="${2:-$("$ts" status --json | python3 -c 'import json,sys; print(json.load(sys.stdin)["Self"]["DNSName"].rstrip("."))')}"
app_dir="$HOME/Library/Application Support/TailRemoteHKT"
label="com.hktlabs.tailremote-hkt"
plist="$HOME/Library/LaunchAgents/$label.plist"

echo "[1/4] copy proxy and fork web -> $app_dir"
mkdir -p "$app_dir/Web" "$HOME/Library/Logs"
cp "$here/mac-proxy.mjs" "$app_dir/proxy.mjs"
cp "$web_src/app.js" "$web_src/style.css" "$app_dir/Web/"
if command -v swiftc >/dev/null; then
  echo "  compile input source helper"
  swiftc -O "$here/inputsource.swift" -o "$app_dir/inputsource"
else
  echo "  swiftc missing: Hangul key typing (두벌식) will be unavailable" >&2
fi

echo "[2/4] LaunchAgent $label (host $public_host, layout store ${HKT_LAYOUT_STORE:-this Mac})"
cat > "$plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$label</string>
  <key>ProgramArguments</key><array><string>$node</string><string>$app_dir/proxy.mjs</string></array>
  <key>EnvironmentVariables</key><dict>
    <key>TR_PUBLIC_HOST</key><string>$public_host</string>
    <key>WEB_DIR</key><string>$app_dir/Web</string>
    <key>HKT_LAYOUT_STORE</key><string>${HKT_LAYOUT_STORE:-}</string>
  </dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>StandardOutPath</key><string>$HOME/Library/Logs/tailremote-hkt.log</string>
  <key>StandardErrorPath</key><string>$HOME/Library/Logs/tailremote-hkt.log</string>
</dict></plist>
PLIST
launchctl bootout "gui/$(id -u)/$label" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$plist"
sleep 1
launchctl print "gui/$(id -u)/$label" | grep -E "state =|pid =" | head -2

echo "[3/4] Tailscale Serve :7444 -> 127.0.0.1:17582 (tailnet only)"
"$ts" serve --bg --https=7444 http://127.0.0.1:17582 >/dev/null
"$ts" serve status | grep -A1 ":7444" | head -2

echo "[4/4] check"
curl -sf -o /dev/null -w "  fork app.js via proxy: %{http_code}\n" http://127.0.0.1:17582/app.js
echo "  open https://$public_host:7444"
