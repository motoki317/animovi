#!/usr/bin/env bash
# Renders every raster icon and the docs social image from their SVG sources.
set -euo pipefail
if ! command -v resvg >/dev/null || ! command -v magick >/dev/null; then
  exec nix shell nixpkgs#resvg nixpkgs#imagemagick -c bash "$0" "$@"
fi
cd "$(dirname "$0")/.."
i=public/icons
resvg -w 192 -h 192 $i/icon.svg $i/icon-192.png
resvg -w 512 -h 512 $i/icon.svg $i/icon-512.png
resvg -w 512 -h 512 $i/icon-maskable.svg $i/icon-maskable-512.png
resvg -w 180 -h 180 $i/icon-maskable.svg $i/apple-touch-icon.png
t=$(mktemp -d)
trap 'rm -rf "$t"' EXIT
resvg -w 32 -h 32 $i/favicon.svg "$t/favicon-32.png"
magick "$t/favicon-32.png" public/favicon.ico
resvg -w 1280 -h 640 docs/social/social-2x1.svg docs/public/social-2x1.png
