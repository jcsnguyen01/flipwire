#!/bin/sh
# Turns the drawings in art/ (SVG = pictures written as code) into the PNG
# files that phones and messaging apps need, saved in public/.
# Uses Google Chrome in "headless" mode (no window) to take an exact-size
# snapshot. Run it with:  npm run art
set -e
cd "$(dirname "$0")/.."
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
TMP="$(mktemp -d)"

snap() { # snap <svg> <width> <height> <output png>
  "$CHROME" --headless --disable-gpu --hide-scrollbars --user-data-dir="$TMP/profile" \
    --default-background-color=0e1024ff --window-size="$2,$3" \
    --screenshot="$4" "file://$PWD/$1" >/dev/null 2>&1
}

snap art/preview.svg 1200 630 public/preview.png   # link preview picture
snap art/icon.svg 512 512 public/icon-512.png      # big icon (home screen, later the app)
sips -z 180 180 public/icon-512.png --out public/apple-touch-icon.png >/dev/null # iPhone home screen
cp art/icon.svg public/favicon.svg                 # browser tab (SVG stays sharp at any size)
rm -rf "$TMP"
echo "Made: public/preview.png, icon-512.png, apple-touch-icon.png, favicon.svg"
