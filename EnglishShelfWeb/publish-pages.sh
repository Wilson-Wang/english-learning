#!/usr/bin/env bash
set -euo pipefail

web_dir="$(cd "$(dirname "$0")" && pwd)"
site_dir="$web_dir/../docs"

(cd "$web_dir" && node build.cjs)
mkdir -p "$site_dir"
for asset in index.html 英语书架.html sw.js manifest.webmanifest icon-192.png icon-512.png apple-touch-icon.png; do
  cp "$web_dir/$asset" "$site_dir/"
done
touch "$site_dir/.nojekyll"
echo "Pages 文件已生成到 docs/，提交到 main 后发布。"
