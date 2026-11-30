#!/usr/bin/env bash
# Package the pinball playable into the release zip + build-info.json.
#
#   ./scripts/package-release.sh <version>        e.g. ./scripts/package-release.sh 1.0.0
#
# Adapted from shopsy-nazaria-game/scripts/package-release.sh (Harsha's release flow).
# why no build dir argument: there is no build step. The playable is one HTML file plus its BGM,
# shipped in the catalog layout (games/ + audio/) because pinball.html loads ../audio/ and ../fonts/.
# Rejected: inlining the mp3 as base64 (+460 KB in the HTML, and the catalog already serves ../fonts the same way).
set -euo pipefail

GAME_ID="pinball"
CDN_PATH="pinball"
FILES=(games/pinball.html audio/pinball-bgm.mp3)

VERSION="${1:-}"
[ -n "$VERSION" ] || { echo "usage: $0 <version>" >&2; exit 1; }
VERSION="${VERSION#v}"
[[ "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "version must be MAJOR.MINOR.PATCH, got '$VERSION'" >&2; exit 1; }
cd "$(dirname "$0")/.."

BAD=0
fail() { echo "  FAIL: $*" >&2; BAD=1; }
echo "Packaging $GAME_ID v$VERSION"

# --- contract checks -------------------------------------------------------
for f in "${FILES[@]}"; do [ -f "$f" ] || fail "missing $f"; done
# Every ../<dir>/ the page loads must either ship in the zip or be a known catalog-provided folder.
for ref in $(grep -oE '\.\./[a-z]+/[A-Za-z0-9._-]+' games/pinball.html | sort -u); do
  case "$ref" in
    ../fonts/*) ;;                                   # provided by the catalog deploy, not this repo
    *) [ -f "${ref#../}" ] || fail "pinball.html loads $ref which is not in the repo";;
  esac
done
grep -qE 'https?://' games/pinball.html && echo "  WARN: pinball.html contains an absolute URL — playables are meant to be same-origin only"
[ -z "$(git status --porcelain -- "${FILES[@]}")" ] || fail "uncommitted changes in shipped files — commit first so build-info.json's commit is the truth"

[ "$BAD" = 0 ] || { echo "Refusing to package — fix the above." >&2; exit 1; }

# --- manifest + zip --------------------------------------------------------
BRANCH="$(git rev-parse --abbrev-ref HEAD)"
[ "$BRANCH" = master ] || echo "  WARN: packaging from '$BRANCH' — releases are cut from master (RELEASING.md)"

mkdir -p release
cat > release/build-info.json <<JSON
{
  "gameId": "$GAME_ID",
  "version": "$VERSION",
  "cdnPath": "$CDN_PATH/v$VERSION",
  "commit": "$(git rev-parse HEAD)",
  "branch": "$BRANCH",
  "compression": "none",
  "unityVersion": "n/a",
  "entry": "games/pinball.html",
  "builtAt": "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
}
JSON

ZIP="release/$GAME_ID-v$VERSION-web.zip"
rm -f "$ZIP"
# ponytail: python zipfile because Git Bash on Windows ships no `zip`; same archive either way.
python - "$ZIP" release/build-info.json "${FILES[@]}" <<'PY'
import sys, zipfile
out, info, *files = sys.argv[1:]
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
    for f in files: z.write(f, f)
    z.write(info, "build-info.json")
PY

echo "  ok  $ZIP  ($(du -h "$ZIP" | cut -f1))"
echo
echo "Publish with:"
echo "  gh release create v$VERSION --target \"\$(git rev-parse HEAD)\" --title \"$GAME_ID v$VERSION\" --notes \"...\" \\"
echo "    $ZIP release/build-info.json"
