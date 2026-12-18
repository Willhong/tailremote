#!/usr/bin/env bash
# Build the HKT fork's macOS host: TailRemote.app with the fork web viewer and
# the /hkt/* routes, signed with a stable identity so macOS privacy
# permissions (Screen Recording, Accessibility) survive rebuilds, plus the
# zip and latest.json the in-app updater reads.
#
# Usage: SIGN_IDENTITY="Apple Development: …" scripts/hkt/build-macos.sh [--version X.Y.Z]
#
# Env:
#   SIGN_IDENTITY            codesigning identity (required; see
#                            `security find-identity -v -p codesigning`).
#                            An ad-hoc signature would change on every build
#                            and macOS would ask for the permissions again.
#   HKT_VERSION / --version  CFBundleShortVersionString (default: the upstream
#                            release tag the fork is on, e.g. 2.2.0)
#   HKT_UPDATE_MANIFEST_URL  https URL of the fork's latest.json, written to
#                            Info.plist HKTUpdateManifestURL. Unset: the app
#                            checks the official update server.
#   HKT_LAYOUT_STORE         shared game-mode layout URL, written to Info.plist
#                            HKTLayoutStore and Web/hkt-config.json. Unset:
#                            this host's own /hkt/game-layout.
#   ESBUILD_PATH             esbuild 0.28.2 (default: the held-release copy)
#   OUT_DIR                  output folder (default: macos/dist/hkt-<version>)
#
# Keep private hostnames out of the repository: pass them only through env.
set -euo pipefail
start=$(date +%s)
repo="$(cd "$(dirname "$0")/../.." && pwd)"
version="${HKT_VERSION:-}"
while [ $# -gt 0 ]; do
  case "$1" in
    --version) version="${2:?--version needs a value}"; shift 2 ;;
    *) echo "Unknown argument: $1" >&2; exit 2 ;;
  esac
done
upstream_tag="$(cd "$repo" && git describe --tags --abbrev=0 --match 'v[0-9]*')"
version="${version:-${upstream_tag#v}}"
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+([.+-][0-9A-Za-z.+-]*)?$ ]] || { echo "Bad version: $version" >&2; exit 2; }
: "${SIGN_IDENTITY:?SIGN_IDENTITY is required (security find-identity -v -p codesigning)}"
security find-identity -v -p codesigning | grep -Fq "\"$SIGN_IDENTITY\"" \
  || { echo "Signing identity not found in the keychain: $SIGN_IDENTITY" >&2; exit 1; }
if [ -n "${HKT_UPDATE_MANIFEST_URL:-}" ] && [[ "$HKT_UPDATE_MANIFEST_URL" != https://* ]]; then
  echo "HKT_UPDATE_MANIFEST_URL must be https" >&2; exit 2
fi
export ESBUILD_PATH="${ESBUILD_PATH:-$HOME/k8s-lab/vnc/source/held-release/node_modules/.bin/esbuild}"
export ESBUILD_VERSION="${ESBUILD_VERSION:-0.28.2}"
[ -x "$ESBUILD_PATH" ] || { echo "esbuild not found: $ESBUILD_PATH" >&2; exit 1; }
arch="$(uname -m)"
out="${OUT_DIR:-$repo/macos/dist/hkt-$version}"
app="$repo/macos/.build/TailRemote.app"
web_tmp="$(mktemp -d)"
# SwiftPM rewrites Package.resolved without the (skipped) WebRTC package; keep
# the committed one.
resolved="$repo/macos/Package.resolved"
cp "$resolved" "$web_tmp/Package.resolved"
trap 'cp "$web_tmp/Package.resolved" "$resolved"; rm -rf "$web_tmp"' EXIT
echo "HKT macOS build: version $version ($arch), fork $(cd "$repo" && git rev-parse --short HEAD), sign \"$SIGN_IDENTITY\""

echo "[1/5] Mbed TLS (tailrtc/.deps, cached)"
"$repo/tailrtc/scripts/build_mbedtls_min.sh"

echo "[2/5] fork web viewer (unit tests, bundle, hkt-build.json)"
"$repo/scripts/hkt/build-web.sh" "$web_tmp"

echo "[3/5] host app (swift build -c release, sign)"
TAILREMOTE_SKIP_WEBRTC=1 SIGN_IDENTITY="$SIGN_IDENTITY" "$repo/macos/build.sh" --release

echo "[4/5] stamp version, HKT settings and build info; re-sign"
web="$app/Contents/Resources/Web"
cmp -s "$web_tmp/Web/app.js" "$web/app.js" || { echo "app.js differs between build-web.sh and build.sh" >&2; exit 1; }
cp "$web_tmp/Web/hkt-build.json" "$web/"
rm -f "$web/hkt-config.json"
[ -f "$web_tmp/Web/hkt-config.json" ] && cp "$web_tmp/Web/hkt-config.json" "$web/"
plist="$app/Contents/Info.plist"
/usr/libexec/PlistBuddy -c "Set :CFBundleShortVersionString $version" -c "Set :CFBundleVersion $version" "$plist"
set_key() {
  /usr/libexec/PlistBuddy -c "Delete :$1" "$plist" 2>/dev/null || true
  [ -n "$2" ] && /usr/libexec/PlistBuddy -c "Add :$1 string $2" "$plist"
  return 0
}
set_key HKTUpdateManifestURL "${HKT_UPDATE_MANIFEST_URL:-}"
set_key HKTLayoutStore "${HKT_LAYOUT_STORE:-}"
codesign --force --sign "$SIGN_IDENTITY" --timestamp=none "$app"
codesign --verify --deep --strict "$app"
codesign -d -r- "$app" 2>&1 | grep '^designated'
echo "  Info.plist: version $(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$plist")," \
  "update manifest ${HKT_UPDATE_MANIFEST_URL:-official}, layout store ${HKT_LAYOUT_STORE:-/hkt/game-layout}"
echo "  hkt-build.json: $(cat "$web/hkt-build.json")"

echo "[5/5] package -> $out"
rm -rf "$out" && mkdir -p "$out"
zip_name="TailRemote-$version-$arch.zip"
ditto -c -k --norsrc --noextattr --keepParent "$app" "$out/$zip_name"
ditto "$app" "$out/TailRemote.app"
sha="$(shasum -a 256 "$out/$zip_name" | awk '{print $1}')"
zip_url="$zip_name"
[ -n "${HKT_UPDATE_MANIFEST_URL:-}" ] && zip_url="${HKT_UPDATE_MANIFEST_URL%/*}/$zip_name"
platform_key="macos-$arch"
VERSION="$version" URL="$zip_url" SHA="$sha" KEY="$platform_key" COMMIT="$(cd "$repo" && git rev-parse --short HEAD)" \
  node -e 'const e=process.env; process.stdout.write(JSON.stringify({version:e.VERSION, notes:`TailRemote HKT fork ${e.VERSION} (${e.COMMIT})`, platforms:{[e.KEY]:{version:e.VERSION, url:e.URL, sha256:e.SHA}}}, null, 2)+"\n")' \
  > "$out/latest.json"
ls -l "$out"
echo "  $zip_name sha256 $sha"
echo "done in $(( $(date +%s) - start ))s"
