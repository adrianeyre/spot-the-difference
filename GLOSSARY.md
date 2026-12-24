# Spot the Difference

A browser game where the player compares two near-identical pictures and finds every place they differ, across 200 levels of rising difficulty.

## Modes

**Mode**:
One of the game's separate progressions, each with its own levels, unlocks and scores.
_Avoid_: Pathway (collides with Path), track, game type

**Classic mode**:
The mode in which the Original and Altered images show the scene from the same camera.
_Avoid_: Normal mode, standard mode

**Perspective mode**:
The mode in which the Altered image shows the same scene from a different camera angle, testing the player's spatial awareness.
_Avoid_: Spatial awareness mode, 3D mode, angle mode

**Mode switch**:
The control on Home, the journey map and the Level list that chooses which mode's progress they show; one choice serves all three.
_Avoid_: Mode toggle, mode tabs, mode picker

**View**:
The camera position and angle from which one image shows its scene.
_Avoid_: Angle (alone), viewpoint, shot

**View shift**:
How far the Altered image's view is moved from the Original image's view in Perspective mode; it grows with difficulty.
_Avoid_: Camera offset, rotation (alone)

## Levels and difficulty

**Level**:
One numbered puzzle (1–200) within a mode: a pair of images plus the set of differences between them.
_Avoid_: Stage, puzzle, round

**Tier**:
A named band of 50 consecutive levels sharing a difficulty label: Easy (1–50), Medium (51–100), Hard (101–150), Extremely Hard (151–200).
_Avoid_: World, chapter, difficulty level

**Scene**:
The picture content of a level: a 3D world built from one theme's set of objects, seen through each image's view.
_Avoid_: Image (when meaning the content rather than one of the two panels)

**Scene description**:
The plain data a level's 3D scene is built from: its objects, differences, both cameras and the assets they use, generated deterministically per level and mode. The renderer turns it into the level's images.
_Avoid_: Scene file, level data

**Render store**:
The published, versioned set of every rendered level's images and hit areas; the site ships the pinned version.
_Avoid_: Render cache, image bucket

**Style frame**:
A full-quality render of one Easy and one Extremely Hard level of a theme, in both modes, that the product owner approves before that theme is mass-rendered.
_Avoid_: Preview, sample render

**Theme**:
A family of scenes with a shared setting and object set, e.g. Park, City Street, Beach, Farm, Underwater.
_Avoid_: Skin, style, category

## The board

**Original image**:
The left-hand panel (top panel when stacked), always shown from the standard view; never shows markings other than transient Miss feedback.
_Avoid_: Left picture, source image

**Altered image**:
The right-hand panel (bottom panel when stacked); the only panel on which found differences are circled. In Perspective mode it shows the scene from a different view.
_Avoid_: Right picture, modified image, copy

**Difference**:
A single localised change to the scene between the Original and Altered images that the player must find. A change caused only by the view (an object cropped, hidden or shifted by the camera) is never a difference.
_Avoid_: Change, spot, mistake

**Difference kind**:
The sort of change a difference makes, such as an object added or removed, a colour, material or shape changed, or lighting changed. Kinds are introduced one at a time as difficulty rises, and some can be seen only from certain views.
_Avoid_: Difference type, change type, category

**Hit area**:
The region of an image within which a click counts as locating a particular difference; in Perspective mode each image has its own.
_Avoid_: Hitbox, target

## Play

**Find**:
A click, on either image, that lands within the hit area of a difference not yet found.
_Avoid_: Hit, match, spot

**Miss**:
A click that lands outside every not-yet-found difference's hit area and is not on an already-found difference; costs points.
_Avoid_: Wrong click, error, mistake

**Par time**:
The per-tier elapsed time at which the time bonus reaches zero.
_Avoid_: Time limit, deadline

## Scoring and progress

**Level score**:
Points earned on one completed attempt at a level: find points plus time bonus minus miss penalties, never below zero.
_Avoid_: Points (alone), result

**Time bonus**:
Points awarded on completion that decay from a maximum to zero as elapsed time approaches par time.
_Avoid_: Speed bonus

**Best score**:
The highest level score the player has achieved on a given level.
_Avoid_: High score, record

**Total score**:
The sum of the player's best scores across all levels of one mode.
_Avoid_: Overall score, grand total

**Stars**:
A 1–3 rating awarded per completed level from its level score relative to the maximum possible.
_Avoid_: Rating, grade

**Unlocked**:
A level the player is allowed to play; level N+1 becomes unlocked when level N of the same mode is completed. A whole mode can also be locked until a milestone in another mode is reached.
_Avoid_: Available, open

**How to play**:
The short introduction shown to a player before their first level of a mode.
_Avoid_: Tutorial, onboarding

**Perfect level**:
A completed level attempt with zero misses.
_Avoid_: Flawless, clean run

## Journey

**Journey map**:
The 3D world through which the player travels from level 1 to level 200; the hub for choosing a level.
_Avoid_: World map, level select, overworld

**Stop**:
The place on the journey map that represents one level, marked by its landmark.
_Avoid_: Node, waypoint, station

**Landmark**:
The unique 3D structure that marks a stop, e.g. a castle or lighthouse.
_Avoid_: Building, monument, icon

**Landmark archetype**:
A kind of landmark (e.g. castle) from which many distinct landmarks are varied.
_Avoid_: Template, model type

**Region**:
The area of the journey map holding one tier's stops, with its own landscape.
_Avoid_: Zone, biome, world (use Tier for the difficulty band itself)

**Path**:
The single winding route linking every stop in level order.
_Avoid_: Road, trail, track

**Current stop**:
The stop for the highest unlocked level in the selected mode: the furthest point the player has reached in it.
_Avoid_: Active level, next level

**Level list**:
The accessible, non-3D list of all levels, offering the same choices as the journey map.
_Avoid_: Level select, level grid

## Avatar

**Avatar**:
The player's customisable 3D character that represents them on the journey map and elsewhere.
_Avoid_: Character, player model, token

**Avatar theme**:
The overall costume identity of the avatar, e.g. Wizard or Knight.
_Avoid_: Class, outfit (alone), skin

**Avatar category**:
A group of interchangeable avatar options, e.g. hair style or headwear.
_Avoid_: Slot, section

**Avatar option**:
One selectable choice within an avatar category.
_Avoid_: Item, cosmetic, part

**Earned option**:
An avatar option that becomes available only after reaching a level or badge milestone.
_Avoid_: Premium, unlockable

**Hero selection**:
The required first-play step where the player picks their avatar theme.
_Avoid_: Character select, onboarding

**Companion pet**:
An optional animal that follows the avatar.
_Avoid_: Pet (alone), sidekick

## Badges

**Badge**:
A permanent collectible award granted when the player meets a defined milestone.
_Avoid_: Achievement, trophy, medal, award

**Earned badge**:
A badge the player has been granted; shown in full colour with the date it was earned.
_Avoid_: Unlocked badge (reserved for levels)

**Locked badge**:
A badge the player has not yet earned; shown greyscale and dimmed with its criteria and progress.
_Avoid_: Unearned, hidden

**Badge material**:
The metal finish of a badge (Bronze, Silver, Gold, Platinum) signalling how hard it is to earn.
_Avoid_: Rarity, tier (reserved for level bands)

**Progress page**:
The screen showing the player's lifetime stats and their full badge collection.
_Avoid_: Achievements page, profile, stats page

**Accuracy**:
Lifetime finds as a share of all finds plus misses.
_Avoid_: Hit rate, precision

## The site

**Showcase**:
An illustration or animated demo of the game on an explanatory page (Home below the fold, How to play, Page not found), built from real levels with the Stageshow kit (ADR-0013). Decorative; never playable.
_Avoid_: Mock-up, screenshot, video
