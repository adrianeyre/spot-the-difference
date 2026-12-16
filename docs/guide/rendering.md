# Rendering level images

Realistic levels (PRD 0003) are pre-rendered offline from 3D scenes (ADR-0015). This page covers
the pipeline: scene descriptions, assets, rendering, validation, the render store and the
workflows. The game itself only ever downloads the finished images and a JSON file per level.

The work is behind a build-time flag. With `VITE_REALISTIC_LEVELS` unset, the game is exactly
as before and draws every level as SVG. With `VITE_REALISTIC_LEVELS=1`, every level the render
store holds is played from its renders; the rest still use SVG.

## The pipeline

```
scenegen/ (TypeScript)        render/blender/ (Python, Blender)      scripts/render/ (Node)
  level → scene description  →  build the 3D scene, render ID     →  validate, encode AVIF/WebP,
  (objects, differences,          passes and both images,             write the level JSON and
   cameras, assets)               measure every difference            the store's index
```

1. **Scene descriptions** (`scenegen/`). For each level and mode, a seeded generator lays out a
   believable scene from the theme's catalogue, picks the differences and both cameras, and
   writes everything the renderer needs as plain JSON. Same level, mode and generator version →
   byte-identical description. All the difficulty settings are tunable constants in
   `scenegen/constants.ts`: the ramp (differences 3 → 10, objects 8 → about 120, smallest
   difference 15% → 1.5% of the width, background busyness), the difference kinds per tier
   (DR3) and the views each kind can be seen from (DR4), and the Perspective view ladder.
2. **Rendering** (`render/blender/render_level.py`). Blender builds the scene from the asset
   store, renders object-ID passes to measure each difference (how much of it is visible in
   each view, its outline, and any change between the views that no difference declares), then
   renders the Original and Altered images with Cycles.
3. **Validation and encoding** (`scripts/render/`). Every level is checked (below); one that
   fails is recomposed from the next seed in its fixed sequence and the attempt is recorded in
   `scenegen/attempts.json` and `scenegen/snapshot.json`, so it stays deterministic. Valid
   levels are encoded as 1600×1200 AVIF and WebP (each ≤ 250 KB) with a tiny blurred
   placeholder, and the level JSON (hit areas per view, as outlines) is written to the store.

### Validation

A level is valid when, measured from its renders:

- every difference is at least 70% visible in both views (LI6);
- every difference is at least the tier's minimum size, its hit area at least 24 CSS px on the
  smallest board, and no two hit areas overlap in either view (L8, L10, LI3);
- every colour, material and light difference changes relative luminance by at least 0.08
  (L7, LI7), and every shadow, reflection, light and texture (pattern) change shows in the
  pixels;
- nothing else differs between the two images (V6);
- each image is 1600×1200 and at most 250 KB, and each placeholder at most 20 KB (LI2).

## Commands

| Command | What it does |
| --- | --- |
| `pnpm scenegen [ids…]` | Write scene descriptions to `render/out/scenes/` (all 400 by default) |
| `pnpm scenegen:snapshot` | Rewrite the scene snapshot. Bump `GENERATOR_VERSION` (`src/realistic/version.ts`) first. |
| `pnpm render:assets` | Download and prepare the CC0 assets in the manifest (Poly Haven) into `render/assets/cc0/` |
| `pnpm render:check-assets` | Fail naming any asset a scene uses that the manifest lacks, or any CC0 file that's missing or changed |
| `pnpm render:levels [ids…]` | Render, validate and encode levels into `public/renders/`. Options: `--sample`, `--theme park`, `--mode classic`, `--quality full\|low`, `--store dir`, `--force`, `--shard i/n` (every n-th level from the i-th, for parallel jobs). Only levels whose render key changed are re-rendered. |
| `pnpm render:publish <version>` | Pack `public/renders/` as a render store version and pin it |
| `pnpm render:fetch` | Fetch the pinned render store version into `public/renders/`, checking every file |
| `pnpm render:style-frames --theme park` | Render a theme's style frames and copy them, with a page, to `docs/images/style-frames/<theme>/` |
| `pnpm site-check` | After a build: no model, scene or sky files in `dist/`, and the site under 1 GB (projected to all 400 levels while only some are rendered) |

Rendering needs [Blender](https://www.blender.org/download/) 5.3 (`$BLENDER`, the macOS app or
`blender` on the `PATH`). On a Mac with Apple silicon it renders on the GPU (Metal); set
`RENDER_CPU=1` to force the CPU, as CI does.

To try rendered levels locally:

```sh
pnpm render:assets                      # once
pnpm render:levels classic-001 perspective-001
VITE_REALISTIC_LEVELS=1 pnpm dev
```

## Assets

Every model, texture and sky is listed in `render/assets/manifest.json` with its source,
author, licence, the date it was acquired and its store (ADR-0016):

- **CC0** assets live in the repository, prepared, under `render/assets/cc0/`.
- **Bought** assets live in a private repository,
  [`spot-the-difference-assets`](https://github.com/adrianeyre/spot-the-difference-assets),
  never in this one, at the `path` their manifest entry gives. The render workflow checks it out
  read-only into `render/assets/private/` when the `ASSET_STORE_REPO` variable is set, with the
  `ASSET_STORE_KEY` secret (the private half of a read-only deploy key on that repository) or an
  `ASSET_STORE_TOKEN` secret (a fine-grained token with read access to it only). Without them
  (forks and their pull requests), or with the workflow's `private-store` input off, scenes made
  only of CC0 assets still render; a scene that needs a private asset fails naming it. Locally,
  clone the store into `render/assets/private/` (it is git-ignored) or point `ASSET_STORE_DIR`
  at a checkout. `priv:store-test`, a copy of a CC0 stone that no scene uses, proves the store
  can be read: when the store is meant to be checked out, the render and style-frame workflows
  run `check-assets --private-report --expect-private`, which fails the run if the checkout
  failed (a missing or revoked key) instead of quietly rendering CC0 only. CI's sample render
  never has the store, so every pull request renders as a fork would.
- **Procedural** assets (people, puddles, detail parts, beach umbrellas, deckchairs,
  sandcastles, surfboards, beach balls, the City's buildings and the sea, and Underwater's reef
  life, anchor, diving helmet, beacons, divers' gear and the water itself) are made by the
  renderer's own code (`render/blender/procedural.py`, `underwater.py`, `people.py`). People are
  built on Blender Studio's CC0 human base meshes (`bs:human-base-meshes`), posed with an
  automatic rig.

### What the checks enforce

- `pnpm render:check-assets` (CI) fails naming any asset a scene uses that the manifest lacks,
  any entry missing its source, author, licence, licence URL, date acquired (YYYY-MM-DD) or
  store, a duplicate id, a CC0-store asset not licensed CC0, a missing or altered CC0 file, and
  any private-store file committed to this repository.
- `pnpm site-check` (CI and every deploy) fails if the built site holds any model, scene or sky
  file (only the avatar's and the map's own 3D files are allowed), or if `renders/credits.json`
  leaves out an asset a shipped level uses.
- `pnpm render:publish` refuses to pack a render store holding anything but images and their
  JSON, so a render store release carries renders only. The game's own releases attach no files.
- Settings → About & credits → **Level images** lists `renders/credits.json`, which
  `render-levels.mjs` writes from the manifest for every asset the store's levels use.

The rules live in `scripts/render/asset-checks.mjs`, tested by `asset-checks.test.mjs`.

To add a Poly Haven model, texture or sky, `pnpm render:add-asset <id> [--simplify 0.5] [--join]`
appends its manifest entry from Poly Haven's API, then `pnpm render:assets` prepares it.
`--join` merges a model's parts (a table and its chairs) into one object instead of treating
them as variants.

Source model files never ship with the site: `pnpm site-check` fails the build if one does.
Settings credits every asset the shipped levels use, from `renders/credits.json`, which the
render pipeline generates from the manifest.

## On the Game screen

The Game screen has no scene code and needs no WebGL: it shows a level's two images and tests
clicks against their hit areas (`src/realistic/rendered.ts`, `src/game/board/Board.tsx`).

- **Loading.** As soon as a level is opened, its JSON and the store's index are fetched together,
  while the Game screen's code loads. Each image's blurred placeholder (inline in the JSON) shows
  at once; the Original image is fetched first and the Altered image straight after, and each
  fades in over its placeholder. The board's size never depends on the images, so nothing moves
  when they arrive. The timer starts once both full images are showing.
- **Hit areas.** A click on either image is tested against that image's own hit areas (its
  outlines from the renders). A find is ringed on the Altered image at its Altered-view
  position; a miss is marked on the image clicked; a hint rings the difference in each image at
  its own position (PRD 0002 PB1–PB4).
- **Prefetching.** Once both images are showing, the next level in the same mode is warmed: its
  JSON, then its two images in the format the browser will choose (AVIF, or WebP where AVIF
  doesn't show), at low priority. No other level is fetched.
- **Performance.** On a mid-range phone profile (Pixel 7, 4× CPU slowdown) over Chrome's Fast 4G
  preset, the first image must show within 1.5 s and the board be playable within 2.5 s of
  opening a level (PRD 0003 N4); `e2e/perf.spec.ts` measures it.
- **SVG levels.** Until the switch (issue #38), a level the store doesn't hold, and every level
  with the flag off, is generated and drawn as SVG. That path (`src/game/svgLevel.tsx`, the
  generator and the theme art) is its own chunk, only loaded for such a level;
  `pnpm bundle-check` fails if the generator reaches the Game screen's bundle.

The end-to-end tests play rendered levels from a fixture store (`e2e/fixtures/renders.ts`), so
they run without Blender or the real store: see [Development](development.md).

## Versions, fingerprints and saved progress

Rendered levels have one generator version, `GENERATOR_VERSION` in `src/realistic/version.ts`
(re-exported by `scenegen/constants.ts`). It covers the scene generator, the asset set and the
render settings (ADR-0003, as amended by ADR-0015). The scene snapshot (`scenegen/snapshot.json`)
records every level's fingerprint and a hash of the asset set (the manifest, without its credit
fields) and of the render settings (`render/blender/*.py` and `scripts/render/encode.mjs`), so
`pnpm test` fails when any of them changes without a bump. To make such a change:

1. Bump `GENERATOR_VERSION` in `src/realistic/version.ts`.
2. Run `pnpm scenegen:snapshot` and commit `scenegen/snapshot.json`.

A level's **fingerprint** is a hash of its scene description, without the generator version, so
it doesn't depend on the rendered pixels or on the version number. Each saved best score records
the fingerprint of the level it was earned on. When a save from another generator version loads,
the app fetches the render store's index (which lists each level's fingerprint) and drops the best
score and stars of any level whose fingerprint changed; the level stays unlocked and complete, and
badges are never touched. Opening a level checks it again.

**The switch from SVG levels** (PRD 0003 RO2) is the one exception. A save checked against the SVG
levels (generator version 1, `LAST_SVG_GENERATOR_VERSION`) that loads in a build with realistic
levels keeps every unlock, best score, star and badge by level number: each kept result is
rebound to its rendered level's fingerprint, so from then on later scene changes drop it as above
(`keepThroughSwitch` in `src/persistence/schema.ts`). Until the index has loaded, the save is
kept exactly as it was and isn't rewritten, so a page closed early or a failed fetch loses
nothing; it is checked again next time.

## The render store

Rendered levels are not kept in git. Each full render is published as a GitHub release,
`renders-<version>`, holding `renders.tar.gz` and `renders-manifest.json` (every file with its
size and SHA-256). `render/render-version.json` pins the version the site uses; the deploy
fetches exactly that version and checks every file, so the same commit always deploys the same
images.

## Workflows

- **Render levels** (`.github/workflows/render.yml`, run by hand): starts from the pinned store,
  re-renders only what changed (per theme and mode, in parallel), validates everything,
  publishes a new store version and opens a pull request pinning it. Inputs: the `themes`, the
  `quality`, `levels` (only these ids, for a quick run), `private-store` (off renders as a fork
  would) and `publish`. Publishing refuses a store holding anything but images and JSON, and
  runs the site check first. GitHub's hosted runners render on the CPU, at several minutes a
  level; give the `runner` input a self-hosted GPU runner's label for full renders, or render
  locally on a GPU and publish with `pnpm render:publish`.
- **CI** (`ci.yml`): every pull request renders the fixed sample of ten levels in
  `scenegen/sample.ts` (all five themes, all tiers, both modes) at low quality (half
  resolution, few samples) in two parallel jobs and validates them, and runs the site check.
- **Deploy** (`deploy.yml`): with the `REALISTIC_LEVELS` repository variable set to `1`, fetches
  the pinned render store and builds with the flag on. Otherwise nothing changes.

## Style frames

Before a theme is mass-rendered, one Easy and one Extremely Hard level are rendered in both
modes at full quality, including an overhead view, and the product owner approves them on the
theme's issue (AD3). `pnpm render:style-frames --theme <theme>` picks the theme's first level
and its first Extremely Hard level with an overhead Perspective view; the **Style frames**
workflow (`style-frames.yml`, run by hand) renders them and opens a pull request with them for
review.
The style frames are in [`docs/images/style-frames/`](../images/style-frames/): Park, City
Street, Beach and Underwater.

## Themes

Each theme's catalogue is in `scenegen/catalogue/`: the kinds of object that carry differences
(with their real sizes, colours, finishes, patterns and detail parts), the backdrop ringed round
the scene, the ground clutter, the skies, the ground and the path.

- **Park** (`park.ts`): a lawn with a gravel path, benches, picnic tables, lamps, trees,
  statues, a coffee cart, blankets and people.
- **City Street** (`city.ts`): a paved square crossed by a road, with street furniture, café
  tables, cabinets, hydrants, bins, planters, shop clutter, covered cars and people, and
  procedural buildings round it that face the square.
- **Beach** (`beach.ts`): sand running down to the sea (`sea` in the catalogue: damp sand,
  surf, open water beyond the scene, never anything standing in it), with beach umbrellas,
  deckchairs, towels, sandcastles, surfboards, lanterns, rocks, driftwood and people.
- **Underwater** (`underwater.ts`): a sandy seabed strewn with rubble, shells and sea grass, with
  brain and branching corals, sea fans, tube sponges, anemones, giant clams, starfish and fish,
  a wreck's cannon, anchor, chests, barrels, crates and pottery, a brass diving helmet, bronze
  statues (an underwater sculpture garden), beacon lamps and divers in wetsuits, masks, fins and
  air tanks. Kelp and reefs ring the scene. The water (`render/blender/underwater.py`, PRD 0003
  AD4) has depth haze (a scattering, absorbing volume from the seabed up to the surface, denser
  in busier scenes), caustics (a sheet under the surface that only shadow rays see, so the sun
  throws a web of light over the seabed and shafts through the water) and suspended particles
  in front of both cameras. Its evening scenes are deep blue, with the beacons lit. There is no
  still water to reflect in, so the theme has no reflection differences (`excludedKinds`).
- **Farm** still uses the Park's models on its own ground until its issue builds them.
