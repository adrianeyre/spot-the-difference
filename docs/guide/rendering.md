# Rendering level images

Realistic levels (PRD 0003) are pre-rendered offline from 3D scenes (ADR-0015). This page covers
the pipeline: scene descriptions, assets, rendering, validation, the render store and the
workflows. The game itself only ever downloads the finished images and a JSON file per level.

The work is behind a build-time flag. With `VITE_REALISTIC_LEVELS` unset, the game draws
every level as SVG, and leaves out the illustrations of levels. With `VITE_REALISTIC_LEVELS=1`, every level the render
store holds is played from its renders; the rest still use SVG.

A level the store holds whose data or images can't be loaded (a dropped connection, say) shows
"Couldn't load this level" with a Try again button. It never falls back to the SVG level of the
same number, whose different scene would drop the player's best score.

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
   difference 15% → 1.5% of the width, about 1.15% smaller at each level, background
   busyness), the difference kinds per tier (DR3) and the views each kind can be seen from
   (DR4), and the Perspective view ladder (`VIEW_LADDER`: Easy a 15–30° turn at the same
   height; Medium a 30–60° turn or a high three-quarter view; Hard a 90° side view or a steep
   60–75° high angle, with directly overhead first appearing; Extremely Hard mostly overhead or
   from behind, 120–180°, a little above the Original's height). The Original camera is always
   straight on, and Classic levels use it for both images. A Perspective level's move on the ladder is seeded by the level alone, so a
   recomposed level keeps it: a view from behind, where fewer objects show in both pictures,
   needs more compositions than one from overhead, but keeps its share of the ladder.
   `pnpm scenegen:ramp` lists what they give, level by level for both modes: differences,
   objects, smallest difference, busyness, spacing, the kinds allowed and the kinds each level
   introduces. Each new kind first appears at the first or second level of its tier, at full
   strength (its easy form), and grows subtler towards level 200.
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
  pixels: at least 120 measured pixels change, in linear luminance or in perceived lightness
  (a reflection gone from a dark puddle barely moves linear luminance, though anyone can see
  it);
- nothing else differs between the two images (V6). Three checks look for that:
  - **object by object:** every object no difference declares is built exactly the same in both
    scenes: its geometry, placement, materials, lights, modifiers and ray visibility. Anything
    seeded from what a difference changes, or random, would show here. Everything the renderer
    builds is seeded from the scene, never from what a difference changes: a person whose top
    changes colour keeps the same hair, sleeves and shoes;
  - **object-ID passes:** from the same camera, the two scenes' passes may differ only where a
    difference's object is;
  - **pixels:** the beauty renders, compared from the same camera at the same size and samples
    (in Perspective mode, both scenes rendered again from each view), may visibly change only
    near a difference (its object, the shadow, reflection or light it is judged by, and the
    neighbourhood where it shades or lights the scene) or in a change connected to one (a long
    shadow, light spilling across the ground). No more than 119 other pixels may change, fewer
    than a difference needs to be seen at all. Lighting noise shows here: a lamp a light
    difference switches off keeps its light, reaching nothing, so Cycles samples the same
    lights in both scenes and the noise in every other lamp's pool matches. Set
    `RENDER_STRAY_MAP=1` to have the renderer write `stray-original.png` and
    `stray-altered.png` beside a level's renders (explained changes green, stray ones red);
- each image is 1600×1200 and at most 250 KB, and each placeholder at most 20 KB (LI2).

The hit areas are checked as the game uses them (`src/game/hitTest.ts`): each difference's
exported outline plus the 24 CSS px square about its hit rectangle's centre on the smallest
(320 px) board. A shadow, reflection or lamp-light difference's outline takes in the pixels its
change reaches round the object; a pattern (texture) difference's outline is the object alone,
since a pattern only changes on the object, and its neighbourhood may hold other differences'
changes.

A composition that fails any of these, including an image that won't encode within 250 KB, is
recomposed from the next seed. A level the store already holds is checked again before it is
reused (`scripts/render/check-store.mjs`: its images, placeholders, visibility, sizes and hit
areas, as the level's JSON and files hold them), and is re-rendered if it fails; the site check
runs the same check over every level the built site ships. `pnpm render:check-store [store]`
runs it on its own.

## Commands

| Command | What it does |
| --- | --- |
| `pnpm scenegen [ids…]` | Write scene descriptions to `render/out/scenes/` (all 400 by default) |
| `pnpm scenegen:ramp` | List the difficulty ramp's parameters for every level (`--mode classic\|perspective`, `--csv`) |
| `pnpm scenegen:snapshot` | Rewrite the scene snapshot. Bump `GENERATOR_VERSION` (`src/realistic/version.ts`) first. |
| `pnpm render:assets` | Download and prepare the CC0 assets in the manifest (Poly Haven) into `render/assets/cc0/` |
| `pnpm render:check-assets` | Fail naming any asset a scene uses that the manifest lacks, or any CC0 file that's missing or changed |
| `pnpm render:levels [ids…]` | Render, validate and encode levels into `public/renders/`. Options: `--sample`, `--theme park`, `--mode classic`, `--quality full\|low`, `--store dir`, `--force`, `--shard i/n` (every n-th level from the i-th, for parallel jobs). Only levels whose render key changed are re-rendered. With `--plan`, renders nothing: lists which levels the store would reuse and which it would re-render, and why. |
| `pnpm render:check-store [store]` | Validate every level a render store holds as it will ship (default `public/renders`) |
| `pnpm render:publish <version>` | Pack `public/renders/` as a render store version and pin it |
| `pnpm render:fetch` | Fetch the pinned render store version into `public/renders/`, checking every file. The repository is private, so it needs a token: `GH_TOKEN` or `GITHUB_TOKEN`, else your `gh` login. A pinned version that can't be fetched, or fails the check, is an error. |
| `pnpm render:style-frames --theme park` | Render a theme's style frames and copy them, with a page, to `docs/images/style-frames/<theme>/` (`--recompose n`: how many recompositions a level may take, as for `render:levels`) |
| `pnpm site-check` | After a build: every shipped level passes validation, no model, scene or sky files in `dist/`, and the site under 1 GB: as built, projected to all 400 levels from the rendered ones' average, and at worst (all 800 images in both formats at the 250 KB cap, about 430 MB) |

Rendering needs [Blender](https://www.blender.org/download/) 5.3 (`$BLENDER`, the macOS app or
`blender` on the `PATH`). On a Mac with Apple silicon it renders on the GPU (Metal); set
`RENDER_CPU=1` to force the CPU, as CI does. A Blender run that dies (the GPU out of memory, or
killed by a signal, as happens when several renders share one machine) is retried in place, up
to `BLENDER_TRIES` times in all (default 3), so the level's recompose sequence carries on.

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
  sandcastles, surfboards, beach balls, the City's buildings, the sea, the Farm's animals,
  bales, tractor, yard kit and buildings, and Underwater's reef life, anchor, diving helmet,
  beacons, divers' gear and the water itself) are made by the renderer's own code
  (`render/blender/procedural.py`, `farm.py`, `underwater.py`, `people.py`). No CC0 library has
  realistic farm animals, so cows, sheep, pigs and hens are built from overlapping primitives
  fused into one smooth surface by a voxel remesh, then coated by region. People are built on
  Blender Studio's CC0 human base meshes (`bs:human-base-meshes`), posed with an automatic rig.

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
- `pnpm render:check-releases` inspects what the repository's releases actually publish: it
  downloads each render store release and lists its tarball and manifest (renders only), checks
  that the game's releases attach no files, and checks every release tag's source tree (GitHub's
  source archives) for private-store files. With the store checked out it matches the store's
  files by content wherever they sit. The render workflow runs it on the release it publishes;
  `--tag <tag>` checks one release.
- `render-levels.mjs` hands Blender a manifest holding only the assets the scene description
  lists in its `assets` (`declaredManifest`), and Blender refuses an asset with no entry, so a
  level's credits (made from that list) can't leave out an asset its images use.
- Settings → About & credits → **Level images** lists `renders/credits.json`, which
  `render-levels.mjs` writes from the manifest for every asset the store's levels use
  (`storeCredits` in `store.mjs`). The e2e fixture store's credits are written the same way, and
  `e2e/rendered.spec.ts` checks Settings lists every asset of every shipped level.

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
- **Illustrations.** The Home showcase, How to play cards and Page not found show the same images
  and hit areas (LI8): see [Showcase demos](showcase.md). With the flag off they are left out.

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
badges are never touched. Opening a level checks it again, and retries the whole check if the
index couldn't be fetched when the page loaded.

Saves are only checked on load when the version differs, so once realistic levels are live, bump
the version for a recomposed level too (a new attempt in `scenegen/attempts.json`), although the
snapshot test accepts one without a bump.

**The switch from SVG levels** (PRD 0003 RO2) is the one exception. A save checked against the SVG
levels (generator version 1, `LAST_SVG_GENERATOR_VERSION`) that loads in a build with realistic
levels keeps every unlock, best score, star and badge by level number: each kept result is
rebound to its rendered level's fingerprint, so from then on later scene changes drop it as above
(`keepThroughSwitch` in `src/persistence/schema.ts`). Until the index has loaded, the save is
kept exactly as it was and isn't rewritten, so a page closed early or a failed fetch loses
nothing; it is checked again when a level is opened, or next time. The same holds the other way
round: if the switch is rolled back (`REALISTIC_LEVELS` turned off), a save that already crossed
it keeps its results on the SVG levels, and again when the switch is made for good.

## The render store

Rendered levels are not kept in git. Each full render is published as a GitHub release,
`renders-<version>`, holding `renders.tar.gz` and `renders-manifest.json` (every file with its
size and SHA-256). `render/render-version.json` pins the version the site uses, with the hash of
its manifest; the deploy fetches exactly that version and checks every file, so the same commit
always deploys the same images.

Each level in the store records its render key: a hash of its scene description (which covers
its recorded attempt, but not `GENERATOR_VERSION` or the fingerprint), the SHA-256 of every
asset it uses, the render settings (the renderer's Python code and the encoder) and the quality.
A render starts from the pinned store and re-renders only levels whose key changed; the rest are
reused as they are. `pnpm render:levels --plan` (with the same ids, `--theme` and `--quality`)
lists which levels a render would re-render and why, without running Blender.

A render always starts from the pinned version: if it can't be fetched, or fails its check,
`pnpm render:fetch` fails rather than let the render carry on without it, which would re-render
every level and publish a store missing the ones it didn't render. To render from nothing, set
`version` in `render/render-version.json` to `null`.

To publish a render made locally (on a GPU, say) instead of by the workflow:

```sh
pnpm render:fetch                       # start from the pinned version
pnpm render:levels --theme park         # re-renders only what changed
pnpm render:publish 20261216-local1     # packs into render/out/publish/ and pins the version
gh release create renders-20261216-local1 render/out/publish/* --prerelease \
  --title "Level renders 20261216-local1"
```

then commit `render/render-version.json`, `scenegen/attempts.json` and `scenegen/snapshot.json`.

## Workflows

- **Render levels** (`.github/workflows/render.yml`, run by hand, from any branch): starts from
  the pinned store, lists in the run's summary which levels it will reuse and which it will
  re-render (and why), re-renders only what changed, validates everything, publishes a new store
  version and pins it on a `renders/<version>` branch, with a pull request into the branch it
  ran from. Inputs: the `themes`, the `quality`, `levels` (only these ids, for a quick run),
  `runner`, `shards`, `recompose`, `allow-failures`, `private-store` (off renders as a fork
  would) and `publish`. Each theme and mode is split into `shards` jobs side by side (10 by default), and
  a level whose composition fails validation is recomposed up to `recompose` times (30 by
  default: an Extremely Hard level can need over a dozen). A level that still isn't valid fails
  the run, and nothing is published, unless `allow-failures` is on: then the valid levels are
  published, the run's summary lists the ones left out, and the game plays those as before. A
  level that fails is always taken out of the store, never published with images of an earlier
  scene. Publishing refuses a store holding anything but images and JSON, and runs the site
  check first.
  - **Runners.** GitHub's hosted runners render on the CPU: about two minutes a level at low
    quality and about 15 at full quality. At full quality each composition is first rendered
    at low quality and checked, so one that fails is recomposed for about three minutes
    rather than a full render (Park's first run: 4 levels a job, about 80 minutes, a Hard
    level recomposed three times among them). Sharding keeps each job well inside the hosted runners' 6-hour limit, so
    no self-hosted runner is needed; raise `shards` if a job comes close. A self-hosted GPU
    runner (give its label as `runner`, with `shards: 1`) or a local GPU render published by
    hand (above) is much faster when one is to hand.
  - **The pull request.** The pin (`render/render-version.json` and the recomposed levels'
    records) is always kept as the run's `render-pin` artifact. GitHub only lets the workflow
    open the pull request when the repository allows Actions to create pull requests (Settings
    → Actions → General); otherwise the run's summary links to open it. Run from a branch that
    changes workflow files, the pin branch can't be pushed at all (the workflow's token can't
    touch workflows): commit the `render-pin` artifact's files instead. A pull request the
    workflow opens doesn't start CI (GitHub's rule for its token): close and reopen it to run
    the checks.
  - **Merging the shards.** Each job uploads its theme and mode's store folder and records;
    the publish job takes from each only the levels it rendered or reused, leaves out any that
    failed, and takes only the records each job changed (`scripts/render/merge-shards.mjs`).
  - **Recomposed levels.** A level recomposed during the render has its attempt recorded in
    `scenegen/attempts.json` and `scenegen/snapshot.json` on the pin branch. Merge the pin pull
    request before the next render, so that render starts from the same compositions and reuses
    them.
- **CI** (`ci.yml`): every pull request renders the fixed sample of ten levels in
  `scenegen/sample.ts` (all five themes, all tiers, both modes) at low quality (half
  resolution, few samples) in five parallel jobs of two levels and validates them. Every sample
  level's valid composition is recorded in `scenegen/attempts.json`, so it renders first time
  (each job takes about ten minutes). The **Deploy build with the pinned renders** job does what
  the deploy does with realistic levels on, short of deploying: it fetches the pinned version,
  checks every file, builds with the flag on and runs the site check.
- **Deploy** (`deploy.yml`): with the `REALISTIC_LEVELS` repository variable set to `1`, fetches
  the pinned render store and builds with the flag on. Otherwise nothing changes.

## Style frames

Before a theme is mass-rendered, one Easy and one Extremely Hard level are rendered in both
modes at full quality, including an overhead view, and the product owner approves them on the
theme's issue (AD3). `pnpm render:style-frames --theme <theme>` picks the theme's first level,
its first Extremely Hard level with an overhead Perspective view, and its last level (the
busiest scene, about 120 objects); the **Style frames**
workflow (`style-frames.yml`, run by hand) renders them and opens a pull request with them for
review.
The style frames are in [`docs/images/style-frames/`](../images/style-frames/): Park, City
Street, Beach, Farm and Underwater.

## Themes

Each theme's catalogue is in `scenegen/catalogue/`: the kinds of object that carry differences
(with their real sizes, colours, finishes, patterns and detail parts), the backdrop ringed round
the scene, the ground clutter, the skies, the ground and the path.

- **Park** (`park.ts`): a lawn with a gravel path, benches, picnic tables, lamps, trees,
  statues, a coffee cart, blankets and people. The lawn shifts between lush and drier, yellower
  patches (`GROUND_TINT` in `materials.py`), and `treeLine: 2` closes the horizon with a dense
  tree line and a deeper band of bigger trees beyond it. Trees and shrubs keep their seasonal
  colours but are never recoloured as a difference (`recolour: false`): their foliage is thin
  leaf cards over sky and shadow, so a full-quality render measures a recolour at about a fifth
  of its plan. Colour and material changes are planned 1.3 times larger than elsewhere
  (`luminanceMargin`), which also rules out stone-bronze statue swaps (bronze mirrors the sky).
  The coffee cart is always painted: a swap to bare wood measured too faint in most renders.
- **City Street** (`city.ts`): a paved square crossed by a road, with street furniture, café
  tables, cabinets, hydrants, bins, planters, shop clutter, covered cars and people, and
  procedural buildings round it that face the square. A shadow, reflection or lamp-light
  difference is planned with the renderer's whole neighbourhood round its object clear of every
  other difference (`planNeighbourhood`: 1.5 times its size each side, at least 60 viewBox
  units, as `near` in `render_level.py`), not just half its size: the renderer takes every
  visible change there into the hit area, so in the busy Extremely Hard scenes a neighbour's
  change made the two hit areas overlap (L10).
- **Beach** (`beach.ts`): sand running down to the sea (`sea` in the catalogue: damp sand,
  surf, open water beyond the scene, never anything standing in it), with beach umbrellas,
  deckchairs, towels, sandcastles, surfboards, lanterns, rocks, driftwood and people dressed
  for summer (short sleeves or none, shorts or a knee-length skirt). Like the City, it plans the
  renderer's whole neighbourhood round shadows, reflections and lamp light
  (`planNeighbourhood`), and like the Park it plans colour and material changes 1.3 times larger
  (`luminanceMargin`) and never recolours its scrub trees. Lifebuoys, crates and surfboards are
  thin or low, so they count for less than their box (`fill`). At dusk a lit lamp only ever goes
  out (`litLampsOnlyDim`): moving, turning, scaling, swapping or removing one shifts its light on
  pale umbrellas and towels far across the sand, which no difference explains (V6). In Classic
  mode, patterns, shadows and reflections go only on objects big enough in the picture for the
  change to reach the pixels validation needs (`classicMinArea`).
- **Farm** (`farm.ts`): a farmyard on pasture crossed by a muddy track, with cows, sheep, pigs
  and hens, round, stacked and silage bales, tractors, wheelbarrows, troughs, milk churns,
  fences, pumpkins, feed sacks, drums, tyres and farmers, and barns, a farmhouse, silos and
  trees round the yard. It plans as the Beach does (`luminanceMargin`, `planNeighbourhood`,
  `litLampsOnlyDim`, `classicMinArea`), and plans changes on metal larger still
  (`metalMargin`): metal mirrors the grass and sky, so only dark paint is turned to bare steel,
  and a trough, shaded inside, never is. Pigs and crates count for less than their box (`fill`).
- **Underwater** (`underwater.ts`): a sandy seabed strewn with rubble, shells and sea grass, with
  brain and branching corals, sea fans, tube sponges, anemones, giant clams, starfish and fish,
  a wreck's cannon, anchor, chests, barrels, crates and pottery, a brass diving helmet, bronze
  statues (an underwater sculpture garden), beacon lamps and divers in wetsuits, masks, fins and
  air tanks. Kelp and reefs ring the scene. The water (`render/blender/underwater.py`, PRD 0003
  AD4) has depth haze (a scattering, absorbing volume from the seabed up to the surface, denser
  in busier scenes), caustics (a sheet under the surface that only shadow rays see, so the sun
  throws a web of light over the seabed and shafts through the water) and suspended particles
  in front of both cameras. Its evening scenes are deep blue, with the beacons lit. There is no
  still water to reflect in, so the theme has no reflection differences (`excludedKinds`), nor
  lamp-light ones: a beacon put out changes the light on pale things far across the dim seabed,
  which no difference explains (V6), so lit beacons never change at all (`litLampsOnlyDim`). It
  otherwise plans as the Beach does (`luminanceMargin`, `planNeighbourhood`, `classicMinArea`),
  and plans changes on metal larger still (`metalMargin`), since metal mirrors the dark water.
  Divers' wetsuits and sea fans are only recoloured in Classic mode (`recolour: 'classic'`):
  Perspective compares two renders of different sizes, which measured them too faint. Thin or low
  things (branching corals, cannons, logs) count for less than their box (`fill`).
