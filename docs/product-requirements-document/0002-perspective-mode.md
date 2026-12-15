# PRD: Perspective mode

- **Status:** Approved for build
- **Extends:** [PRD 0001: Spot the Difference (v1)](0001-spot-the-difference.md). Everything in PRD 0001 still applies unless this document says otherwise.
- **Amended by:** [PRD 0003: Realistic level images](0003-realistic-level-images.md) (December 2026). Scenes become pre-rendered 3D, so views can be totally different angles: V2, V3, V8, V9, PB6 and the non-goals below are rewritten, and the ramp in V4 follows PRD 0003 §4.3.
- **Vocabulary:** terms in **bold** are defined in [`GLOSSARY.md`](../../GLOSSARY.md)

## 1. Summary

The game gains a second **mode**. **Classic mode** is the game as it is today. In **Perspective mode** ("test your spatial awareness"), the **Altered image** shows the same scene from a different camera angle (**view**). The player still has to find every **difference**, but first has to work out which object in one picture is which in the other. Perspective mode is a separate progression of 200 levels with its own unlocks and scores, unlocked by completing Classic level 10.

## 2. Goals

1. A fresh challenge that tests spatial awareness, not just close comparison, built on the existing scenes and themes.
2. A difficulty curve that adds **view shift** (how far the camera moves) to the four existing dimensions.
3. No new backend and no 3D code on the Game screen (ADR-0002, ADR-0015).

## 3. Non-goals

- ~~A camera that orbits to the side or back of objects, or any rotation past about 40–45° (ADR-0014).~~ Removed by PRD 0003: views now range up to overhead and from behind (V3).
- Moving the Original image's camera.
- A second journey map.
- Free camera control by the player during a level.
- Mixing Perspective levels into the Classic progression.

## 4. Functional requirements

### 4.1 Modes and progression

| ID | Requirement |
|----|-------------|
| M1 | There are two modes, **Classic** and **Perspective**, each a separate progression with its own unlocked levels, **best scores**, **stars** and **total score**. |
| M2 | Perspective mode has exactly 200 levels in the same four **tiers** (Easy 1–50, Medium 51–100, Hard 101–150, Extremely Hard 151–200) and uses the same five **themes**. |
| M3 | Perspective mode unlocks when Classic level 10 is completed. Before then it is visible but locked wherever a mode is chosen, and says "Complete Classic level 10 to unlock". |
| M4 | Within Perspective mode, level 1 is unlocked as soon as the mode is, and completing level N unlocks level N+1 (as P1). |
| M5 | Routes: Classic keeps `#/play/N` and `#/complete/N`, so existing links still work. Perspective uses `#/perspective/play/N` and `#/perspective/complete/N`. A locked Perspective level, or any Perspective route before the mode is unlocked, redirects to the journey map in the same way as a locked Classic level. |

### 4.2 Views and generation

| ID | Requirement |
|----|-------------|
| V1 | The Original image always shows the standard view, as in Classic mode. Only the Altered image's view is shifted. |
| V2 | The shifted view is a second render of the level's 3D scene from another camera (ADR-0015). The camera may orbit the scene at any angle (yaw, 0–180°), rise to any elevation up to directly overhead (pitch, 0–90°), and zoom. Objects are seen from that angle, including their sides, tops and backs. |
| V3 | **View shift** is a fifth difficulty dimension and ramps smoothly (tunable constants, indicative). The Original image is always straight on. **Easy**: a 15–30° turn to the side, same height. **Medium**: a 30–60° turn, or raised to a high three-quarter view. **Hard**: a 90° side view, or a steep 60–75° high angle, with directly overhead (top-down) first appearing here. **Extremely Hard**: directly overhead, or from behind (120–180°), as the common case. |
| V4 | The four Classic dimensions (difference count, size, subtlety, clutter) follow the Classic curve set slightly easier per tier, because the view shift adds difficulty. The exact factors are tunable constants. |
| V5 | Every Perspective level is generated deterministically from its own seed namespace, so Perspective level N is a different scene from Classic level N (ADR-0003). |
| V6 | A difference is a change to the scene, never to the view. Differences may only be placed on objects that are at least 70% visible in **both** views. An object cropped by the frame or hidden behind another in either view never carries a difference. |
| V7 | All Classic invariants apply in each view: minimum difference size (L5), colour differences change luminance (L7), hit areas never overlap within a view (L10) and are never smaller than 24 CSS px (L8, B9). |
| V8 | Both views are renders of one 3D scene, so sky, distant scenery and lighting stay consistent between them. A change in shadows or reflections caused only by the camera is never a difference (V6). |
| V9 | Each **difference kind** declares the views it can be seen from, and the generator only uses a kind where both views can show it (PRD 0003 DR4). |

### 4.3 Board and play

| ID | Requirement |
|----|-------------|
| PB1 | Each difference has a **hit area** in each view. A click on either image is tested against that image's hit areas. This replaces the shared-coordinate rule B4 in Perspective mode only. |
| PB2 | A **find** on either image circles the difference on the Altered image only, at its Altered-view position (B5). |
| PB3 | A **miss** shows ✗ on the image that was clicked (B7). A click inside an already-found difference's hit area in that image is ignored (B8). |
| PB4 | A **hint** rings the difference at its own position in each view. Hints are a single pool of 10 shared by both modes. |
| PB5 | The HUD shows the mode alongside the level number and tier. Pausing blurs both images (T3). |
| PB6 | The Game screen meets PRD 0003's load target: the first image is visible within 1.5 s, and the board is playable within 2.5 s, on a mid-range phone over fast 4G. |

### 4.4 Scoring

| ID | Requirement |
|----|-------------|
| PS1 | Find points, miss penalty, the time bonus formula and star thresholds are the same as Classic (S1–S3, S5–S7). |
| PS2 | **Par time** is 1.5× the Classic par time for the same tier (indicative: Easy 90 s, Medium 135 s, Hard 180 s, Extremely Hard 270 s). |
| PS3 | Best score, stars and total score are kept per mode (S8, S9). |

### 4.5 Screens

| ID | Requirement |
|----|-------------|
| PX1 | **Home**: the main button continues the last-played mode and names it (e.g. "Continue: Perspective 12"). A mode switch beside it changes which mode Continue and the stats line refer to. A locked Perspective option explains how to unlock it (M3). |
| PX2 | **Journey map**: one map for both modes, with a mode switch (segmented control). Switching mode changes stop states, the **current stop**, stars and the avatar's position to that mode's progress. Landmarks are shared. The avatar walks to the new stop after a level in the mode just played (JM11). |
| PX3 | **Level list**: the same mode switch and lock/play rules as the map (JM10). |
| PX4 | **Level Complete**: as in Classic, and **Next** stays in the same mode. |
| PX5 | **Perspective How to play**: on first entry to a Perspective level, a skippable two-card overlay explains: (1) the right-hand picture is the same scene from a different angle; (2) only real changes count, not things the camera hides or crops. It is shown once, can be replayed from Settings, and the timer doesn't run while it is open (HP2, HP3). |
| PX6 | **Progress page**: the stats strip shows levels completed, stars and total score for each mode. Accuracy and play time combine both modes. |
| PX7 | **Settings**: "Reset progress" resets both modes. "Show How to play again" offers both introductions. |
| PX8 | **Showcase**: the Home page's below-the-fold section gains one Perspective tile, and the Perspective How to play cards are illustrated, both built from real Perspective levels with the Stageshow kit (ADR-0013). |

### 4.6 Badges and earned options

| ID | Requirement |
|----|-------------|
| PBG1 | Existing badges (BG1) and level-milestone **earned options** (AV3) stay Classic-only. Their wording and progress don't change. |
| PBG2 | A new **Perspective** badge group adds 8 badges: tier completion ×4 and tier mastery ×4 (3 stars on every level of the tier), with the same materials per tier as BG2. |
| PBG3 | Lifetime counters (finds, misses, play time) and the Skill badges that read them count play in both modes. |

### 4.7 Persistence

| ID | Requirement |
|----|-------------|
| PP1 | Progress, best scores, stars and fingerprints are keyed by `(mode, level)`. The save also records the last-played mode and whether the Perspective How to play has been seen. |
| PP2 | An existing save migrates on load: all its progress becomes Classic progress, and nothing is lost (ADR-0003). |

## 5. Non-functional requirements

Unchanged from PRD 0001. In particular, N1: everything outside the board, including the new mode switches, meets WCAG 2.2 AA (ADR-0012). The mode switch is a labelled radio group that works by keyboard and screen reader.

## 6. Success criteria / acceptance

1. Completing Classic level 10 unlocks Perspective mode. Before then, every Perspective entry point is locked with an explanation.
2. Every Perspective level's Altered image shows the same scene from a different angle, following the V3 ladder, from a modest turn in Easy to overhead and from behind in Extremely Hard.
3. All 400 levels generate without error, pass validation in both views, and match their scene-description snapshots.
4. In Perspective mode, clicking a difference in either image circles it on the Altered image only, and clicking elsewhere is a miss on the clicked image.
5. Progress, scores and stars in one mode never affect the other, and both survive a reload. An old save loads as Classic progress.
6. The journey map, level list and Home switch between modes and show the right progress for each.
7. Perspective badges appear on the Progress page and are earned by Perspective play.

## 7. Architectural decisions

- [ADR-0015](../architectural-decision-record/0015-levels-pre-rendered-offline-from-3d-scenes.md): levels are pre-rendered offline from 3D scenes (supersedes ADR-0014)
- [ADR-0014](../architectural-decision-record/0014-perspective-mode-by-2-5d-reprojection.md) (superseded): Perspective mode re-projects the 2D SVG scene from a shifted camera (2.5D)
- [ADR-0003](../architectural-decision-record/0003-deterministic-seeded-generation-with-versioning.md) (amended): seeds, snapshots and saves keyed by mode
