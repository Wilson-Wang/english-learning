#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
node build.cjs
site="$(mktemp -d "${TMPDIR:-/tmp}/english-shelf.XXXXXXXX")"
cp .nojekyll index.html 英语书架.html sw.js manifest.webmanifest icon-192.png icon-512.png apple-touch-icon.png "$site/"
echo "静态站点已生成到 $site"
if [[ ${1:-} != --deploy ]]; then exit 0; fi

# Keep the deployment branch independent from the private source tree.
remote="$(git remote get-url --push origin)"
git -C "$site" init -q -b gh-pages
git -C "$site" remote add origin "$remote"
if [[ -n "$(git ls-remote --heads origin refs/heads/gh-pages)" ]]; then
  git -C "$site" fetch -q origin refs/heads/gh-pages
  git -C "$site" reset --soft FETCH_HEAD
fi
git -C "$site" add -Af .
if ! git -C "$site" diff --cached --quiet; then
  git -C "$site" commit -qm "Publish English Shelf $(git rev-parse --short HEAD)"
  git -C "$site" push origin HEAD:gh-pages
fi
