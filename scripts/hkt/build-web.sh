#!/usr/bin/env bash
# Build the HKT fork web viewer the same way the release does (esbuild bundle
# + minify), into <out>/Web. Needs esbuild 0.28.2 (ESBUILD_PATH or on PATH).
set -euo pipefail
out="${1:?usage: build-web.sh <out-dir>}"
repo="$(cd "$(dirname "$0")/../.." && pwd)"
echo "[1/3] unit tests"
(cd "$repo" && node --test tests/*.test.mjs)
echo "[2/3] copy web -> $out/Web"
rm -rf "$out/Web" && mkdir -p "$out" && cp -R "$repo/web" "$out/Web"
echo "[3/3] bundle + minify (esbuild ${ESBUILD_VERSION:-0.28.2})"
ESBUILD_VERSION="${ESBUILD_VERSION:-0.28.2}" python3 "$repo/scripts/minify-web.py" "$out/Web"
if [ -n "${HKT_LAYOUT_STORE:-}" ]; then
  # Hosts without the macOS side door (Windows) read the shared game-mode
  # layout store from this file.
  printf '{"layoutStore":"%s"}\n' "$HKT_LAYOUT_STORE" > "$out/Web/hkt-config.json"
  echo "  hkt-config.json -> $HKT_LAYOUT_STORE"
fi
ls -l "$out/Web"
