#!/usr/bin/env bash
set -euo pipefail

web_dir="$(cd "$(dirname "$0")" && pwd)"
remote_url="$(git -C "$web_dir" remote get-url origin)"
author_name="$(git -C "$web_dir" config user.name)"
author_email="$(git -C "$web_dir" config user.email)"
branch_ref="$(git -C "$web_dir" ls-remote --heads origin refs/heads/gh-pages)"
publish_dir="$(mktemp -d)"
trap 'rm -rf "$publish_dir"' EXIT

(cd "$web_dir" && node build.cjs)
git -C "$publish_dir" init -b gh-pages
git -C "$publish_dir" remote add origin "$remote_url"
git -C "$publish_dir" config user.name "$author_name"
git -C "$publish_dir" config user.email "$author_email"
if [[ -n "$branch_ref" ]]; then
  git -C "$publish_dir" fetch origin gh-pages
  git -C "$publish_dir" checkout -B gh-pages FETCH_HEAD
  git -C "$publish_dir" rm -r --ignore-unmatch .
fi

for asset in index.html 英语书架.html sw.js manifest.webmanifest icon-192.png icon-512.png apple-touch-icon.png; do
  cp "$web_dir/$asset" "$publish_dir/"
done
touch "$publish_dir/.nojekyll"
git -C "$publish_dir" add -A
if git -C "$publish_dir" diff --cached --quiet; then
  echo "Pages 内容没有变化"
else
  git -C "$publish_dir" commit -m "Publish English Shelf"
  git -C "$publish_dir" push origin HEAD:refs/heads/gh-pages
fi
