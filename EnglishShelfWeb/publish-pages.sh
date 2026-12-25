#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
if (( $# )); then
  echo "本脚本只生成本地预览。推送 main 后 GitHub Actions 会自动发布。" >&2
  exit 2
fi
node build.cjs
site="$(mktemp -d "${TMPDIR:-/tmp}/english-shelf.XXXXXXXX")"
cp .nojekyll index.html 英语书架.html sw.js manifest.webmanifest icon-192.png icon-512.png apple-touch-icon.png "$site/"
echo "静态站点已生成到 $site"
