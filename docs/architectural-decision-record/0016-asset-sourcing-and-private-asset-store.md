---
status: accepted
---

# Realistic 3D assets are CC0 first, with paid royalty-free models kept in a private asset store

Photoreal level images (PRD 0003) need hundreds of realistic models, textures and HDRI skies. The repository is public, so anything committed to it can be downloaded by anyone. CC0 libraries (Poly Haven, ambientCG and similar) are safe to commit, but they lack many things the themes need, such as vehicles, animals and people. Paid royalty-free licences (Sketchfab, TurboSquid, CGTrader standard licences) allow shipping rendered images, but they don't allow redistributing the model files.

We use CC0 assets wherever one is good enough, and commit them to the repository. Paid models fill specific gaps and live in a **private asset store** (a private repository) that only the render workflow can read, using a read-only credential stored as an Actions secret (a read-only deploy key on that repository, or a fine-grained read-only token). Every asset, CC0 or paid, is listed in a manifest with its source, author, licence and the date it was acquired, and the in-game credits are generated from that manifest.

## Considered options

- **CC0 only.** Anyone could rebuild every image, but the catalogue can't cover every theme at photoreal quality.
- **Commissioning a custom model set.** The most consistent result, but slow and costly for the hundreds of objects the themes need.

## Consequences

- A contributor without access to the private store can't do a full render. The render workflow and the style-frame gates (PRD 0003 AD3) run in CI, where the secret is available. Local renders of scenes that use only CC0 assets still work.
- Only rendered images of paid models are ever published. The model files never enter the public repository, the site or a release asset.
- Adding an asset means adding it to the manifest, and CI fails if a scene uses an asset that has no manifest entry.
