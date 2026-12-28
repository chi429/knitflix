#!/bin/bash
# Takes the pictures of the app that the front page shows on its phones: every tab, the pattern explainer and
# the game, by day and by night, in Chinese and in English (32 pictures, into public/assets/site/).
# Run it when the app's look or words have changed, so the front page keeps showing the app as it is:
#   npm run shots
# Needs macOS (for sips) and Google Chrome. Chrome runs without a window and with a profile of its own,
# so your own Chrome and what the app has saved there are left alone.
set -euo pipefail
cd "$(dirname "$0")/.."

CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
PORT=4179
OUT=public/assets/site
TMP=$(mktemp -d)

npm run build > /dev/null
cp tools/site-shots/seed.html dist/_seed.html
cp tools/site-shots/frame.html dist/_frame.html
npx vite preview --port $PORT --strictPort > /dev/null 2>&1 &
SERVER=$!
trap 'kill $SERVER 2> /dev/null; rm -rf "$TMP" dist/_seed.html dist/_frame.html' EXIT
for _ in $(seq 1 40); do curl -s -o /dev/null "http://localhost:$PORT/" && break; sleep 0.25; done
mkdir -p $OUT

# shot <name> <look> <lang> <page to open, encoded for a URL>
shot() {
  "$CHROME" --headless=new --user-data-dir="$TMP/profile" --hide-scrollbars --window-size=500,900 \
    --force-device-scale-factor=2 --virtual-time-budget=9000 --screenshot="$TMP/$1.png" \
    "http://localhost:$PORT/_seed.html?look=$2&lang=$3&to=$4" > /dev/null 2>&1
  sips -c 1800 860 "$TMP/$1.png" > /dev/null # the app's 430px column, out of Chrome's 500px window
  sips --resampleWidth 600 -s format jpeg -s formatOptions 82 "$TMP/$1.png" --out "$OUT/$1.jpg" > /dev/null
}

for look in day night; do
  for lang in zh en; do
    for tab in home calc rows shops wiki ref; do
      shot "$tab-$look-$lang" $look $lang "/app/%23$tab"
    done
    shot "explain-$look-$lang" $look $lang "/_frame.html%3Fto%3D/app/%2523ref%26run%3Dexplain"
    shot "play-$look-$lang" $look $lang "/_frame.html%3Fto%3D/play/"
    echo "$look $lang"
  done
done
echo "$(ls $OUT/*.jpg | wc -l | tr -d ' ') pictures in $OUT"
