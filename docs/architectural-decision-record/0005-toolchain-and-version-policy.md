---
status: accepted
---

# Track the latest stable toolchain, pinned exactly and updated by Dependabot

The project is required to use the latest versions of Node, pnpm, npm packages, React, TypeScript and GitHub Actions.

- **Node:** the current **LTS** line (26.x at the time of writing), not the "Current" odd-numbered release line. It is declared in `.nvmrc` and `engines`, and CI reads it via `actions/setup-node` with `node-version-file`.
- **pnpm:** pinned with the `packageManager` field in `package.json` and activated through Corepack, so local and CI runs use the same pnpm version.
- **npm packages:** installed at their latest stable versions when the project is scaffolded, with exact versions locked by `pnpm-lock.yaml`. CI installs with `--frozen-lockfile`.
- **GitHub Actions:** the latest major version of each official action.
- **Staying current:** Dependabot opens weekly PRs for both the `npm` and `github-actions` ecosystems. Because "latest" is a moving target, it's kept true by CI-gated update PRs rather than by floating version ranges.

## Considered options

- **Floating ranges or `latest` tags without a lockfile.** These satisfy "latest" literally but make builds non-reproducible. Combined with ADR-0003, they could change level output without warning.
- **Renovate.** More configurable, but Dependabot is built into GitHub and needs no app install, which is enough for a single-package repo.
