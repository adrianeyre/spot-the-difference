## [1.15.0](https://github.com/adrianeyre/spot-the-difference/compare/v1.14.0...v1.15.0) (2026-12-27)

### Features

* build the showcase, How to play and Page not found pictures from the level renders ([#37](https://github.com/adrianeyre/spot-the-difference/issues/37)) ([aa16527](https://github.com/adrianeyre/spot-the-difference/commit/aa16527990648e11e865c81516e710853cfdbcb2))
* **render:** catch undeclared changes and re-check stored levels ([#27](https://github.com/adrianeyre/spot-the-difference/issues/27)) ([0e6c3a2](https://github.com/adrianeyre/spot-the-difference/commit/0e6c3a22a1a02da7f9267e7f12527f754a0f9ed2))
* **render:** check published releases, credit only declared assets ([cb63af6](https://github.com/adrianeyre/spot-the-difference/commit/cb63af6fb2d6c06f91bade16f470bdca152bd6d4))
* **scenegen:** keep each Perspective level's view move through recomposition ([#29](https://github.com/adrianeyre/spot-the-difference/issues/29)) ([b24444e](https://github.com/adrianeyre/spot-the-difference/commit/b24444e38ad19444ef99c1f1b20e7c6f3a25ca6f))
* **scenegen:** list the difficulty ramp and test DR1–DR4 end to end ([#28](https://github.com/adrianeyre/spot-the-difference/issues/28)) ([69cdb75](https://github.com/adrianeyre/spot-the-difference/commit/69cdb7595fae61057f913950e617b4527a9721ff))
* **scenegen:** plan 40 units round City shadows, reflections and lamp light ([#31](https://github.com/adrianeyre/spot-the-difference/issues/31)) ([1866e86](https://github.com/adrianeyre/spot-the-difference/commit/1866e860e392236c3a8653d6ae5090714f9733fe))
* **scenegen:** plan Beach differences that survive a full-quality render ([#32](https://github.com/adrianeyre/spot-the-difference/issues/32)) ([49eed05](https://github.com/adrianeyre/spot-the-difference/commit/49eed05ed82f1aabced9af617652b21e498622f7))
* **scenegen:** plan Farm differences that survive a full-quality render ([#33](https://github.com/adrianeyre/spot-the-difference/issues/33)) ([be94f79](https://github.com/adrianeyre/spot-the-difference/commit/be94f79c31ec2d369e8d965f99132f88680b0adf))
* **scenegen:** plan Park colour and material changes that show at full quality ([#30](https://github.com/adrianeyre/spot-the-difference/issues/30)) ([a332e74](https://github.com/adrianeyre/spot-the-difference/commit/a332e7476ef275c954df8283302fc98184df846b))
* **scenegen:** plan the renderer's whole neighbourhood round City shadows ([#31](https://github.com/adrianeyre/spot-the-difference/issues/31)) ([7443a2d](https://github.com/adrianeyre/spot-the-difference/commit/7443a2dad6cec5d948f12e7a44ce2e13c96b6f91))
* **scenegen:** plan Underwater differences that survive a full-quality render ([#34](https://github.com/adrianeyre/spot-the-difference/issues/34)) ([b948f9b](https://github.com/adrianeyre/spot-the-difference/commit/b948f9bab9b3984d668aa7b2da575aa605d82a22))
* **scenegen:** shrink the smallest difference steadily, by the same ratio each level ([#28](https://github.com/adrianeyre/spot-the-difference/issues/28)) ([4238e92](https://github.com/adrianeyre/spot-the-difference/commit/4238e92519eaa25c31462cb39363df6cdb77170f))
* switch all 400 levels to realistic renders and remove the SVG levels ([#38](https://github.com/adrianeyre/spot-the-difference/issues/38)) ([1371f31](https://github.com/adrianeyre/spot-the-difference/commit/1371f313531ac8b8620db65b3171943a67f51838))

### Bug Fixes

* **e2e:** build the fixture renders from Park's first and last style frames ([aff8306](https://github.com/adrianeyre/spot-the-difference/commit/aff8306531b60aa3b5b9266fbac1d9a0c1227f21)), references [#67](https://github.com/adrianeyre/spot-the-difference/issues/67)
* **game:** a rendered level that can't load offers to try again, never its SVG level ([#35](https://github.com/adrianeyre/spot-the-difference/issues/35)) ([27ff09e](https://github.com/adrianeyre/spot-the-difference/commit/27ff09e08d8b274b66f954ec188005d1c24b1f7e))
* keep progress if the switch is rolled back, and retry a failed save check ([#36](https://github.com/adrianeyre/spot-the-difference/issues/36)) ([adcd208](https://github.com/adrianeyre/spot-the-difference/commit/adcd208bee138d8603668b60424f20bfd7eaf3b3))
* **render:** a pattern difference's hit area is its object, not its neighbourhood ([#30](https://github.com/adrianeyre/spot-the-difference/issues/30)) ([2239895](https://github.com/adrianeyre/spot-the-difference/commit/2239895f375f5a9c37d03180717292f74bdc4edd))
* **render:** fetch renders from the private repo; e2e plays exported levels ([90cf1f1](https://github.com/adrianeyre/spot-the-difference/commit/90cf1f170335d67b0fb62c63cbbb2870c274424d)), references [#24](https://github.com/adrianeyre/spot-the-difference/issues/24)
* **render:** never render or publish without the pinned store; plan what re-renders ([d60b7c6](https://github.com/adrianeyre/spot-the-difference/commit/d60b7c6d7a5b00c419eb746b0256df422ab0f3aa)), closes [#26](https://github.com/adrianeyre/spot-the-difference/issues/26)
* **render:** run the release check after the pin is kept ([1ece953](https://github.com/adrianeyre/spot-the-difference/commit/1ece9533716405765720256c7b92e26b9cf92896))

## [1.14.0](https://github.com/adrianeyre/spot-the-difference/compare/v1.13.0...v1.14.0) (2026-12-17)

### Features

* Underwater theme: reef life, wreck props, divers and realistic water ([7882f0e](https://github.com/adrianeyre/spot-the-difference/commit/7882f0e735f746a98cedcdfb66f9b376e33d8dea)), references [#34](https://github.com/adrianeyre/spot-the-difference/issues/34)

### Bug Fixes

* keep Underwater's procedural props after merging the Farm's ([3db241c](https://github.com/adrianeyre/spot-the-difference/commit/3db241c3dd0449380e68070ee745cfe8ea9797f9))
* Underwater beacons carry no colour or finish changes; fuller clam mantle ([790355c](https://github.com/adrianeyre/spot-the-difference/commit/790355c832b11585208f089cd8130dd2ed152b02))
* Underwater metal finishes need bigger colour and material changes ([424ff38](https://github.com/adrianeyre/spot-the-difference/commit/424ff38fbad91a3d70568cdba2d7853a0058b4b0))

## [1.13.0](https://github.com/adrianeyre/spot-the-difference/compare/v1.12.0...v1.13.0) (2026-12-17)

### Features

* Farm theme with procedural livestock, machinery and farm buildings ([8ddeccd](https://github.com/adrianeyre/spot-the-difference/commit/8ddeccdf7e824b3ac84c97823056b469dbe7df11)), references [#33](https://github.com/adrianeyre/spot-the-difference/issues/33)

## [1.12.0](https://github.com/adrianeyre/spot-the-difference/compare/v1.11.0...v1.12.0) (2026-12-17)

### Features

* City Street style frames, fitted skirts and visible-change measurement ([978549a](https://github.com/adrianeyre/spot-the-difference/commit/978549a5f24c7d4a93e9bcf08be5093cf4693d4a)), references [#31](https://github.com/adrianeyre/spot-the-difference/issues/31)

### Bug Fixes

* **render:** record each recomposition as it happens ([58c0870](https://github.com/adrianeyre/spot-the-difference/commit/58c0870d06c6a7eb64057fd79e085f857d221494))

## [1.11.0](https://github.com/adrianeyre/spot-the-difference/compare/v1.10.0...v1.11.0) (2026-12-17)

### Features

* Beach style frames, summer clothing, Blender retries ([1fef2ba](https://github.com/adrianeyre/spot-the-difference/commit/1fef2ba19cedabd6a7e4db3fd3a3c9d9738cab6d)), references [#32](https://github.com/adrianeyre/spot-the-difference/issues/32)

### Bug Fixes

* rebuild the scene snapshot for GENERATOR_VERSION 3 ([e419439](https://github.com/adrianeyre/spot-the-difference/commit/e41943908aa5c08fef520d24d21a6f3b5e22196d))

## [1.10.0](https://github.com/adrianeyre/spot-the-difference/compare/v1.9.0...v1.10.0) (2026-12-17)

### Features

* Park polish, realistic people and refreshed style frames ([74e836a](https://github.com/adrianeyre/spot-the-difference/commit/74e836aeceba821a2bc32bc4d89f57d00b828bca)), references [#30](https://github.com/adrianeyre/spot-the-difference/issues/30)

### Bug Fixes

* **render:** count changes the eye sees in dark areas ([001024f](https://github.com/adrianeyre/spot-the-difference/commit/001024ff1c6c276fb9d3909dbb3ad9faa85ce915)), references [#30](https://github.com/adrianeyre/spot-the-difference/issues/30)
* **render:** stripes that show on blankets and clothing ([85a4371](https://github.com/adrianeyre/spot-the-difference/commit/85a4371241536580c799d996b20f6e61f195f82c)), references [#30](https://github.com/adrianeyre/spot-the-difference/issues/30)

## [1.9.0](https://github.com/adrianeyre/spot-the-difference/compare/v1.8.0...v1.9.0) (2026-12-17)

### Features

* **render:** publish valid levels with allow-failures; drop failed levels ([d8a506a](https://github.com/adrianeyre/spot-the-difference/commit/d8a506aff56b609eaa91a53f372733727d901649)), references [#26](https://github.com/adrianeyre/spot-the-difference/issues/26)

### Bug Fixes

* **render:** merge shards without undoing each other; keep the pin ([e5f89ef](https://github.com/adrianeyre/spot-the-difference/commit/e5f89ef8efa18b79c5f703a8ab25621e0fb61404)), references [#26](https://github.com/adrianeyre/spot-the-difference/issues/26)
* **render:** reliable CI sample, sharded render workflow, deploy fetch check ([21b0008](https://github.com/adrianeyre/spot-the-difference/commit/21b00089ac0b1cea6857083a0b7c8461e2adff18)), references [#26](https://github.com/adrianeyre/spot-the-difference/issues/26)

## [1.8.0](https://github.com/adrianeyre/spot-the-difference/compare/v1.7.0...v1.8.0) (2026-12-16)

### Features

* **render:** enforce asset manifest, private store and credits rules ([10b6720](https://github.com/adrianeyre/spot-the-difference/commit/10b672079e3c56725c759933c653517a58e830bb)), references [#25](https://github.com/adrianeyre/spot-the-difference/issues/25)

## [1.7.0](https://github.com/adrianeyre/spot-the-difference/compare/v1.6.0...v1.7.0) (2026-12-16)

### Features

* keep progress through the switch to rendered levels ([6e9f600](https://github.com/adrianeyre/spot-the-difference/commit/6e9f600baa4fb7cdd83db97127d103486726d8a5)), closes [#36](https://github.com/adrianeyre/spot-the-difference/issues/36)

## [1.6.0](https://github.com/adrianeyre/spot-the-difference/compare/v1.5.0...v1.6.0) (2026-12-16)

### Features

* Game screen loads rendered images and per-view hit areas ([9bd3e91](https://github.com/adrianeyre/spot-the-difference/commit/9bd3e918847729b5e49c159c691db4761e328b9f)), closes [#35](https://github.com/adrianeyre/spot-the-difference/issues/35), references [#35](https://github.com/adrianeyre/spot-the-difference/issues/35)

## [1.5.0](https://github.com/adrianeyre/spot-the-difference/compare/v1.4.0...v1.5.0) (2026-12-16)

### Features

* City Street and Beach themes, realistic people, private asset store ([b8eca76](https://github.com/adrianeyre/spot-the-difference/commit/b8eca767f32f5e8dff55afc2dbbd58ca60356e0f)), references [#31](https://github.com/adrianeyre/spot-the-difference/issues/31) [#32](https://github.com/adrianeyre/spot-the-difference/issues/32) [#30](https://github.com/adrianeyre/spot-the-difference/issues/30) [#25](https://github.com/adrianeyre/spot-the-difference/issues/25) [#26](https://github.com/adrianeyre/spot-the-difference/issues/26)

### Bug Fixes

* evening light, unshaded city square, Park style frames ([83e8aea](https://github.com/adrianeyre/spot-the-difference/commit/83e8aeaa41005deaa2a32bb5d1b3a4d53e343bdf))

## [1.4.0](https://github.com/adrianeyre/spot-the-difference/compare/v1.3.0...v1.4.0) (2026-12-15)

### Features

* realistic level pipeline with Park, behind a build-time flag ([7ebae3a](https://github.com/adrianeyre/spot-the-difference/commit/7ebae3ad1237533ff88d86fb8d63532bdd567344))

## [1.3.0](https://github.com/adrianeyre/spot-the-difference/compare/v1.2.0...v1.3.0) (2026-12-15)

### Features

* Perspective mode screens: mode switch, How to play, badges and showcase ([af7d1c4](https://github.com/adrianeyre/spot-the-difference/commit/af7d1c4d1d79aa1712322b3835033422ebba011f)), closes [#16](https://github.com/adrianeyre/spot-the-difference/issues/16) [#17](https://github.com/adrianeyre/spot-the-difference/issues/17) [#18](https://github.com/adrianeyre/spot-the-difference/issues/18) [#19](https://github.com/adrianeyre/spot-the-difference/issues/19)

## [1.2.0](https://github.com/adrianeyre/spot-the-difference/compare/v1.1.0...v1.2.0) (2026-12-15)

### Features

* add Perspective mode: 200 levels seen from a shifted view ([a457568](https://github.com/adrianeyre/spot-the-difference/commit/a4575682c0c11f6d9483298ef8e7cd6ee0e9e585)), closes [#20](https://github.com/adrianeyre/spot-the-difference/issues/20) [#12](https://github.com/adrianeyre/spot-the-difference/issues/12) [#13](https://github.com/adrianeyre/spot-the-difference/issues/13) [#14](https://github.com/adrianeyre/spot-the-difference/issues/14) [#15](https://github.com/adrianeyre/spot-the-difference/issues/15)

## [1.1.0](https://github.com/adrianeyre/spot-the-difference/compare/v1.0.1...v1.1.0) (2026-12-15)

### Features

* serve the site from spot-the-difference.adrianeyre.co.uk ([aa85324](https://github.com/adrianeyre/spot-the-difference/commit/aa8532427a731a4da69686765d262f8c1052d92d))

## [1.0.1](https://github.com/adrianeyre/spot-the-difference/compare/v1.0.0...v1.0.1) (2026-12-07)

### Bug Fixes

* **avatar:** dress each hero in its own theme's look ([33b3ae6](https://github.com/adrianeyre/spot-the-difference/commit/33b3ae684dc9821ffb5d9e09aa650b488abe3330))

## 1.0.0 (2026-12-07)

### Features

* add the Spot the Difference game ([d06b4eb](https://github.com/adrianeyre/spot-the-difference/commit/d06b4ebd68958ee370563eb45e80a9c760a313e8))

### Bug Fixes

* get end-to-end tests passing on CI's software WebGL ([390b896](https://github.com/adrianeyre/spot-the-difference/commit/390b89670b8b12be1f0e5e5e9f2d5a241371143a))
