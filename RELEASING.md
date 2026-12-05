# Releasing a build

Builds are shared as **GitHub Releases on this repo**. Not Drive links, not a folder handed over
on disk. One tag, one release, one zip, and the version in the tag is the version that goes live.

Same procedure as the other Shopsy games (`shopsy-nazaria-game`, `shopsy-city-builder-game-editor`,
`shopsy-ludo-game`, ...). This one is a **single-file HTML5 playable for the Game Mela catalog**: no
bundler, no Unity, no build step. The repo files *are* the build.

## This game

| | |
|---|---|
| Repo | `Shopsy-Visceral/shopsy-pin-ball` |
| `game` id the page posts | `pinball` (`postScore` in `games/pinball.html`) |
| CDN folder | `pinball/` |
| Entry | `games/pinball.html` |
| Public URL | **TBD: confirm with the platform team before the first CDN promotion.** |
| Last release | `v2.0.0` (2026-12-05) |
| **Next release** | **`v2.0.1`** |

## Version numbers

`vMAJOR.MINOR.PATCH`, dots not dashes. There is no `package.json`; the tag and `build-info.json`
carry the version.

| Bump | When |
|---|---|
| PATCH | Bug fixes, art/audio tweaks, tuning. |
| MINOR | New feature, new mode, new screen. |
| MAJOR | You changed something in **Invariants** below. Tell the platform team first. |

One tag per build. Never move or delete a published tag.

## Which branch

**`master`** (this repo's default). Merge your work to `master` first, then tag `master`.

## Cutting a release

```sh
# 1. get your work onto master and push
git checkout master && git pull
git push

# 2. smoke test: preview "pinball" in .claude/launch.json (python http.server on 8765),
#    open http://localhost:8765/games/pinball.html in a portrait viewport, play a ball to drain.
#    Font 404s are expected locally (see Invariants).

# 3. package: validates the contract and writes build-info.json, zip lands in release/
./scripts/package-release.sh 1.0.1

# 4. publish
gh release create v1.0.1 --target "$(git rev-parse HEAD)" \
  --title "pinball v1.0.1" \
  --notes "what changed, in one or two lines" \
  release/pinball-v1.0.1-web.zip \
  release/build-info.json
```

`package-release.sh` refuses to package if a shipped file is missing, has uncommitted changes, or
the page loads a `../` file that is not in the repo.

## What the zip must contain

The catalog layout, so the page's relative paths resolve:

```
games/pinball.html
audio/pinball-bgm.mp3
build-info.json          <- written by the packaging script
```

**Cache busting.** Harsha's rule is "every release gets unique filenames". There are no hashed
bundles here, so it is met by the versioned CDN path (`pinball/v<version>/...`, recorded as
`cdnPath` in `build-info.json`). Deploying over an unversioned path would serve a stale
`pinball-bgm.mp3` behind a fresh HTML; don't.

## Invariants: changing any of these needs a heads-up

- **`game: 'pinball'`** in the `postScore` message. The catalog keys scores off it.
- **The score contract**: `window.parent.postMessage({ type: 'postScore', game: 'pinball', score, won }, '*')`.
  `won` (boolean, added v2.0.0) = `score >= CONFIG.winScore`; the threshold defaults in `games/pinball.html` and is
  overridable per deploy with `?win=NNNN` on the page URL. Additive: hosts that only read `score` are unaffected.
  There is no Shopsy SDK bridge in this game yet (no `AndroidBridge`, no profile gate, no reward ack).
  Wiring the bridge is a MAJOR bump.
- **Catalog-provided fonts**: `../fonts/baloo-2-latin-{700,800}-normal.woff2` are served by the
  catalog deploy, not shipped in this zip. `audio/` *is* shipped and must land next to `games/`.

## Where it goes after you publish

Publishing uploads a versioned artifact; it does not put the build in front of users. **The promotion
path is not documented.** Confirm with the platform team who pulls the release and where it lands
before promising a URL. The repo is private, so the release link 404s for anyone outside
`Shopsy-Visceral`.
