# Releases and deployment

## Releases

Every merge to `main` is released by [semantic-release](https://semantic-release.gitbook.io/) (ADR-0009). Commit messages, or PR titles when squash-merging, must follow [Conventional Commits](https://www.conventionalcommits.org/):

| Prefix | Release |
| --- | --- |
| `feat:` | minor version |
| `fix:` | patch version |
| `!` after the type, or a `BREAKING CHANGE:` footer | major version |
| `docs:`, `ci:`, `chore:`, `test:`, `refactor:` | no release |

The release workflow ([`release.yml`](../../.github/workflows/release.yml)) updates `CHANGELOG.md` and `package.json`, tags `v<version>` and creates a GitHub release. Never edit `CHANGELOG.md` by hand. The site footer shows the version, and clicking it opens the changelog.

## Deployment

When the release finishes, [`deploy.yml`](../../.github/workflows/deploy.yml) builds the site from `main`'s latest commit, with the level images pinned in `render/render-version.json` ([Rendering level images](rendering.md#the-render-store)), and deploys it to GitHub Pages with the official Pages actions (ADR-0004). Because it waits for the release, the footer always shows the version just released. A failed release deploys nothing. The deploy can also be run by hand from the Actions tab.

In the repository settings, **Pages → Source** must be set to **GitHub Actions**.

The live site is **https://spot-the-difference.adrianeyre.co.uk/**. It is a static single-page app served from the root of a custom domain on GitHub Pages, with hash routing, so GitHub Pages needs no server rewrites.

## Continuous integration

[`ci.yml`](../../.github/workflows/ci.yml) runs on every pull request and every push to `main`. Every check is its own job, and all of them start at once, so a run takes as long as its slowest job rather than the sum of them:

| Job | Runs |
| --- | --- |
| Lint | `pnpm lint` |
| Type-check | `pnpm typecheck` |
| Unit tests | `pnpm test:coverage`, uploaded to Codecov |
| Build, bundle check, avatar budget, site check | What the deploy builds: `pnpm render:fetch`, `pnpm build`, `pnpm bundle-check`, `pnpm avatar-budget`, `pnpm site-check` |
| Render sample levels (1/5 to 5/5) | Ten sample levels rendered at low quality and validated ([Rendering level images](rendering.md#workflows)) |
| End-to-end and visual tests (1/8 to 8/8) | `pnpm build:e2e`, then `pnpm e2e --shard=N/8 --grep-invert @perf` |
| Performance budgets | `pnpm build:e2e`, then `pnpm e2e --project=desktop --grep @perf --workers=1` |
| End-to-end report | Only when an end-to-end job fails: merges the blob reports into one HTML report, uploaded as the `playwright-report` artifact |

The end-to-end suite holds about 13 minutes of tests over the desktop and phone projects, so it is split into 8 shards. They run inside the `mcr.microsoft.com/playwright` container, which pins browsers and fonts so screenshot baselines are reproducible. To change the number of shards, edit the `shard` list in the matrix. The total is read from it.

The performance budget tests (tagged `@perf`) measure time, so they run in their own job with a single worker: beside another test, especially one rendering 3D in software, their numbers would include that test's load.

After a merge to `main`, CI runs alongside Release, and Release is followed by Deploy. Deploy runs the unit tests and the build as parallel jobs and publishes once both pass.

Parallel jobs finish sooner but use more Actions minutes in total: each job is billed separately, rounded up to the minute, and repeats checkout and install. On a private repository that counts against the Actions budget. Public repositories run standard runners for free.

### Coverage

The coverage upload needs a `CODECOV_TOKEN` repository secret: add the repository on [codecov.io](https://codecov.io), then copy its upload token to **Settings → Secrets and variables → Actions**. Until the secret exists, the upload step fails quietly and never fails the run. The Coverage badge then shows "unknown".
