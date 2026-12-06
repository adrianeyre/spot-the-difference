---
status: accepted
---

# Every merge to main is released by semantic-release, in a two-job workflow

Each merge to `main` is a release. semantic-release reads the Conventional Commits since the last `v*` tag and works out the next version and its notes. `CHANGELOG.md` and `package.json` are then updated, committed back with `[skip ci]`, tagged, and published as a GitHub release. Vite reads `package.json`'s version into `__APP_VERSION__`, which the site footer shows (ADR-0010).

The workflow (`.github/workflows/release.yml`) follows the same two-job design as our other projects, so no dependency code ever runs beside a write token:

- **`release`** installs dependencies and runs semantic-release as a dry run, with no token (`release/plan.ts`). Its Git remote is pointed at its own clone, so it needs no credential.
- **`publish`** is the only job with `contents: write`. It installs nothing and runs `release/publish.ts`, which imports only Node's own modules. It checks the plan before using it: the version must be a plain version above every tag, the commit must be the one checked out, and the notes must be plain text of a bounded size.

Deploy to GitHub Pages (ADR-0004) now runs when Release finishes, not on the push, and builds from `main`'s latest commit. Without that, the `[skip ci]` release commit would never be deployed, and the footer would always lag one version behind.

## Considered options

- **semantic-release with its git and github plugins in one job.** Simpler, but every plugin and its dependencies would run with a token that can push to `main`.
- **Manual version bumps.** Easy to forget, and the footer would drift from what is actually deployed.

## Consequences

- Commit messages, or PR titles when squash-merging, must follow Conventional Commits (`feat:`, `fix:`, `chore:` and so on). Only `feat`, `fix` and breaking changes produce a release.
- `CHANGELOG.md` is written only by the release workflow; never edit it by hand. Until the first release it doesn't exist, and the changelog dialog says there are no releases yet.
- A merge with nothing to release still deploys, because Deploy runs after every completed Release.
