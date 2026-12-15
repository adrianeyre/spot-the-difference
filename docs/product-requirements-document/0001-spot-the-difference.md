# PRD: Spot the Difference (v1)

- **Status:** Approved for build
- **Amended by:** [PRD 0003: Realistic level images](0003-realistic-level-images.md), which replaces the level art (L9), the difficulty ramp (L5, L6) and the Game screen's performance target (N4), and amends N5 and N6.
- **Repository:** https://github.com/adrianeyre/spot-the-difference
- **Live URL:** https://spot-the-difference.adrianeyre.co.uk/
- **Vocabulary:** terms in **bold** are defined in [`GLOSSARY.md`](../../GLOSSARY.md)

## 1. Summary

A free, browser-based "Spot the Difference" game with 200 **levels** that ramp from easy to extremely hard. The player sees two pictures side by side, clicks the places where they differ, and is scored on speed and accuracy. The game is a static single-page app built with React and TypeScript and deployed to GitHub Pages by GitHub Actions.

## 2. Goals

1. 200 procedurally generated levels with a smooth, noticeable difficulty curve across four **tiers**.
2. Reward speed: faster completion earns more points.
3. Punish guessing: every **miss** costs points.
4. Zero running cost and zero backend: static hosting on GitHub Pages.
5. Modern, maintained toolchain: latest stable Node LTS, pnpm, React, TypeScript, and GitHub Actions, kept current automatically.
6. Long-term motivation through collectible, high-quality 3D **badges** shown on a **Progress page**.
7. A sense of adventure: a high-quality 3D **journey map** where every level is a unique **stop**.
8. A calm, inviting first impression: an elegant **Home page** and a short **How to play** introduction.
9. Personal identity: a customisable, high-quality 3D **avatar** that walks the journey map.

## 3. Non-goals (v1)

- Accounts, cloud save, global leaderboards, or any backend.
- Hints.
- Zoom / pan of the level images (rotating a badge in the badge detail view is in scope).
- Secret or hidden badges.
- Installable PWA / offline mode.
- Background music.
- Photographic imagery (scenes are illustrated; see ADR-0001).
- Internationalisation (English only).
- Dark mode (light theme only in v1).
- Free camera rotation on the journey map.

## 4. Target users

Adults who enjoy a relaxing puzzle, on desktop and mobile browsers, who want short sessions (1–5 minutes per level) and a sense of progression. The design is grown-up and calm, never cartoonish. The first levels are deliberately easy so children can play along with an adult.

## 5. Functional requirements

### 5.1 Levels and difficulty

| ID | Requirement |
|----|-------------|
| L1 | There are exactly 200 levels, numbered 1–200. |
| L2 | Levels are grouped into four tiers of 50: **Easy** (1–50), **Medium** (51–100), **Hard** (101–150), **Extremely Hard** (151–200). |
| L3 | Every level is generated deterministically from its level number: the same level always produces the same **scene** and **differences** (ADR-0003). |
| L4 | Difficulty ramps smoothly within and across tiers along four dimensions: (a) number of differences, (b) size of each difference, (c) subtlety of the difference type, (d) scene clutter (object count). |
| L5 | Indicative ramp (tunable constants, not hard limits): differences 3 → 10; smallest difference size from ~12% → ~1.5% of image width; clutter from ~24 → ~130 objects (people, animals and things); the view widens from a close-up to a busy wide shot. In the hardest levels only the slightest thing differs. |
| L6 | Difference types, introduced progressively from blatant to subtle: object removed/added, object swapped, large colour change, size change, position shift, rotation, small colour/brightness shift, fine detail change. |
| L7 | Every colour difference must also change relative luminance by a minimum delta so it is detectable without hue discrimination (colour-blind safe). |
| L8 | Every difference respects a minimum size (L5) and stays mostly visible (never hidden behind nearer objects). Its hit area is never smaller than 24 CSS px, so even the tiniest difference is tappable on a phone in Extremely Hard. |
| L9 | Scenes rotate across 5 naturalistic outdoor **themes** (Park, City Street, Beach, Farm, Underwater), chosen from the level number. Scenes are detailed illustrations with perspective (nearer things are bigger), shading, and plenty of people and animals. |
| L10 | Differences must not overlap each other's hit areas. |

### 5.2 Board layout and interaction

| ID | Requirement |
|----|-------------|
| B1 | The **Original image** and **Altered image** are displayed side by side (Original left, Altered right) when the viewport is landscape / wider than tall. |
| B2 | On portrait viewports the images stack vertically: Original on top, Altered below. |
| B3 | Both images render at identical size and aspect ratio and scale responsively with the viewport. |
| B4 | The player may click/tap on **either** image. A click is evaluated in shared, resolution-independent image coordinates, so the same point on either image is equivalent. |
| B5 | A **find** draws a persistent circle around the difference **on the Altered image only**. The Original image is never circled. |
| B6 | A find shows a floating "+N" points indicator. |
| B7 | A **miss** shows a transient ✗ at the clicked location **on whichever image was clicked**, plus a floating "−N" indicator; both fade within ~1 s. |
| B8 | A click within the hit area of an already-found difference is ignored: no points, no penalty, no feedback beyond optional subtle acknowledgement. |
| B9 | **Hit area** = the difference's bounds plus a margin of ~2% of image width, never smaller than ~24 CSS px in either dimension at the rendered size. |
| B10 | A HUD shows: level number, tier, differences found / total, elapsed time, and running level score. |
| B11 | The level completes automatically when all differences are found. |
| B12 | The player can pause, restart the level, or quit to level select at any time. |

### 5.3 Timing

| ID | Requirement |
|----|-------------|
| T1 | The timer starts when the level's images first become visible. |
| T2 | The timer pauses when the pause menu is open or the browser tab is hidden. |
| T3 | While paused, both images are blurred/hidden so they cannot be studied off the clock. |
| T4 | There is no time limit and no fail state; time affects only the time bonus. |

### 5.4 Scoring

All values are tunable constants defined in one place.

| ID | Requirement |
|----|-------------|
| S1 | Each find awards **100** points. |
| S2 | Each miss deducts **50** points. |
| S3 | On completion a **time bonus** is added: `maxBonus × max(0, 1 − elapsed / parTime)`, with `maxBonus = 1000`. |
| S4 | **Par time** is set per tier and increases with tier (indicative: Easy 60 s, Medium 90 s, Hard 120 s, Extremely Hard 180 s). |
| S5 | **Level score** = finds × 100 + time bonus − misses × 50, floored at 0. The running score shown during play is also floored at 0. |
| S6 | Maximum possible level score = differences × 100 + 1000. |
| S7 | **Stars**: 1 star for completion; 2 stars at ≥ 60% of max; 3 stars at ≥ 85% of max. |
| S8 | **Best score** per level is the highest level score achieved; replays only replace it if higher. Stars follow the best score. |
| S9 | **Total score** = sum of best scores across all levels; shown on the home and level-select screens. |

### 5.5 Progression and persistence

| ID | Requirement |
|----|-------------|
| P1 | Level 1 is unlocked initially. Completing level N unlocks level N+1. |
| P2 | Completed levels can be replayed at any time. |
| P3 | Progress (unlocked levels, best score and stars per level, earned badges with dates, lifetime stats counters, mute setting, How-to-play-seen flag, avatar configuration) is stored in the browser's `localStorage` only (ADR-0002). |
| P4 | Saved data records the **generator version** it was produced against (ADR-0003). If the stored version differs from the current one, best scores for affected levels are handled per the migration rule in ADR-0003. |
| P5 | Settings include a "Reset progress" action with confirmation. |
| P6 | The app must work correctly when `localStorage` is unavailable (private mode, blocked storage): play is possible, progress just isn't saved, and the player is told so. |

### 5.6 Screens

1. **Home**: fun, inviting entry point (see 5.11).
2. **Journey map**: the level-select hub, a 3D map of all 200 stops (see 5.10). Replaces a Level Select grid.
3. **Level list**: accessible list alternative to the journey map with identical lock/play rules (see JM10).
4. **Game**: board + HUD + pause/restart/quit.
5. **Level Complete**: score breakdown (finds, misses, time, time bonus, total), stars, new-best indicator, any newly earned badges (see BG9), Next / Replay / Map. On wide screens it spreads across the width (avatar, stars and actions beside the score and badges) so it fits on one screen.
6. **Progress**: stats summary strip and the full badge collection (see 5.8, 5.9).
7. **Hero selection**: choose an avatar theme before first play (see AV4).
8. **Avatar editor**: customise the avatar (see 5.13).
9. **Settings**: mute toggle, show How to play again, reset progress, about/credits (including third-party asset licences).
10. **How to play** overlay: shown on first play, after hero selection (see 5.12).

### 5.7 Audio

| ID | Requirement |
|----|-------------|
| A1 | Short sound effects for find, miss, level complete, and badge earned. No background music. |
| A2 | A mute toggle, persisted across sessions. |

### 5.8 Badges

A **badge** is a collectible award for reaching a milestone. All badges are always visible; ones the player hasn't earned are shown **locked**.

| ID | Requirement |
|----|-------------|
| BG1 | v1 ships ~24 badges in five groups (criteria are tunable constants defined in one place): |
|     | **Tier completion** (4): complete every level in Easy / Medium / Hard / Extremely Hard. |
|     | **Tier mastery** (4): 3 stars on every level in a tier. |
|     | **Milestones** (6): complete 1, 10, 25, 50, 100, 200 levels. |
|     | **Skill** (6): first **perfect level** (zero misses); 10 perfect levels; complete a level in under 25% of par time; a perfect Extremely Hard level; 3 stars on 5 consecutive levels; zero misses across 10 consecutive level completions. |
|     | **Score** (4): total score of 10k, 50k, 150k, 300k. |
| BG2 | Each badge has a **badge material** reflecting difficulty: **Bronze** (Easy-tier and early milestones), **Silver** (Medium), **Gold** (Hard), **Platinum** (Extremely Hard and top achievements). |
| BG3 | Badges are genuinely 3D-rendered medallions (extruded shape, metallic material, environment lighting, embossed emblem) and look high-quality and professional, crisp on high-DPI screens (ADR-0006). |
| BG4 | **Earned** badges render in full colour. **Locked** badges render greyscale and dimmed (reduced opacity/brightness). |
| BG5 | Every badge, locked or earned, shows its name and how to earn it. Locked badges with measurable progress show a progress bar and count (e.g. "34 / 50 levels"). |
| BG6 | Once earned, a badge is **permanent** and stored with its earned date. Badges are never revoked, including when a best score is invalidated by a generator change (ADR-0003). |
| BG7 | Badge criteria are evaluated after each level completion (and once on load, to backfill any badge whose criteria are already met). |
| BG8 | Tapping a badge opens a **badge detail view**: earned badges show an interactive 3D medallion the player can rotate/tilt, plus the earned date; locked badges show a large greyscale still with criteria and progress. |
| BG9 | Newly earned badges are revealed on the Level Complete screen with a short animation and sound (a static reveal under `prefers-reduced-motion`). |
| BG10 | Badges earned but not yet viewed show a "new" indicator on the Progress page (and a dot on the Home screen's Progress entry) until seen. |
| BG11 | If WebGL is unavailable, badges fall back to a flat 2D rendering of the same emblem and material colour, still respecting BG4. |

### 5.9 Progress page

| ID | Requirement |
|----|-------------|
| PG1 | Top: a stats summary strip showing total score, levels completed (x / 200), total stars (x / 600), per-tier completion, accuracy (finds ÷ total clicks, as %), and total play time. |
| PG2 | Below: the full badge grid, grouped by badge group, showing every badge (earned and locked) per 5.8. |
| PG3 | Accuracy and total play time come from lifetime counters (total finds, total misses, total active play time) accumulated across all attempts, including abandoned ones. |
| PG4 | The badge images render lazily on first need (Progress page, badge detail view, badge reveal), showing placeholders meanwhile; the Game screen never depends on 3D code (ADR-0006). |
| PG5 | The badge grid is keyboard navigable and each badge has an accessible name stating badge name, earned/locked state, and progress (WCAG 2.2 AA per N1). |

### 5.10 Journey map

The **journey map** is a 3D world containing one winding **path** that links all 200 **stops**, one per level.

| ID | Requirement |
|----|-------------|
| JM1 | The map has four **regions**, one per tier, in path order: Easy = meadows & villages, Medium = forest & rivers, Hard = mountains, Extremely Hard = volcanic / frozen wastes. |
| JM2 | Every stop is a unique, high-quality 3D **landmark** (e.g. castle, lighthouse, windmill, pagoda, temple, wizard tower, stone bridge, volcano forge, ice palace, observatory). No two stops look the same. |
| JM3 | Landmarks are generated in code from ~25 **landmark archetypes** with deterministic, seeded variation (proportions, materials, roof styles, flags, props); each region uses archetypes that suit its biome (ADR-0007). |
| JM4 | Scenery (trees, rocks, water, props) uses CC0-licensed glTF assets, compressed (Draco/Meshopt) and instanced; licences are credited in Settings (ADR-0007). |
| JM5 | The visual standard is high-resolution, polished and professional: physically based materials, soft shadows, environment lighting, rendered at device pixel ratio (capped for performance). |
| JM6 | Camera: tilted, fixed-angle; the player can pan and zoom anywhere on the whole map (drag / pinch / scroll wheel; arrow keys and +/− on keyboard). No free rotation. Movement is clamped to the map bounds. |
| JM7 | The map opens centred on the **current stop** (highest unlocked level). A "Jump to current level" control re-centres it. |
| JM8 | Stop states: **completed** stops render in full colour with their star count; the **current** stop is highlighted with a marker; **locked** stops are visible but desaturated with a padlock. |
| JM9 | Tapping a completed or current stop opens a stop card (level number, tier, landmark name, best score, stars, Play). Tapping a locked stop shows "Complete level N to unlock" and offers no Play action. Only the current level and completed levels can be played. |
| JM10 | A toggle switches to the accessible **level list** (keyboard and screen-reader friendly) with the same lock/play rules. It is the automatic fallback when WebGL is unavailable. |
| JM11 | On returning to the map after completing a level, the player's **avatar** walks along the path to the newly unlocked stop (camera follows, companion pet follows the avatar), the stop lights up, and the avatar cheers on arrival. The avatar idles at the current stop otherwise. Under `prefers-reduced-motion` the avatar appears at the new stop with no walk. |
| JM12 | Performance: ≥ 60 fps on desktop and ≥ 30 fps on a mid-range phone, using instancing, LOD, render-on-demand and automatic quality reduction on weak devices. |

### 5.11 Home page and visual design

| ID | Requirement |
|----|-------------|
| H1 | The Home page looks calm and inviting: a live 3D hero scene, a slow camera drift over the journey map with gently animated scenery and warm natural lighting, behind the logo and main actions. |
| H2 | A CSS/SVG gradient scene is shown immediately; the 3D hero fades in once ready, so the page is never blank. Under `prefers-reduced-motion` the camera is static. |
| H3 | Logo: an elegant, code-built "Spot the Difference" wordmark shown twice, one copy with a single small difference; tapping the difference triggers a small, understated celebration (unscored). |
| H4 | The player's avatar appears in the hero scene, waving. First visit: a large **Play** button. Returning player: a large **Continue: Level N** button with that level's landmark, plus a small stats line (total score, total stars, latest badge). |
| H5 | Secondary actions: Map, Progress (with a "new" dot per BG10), Avatar, Settings. |
| H6 | Visual language applied across all non-board screens via shared design tokens: a calm, adult palette (warm paper, deep ink, one deep accent, muted brass for stars); a refined serif display face with a clean sans for body (self-hosted via Fontsource; exact faces are listed in Settings › Credits); restrained buttons with a subtle press micro-interaction; gentle fades rather than bounces, all disabled under `prefers-reduced-motion`. |
| H7 | Light theme only in v1; all text and controls meet WCAG 2.2 AA contrast. |

### 5.12 How to play

| ID | Requirement |
|----|-------------|
| HP1 | On first entry to level 1 (after hero selection, AV4), a skippable 3-card **How to play** overlay explains: find the differences; tap either picture (circles appear on the right-hand picture); be quick and avoid wrong taps. |
| HP2 | The timer does not run while the overlay is open. |
| HP3 | The overlay is shown once (remembered per P3) and can be replayed from Settings. |

### 5.13 Avatar

| ID | Requirement |
|----|-------------|
| AV1 | Each player has one 3D **avatar**: a high-resolution, professional-looking, stylised (slightly chibi) rigged character with idle, walk, cheer and wave animations. |
| AV2 | There are **216 avatar options** across 12 **avatar categories**: avatar theme (12: Wizard, Knight, Pirate, Explorer, Ninja, Astronaut, Viking, Royal, Ranger, Scientist, Samurai, Detective), hair style (30), hair colour (20), skin tone (12), eye colour (10), face expression (12), facial hair (15), headwear (25), accessory (30), outfit palette (20), body shape/height (6), companion pet (24). |
| AV3 | About 150 options are available from the start, including all 12 avatar themes; about 50 are **earned options** unlocked by level or badge milestones (e.g. Platinum crown for completing Extremely Hard). Not-yet-earned options are visible, greyscale, and state how to earn them. |
| AV4 | Before playing any level for the first time, the player must complete **hero selection**: a "Choose your hero" screen showing the 12 avatar themes as rotatable, idling 3D previews. Only the theme is required. Each hero is dressed for its theme: the theme's outfit colours and headwear and accessories that suit it (free options only); the other categories are randomised from free options. A "Customise more" action opens the avatar editor. First-play order: Play → hero selection → How to play → level 1. Home can be browsed before choosing. The theme can be changed later in the editor. |
| AV5 | The **avatar editor** offers: live rotatable 3D preview, one tab per category, named colour swatches, Randomise (free/earned options only), Undo, and Save. Leaving with unsaved changes asks for confirmation. Every option button shows its item rendered in 3D (on the avatar as currently edited, or on its own for headwear, accessories and companions). On wide screens the editor uses the full width and fits one screen, with the option grid scrolling inside its panel. |
| AV6 | The editor is reachable from Home and the journey map, and is keyboard and screen-reader accessible (every option has an accessible name; WCAG 2.2 AA per N1). |
| AV7 | The avatar appears on the journey map (JM11), in the Home hero (waving, H4), and on the Level Complete screen (cheering). It never appears on the Game screen. |
| AV8 | The companion pet, when chosen, follows the avatar on the map and appears beside it elsewhere. |
| AV9 | Avatar configuration is stored as stable option IDs with a schema version (P3); unknown or removed IDs fall back to defaults without error. |
| AV10 | Avatar assets load lazily (never on the Game screen); base character + animations + parts visible in the editor ≤ ~4 MB compressed, with individual parts loaded on demand. The avatar must not push the map below JM12 frame rates. |
| AV11 | Without WebGL, the avatar is shown as a flat 2D portrait in its theme colours; hero selection shows 2D theme portraits; the editor degrades to a list of options without the 3D preview. |

## 6. Non-functional requirements

| ID | Requirement |
|----|-------------|
| N1 | **Accessibility**: all non-board UI (menus, level list, results, settings, HUD; the journey map via its level-list alternative) meets WCAG 2.2 AA, including keyboard navigation, focus visibility, contrast, and `prefers-reduced-motion` support. The board itself is inherently visual and is out of scope for full AA, but follows L7 and L8. |
| N2 | **Responsiveness**: playable on viewports from 360 px wide (phone) to large desktop, in both orientations. |
| N3 | **Browsers**: latest two versions of Chrome, Edge, Firefox, Safari (desktop and iOS), Chrome Android. |
| N4 | **Performance**: level generation + first render < 200 ms on a mid-range phone; Home page first contentful paint < 1.5 s on a mid-range phone (3D hero loads after); journey map frame rates per JM12. |
| N5 | **Determinism**: a given level number + generator version always yields byte-identical scene data (verified by snapshot tests). |
| N6 | **Hosting**: static assets only, served from the root of the custom domain `spot-the-difference.adrianeyre.co.uk` on GitHub Pages (ADR-0004). |

## 7. Technical constraints

- **Runtime/tooling**: Node.js latest LTS (26.x at time of writing), pnpm (latest, via Corepack), TypeScript (latest, strict mode), React (latest, 19.x), Vite (latest). See ADR-0004 and ADR-0005.
- **3D**: three.js (latest) and React Three Fiber (latest) for badges, the journey map and the Home hero. Never required by the Game screen (ADR-0006, ADR-0007).
- **Assets**: CC0 glTF scenery, Draco/Meshopt-compressed (ADR-0007). Rigged modular glTF avatar with KTX2 textures and Meshopt meshes (ADR-0008). Fonts self-hosted via Fontsource.
- **Testing**: Vitest (unit, incl. generator snapshots and scoring), Playwright (end-to-end), ESLint + Prettier.
- **CI/CD**: GitHub Actions using the latest major versions of official actions. Pull requests must pass lint, type-check, unit tests, e2e tests and build. Deployment to GitHub Pages via `actions/upload-pages-artifact` + `actions/deploy-pages` runs only on `main`.
- **Dependency freshness**: Dependabot for npm packages and GitHub Actions.

## 8. Success criteria / acceptance

1. All 200 levels are reachable, generate without error, and pass generator invariants (difference count in range, minimum size, non-overlapping hit areas, luminance delta for colour changes).
2. Clicking a difference on either image circles it on the Altered image only.
3. Misses deduct points and show feedback on the clicked image.
4. Finishing the same level faster yields a higher score, all else equal.
5. Progress survives a page reload.
6. The Progress page shows every badge; earned badges are full-colour 3D, locked badges are greyscale and dimmed with criteria and progress visible.
7. Earning a badge's criteria during play reveals it on the Level Complete screen, and it remains earned after a reload.
8. The journey map shows all 200 stops as unique landmarks; the player can pan/zoom across the whole map but can only start the current level or completed levels.
9. The accessible level list offers the same lock/play rules and is used automatically without WebGL.
10. The Home page renders instantly with a fallback scene, then the 3D hero; first-time and returning players see Play vs Continue respectively.
11. First-time players must choose an avatar theme, then see How to play, before level 1.
12. The avatar editor offers 200 options across 12 categories; saved choices persist across reloads, and the avatar walks to the next stop after a level is completed.
13. Merging to `main` publishes the game to https://spot-the-difference.adrianeyre.co.uk/ with no manual steps.

## 9. Future considerations (post-v1)

Synchronised zoom/pan, PWA/offline, dark mode, daily challenge, global leaderboard (would require a backend and supersede ADR-0002), additional themes.

### Amendment (December 2026)

After the first build the owner found the look too childish. The game is now aimed at adults (section 4), with easy early levels so children can play along. H1, H3 and H6 move to a calm, adult visual language. L5, L8 and L9 move to dense, naturalistic scenes with perspective, people and animals, and tiny differences at the hardest levels. The theme list changes from Garden/Kitchen/Underwater/City Street/Space to Park/City Street/Beach/Farm/Underwater. ADR-0001 is updated to match.

### Amendment (December 2026): hints

The owner asked for hints in v1. The player has **10 hints for the whole game**, not per level. They're kept in the save and restored by Reset progress. Using one (the Hint button in the HUD, or the H key) rings an unfound difference on both images until the player taps it. The find still has to be made, and it scores normally. Only one hint shows at a time. The button shows how many hints are left and is disabled when none are left.

### Amendment (December 2026): Perspective mode

The game gains a second **mode**, **Perspective mode**, in which the Altered image shows the same scene from a different camera angle. It is specified in [PRD 0002](0002-perspective-mode.md). Everything in this document now describes **Classic mode**, and each level, best score, star and total score belongs to one mode. B4's shared-coordinate rule applies to Classic only. ADR-0003 is amended and ADR-0014 is added.

### Amendment (December 2026): custom domain

The site moves from `https://adrianeyre.github.io/spot-the-difference/` to the root of `https://spot-the-difference.adrianeyre.co.uk/` (N6, ADR-0004, ADR-0011). Because `localStorage` belongs to the browser origin, progress saved at the old address does not carry over (ADR-0002).

## 10. Architectural decisions

- [ADR-0001](../architectural-decision-record/0001-procedurally-generated-svg-levels.md): procedurally generated SVG levels
- [ADR-0002](../architectural-decision-record/0002-client-only-no-backend.md): client-only app, no backend; progress stored in `localStorage`
- [ADR-0003](../architectural-decision-record/0003-deterministic-seeded-generation-with-versioning.md): deterministic seeded generation with generator versioning
- [ADR-0004](../architectural-decision-record/0004-static-spa-on-github-pages.md): static Vite + React SPA on GitHub Pages via GitHub Actions
- [ADR-0005](../architectural-decision-record/0005-toolchain-and-version-policy.md): toolchain and version policy
- [ADR-0006](../architectural-decision-record/0006-code-modelled-3d-badges-rendered-to-images.md): badges are code-modelled 3D (three.js), rendered once to cached high-resolution images; Game screen never depends on 3D code
- [ADR-0007](../architectural-decision-record/0007-journey-map-generated-landmarks-cc0-scenery.md): 3D journey map with code-generated landmarks and CC0 glTF scenery
- [ADR-0008](../architectural-decision-record/0008-modular-rigged-gltf-avatar.md): avatar is a rigged modular glTF character with socketed parts and tinted materials
- [ADR-0014](../architectural-decision-record/0014-perspective-mode-by-2-5d-reprojection.md): Perspective mode re-projects the 2D SVG scene from a shifted camera (2.5D)
