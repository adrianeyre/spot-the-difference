# Stageshow kit (vendored)

The React kit from the **Stageshow** skill by Benji Taylor,
[benjitaylor/skills](https://github.com/benjitaylor/skills) (`stageshow/kit`), at commit
`299140fafd08df55a9c234e610c3f64af3f45531`, MIT licensed (see `LICENSE`). It draws the site's
product illustrations and demos in `src/showcase/` (ADR-0013).

It is vendored, not installed, because the skill ships it as source to copy. Lint and Prettier skip
this folder. Local changes, kept small so a future update is easy to diff:

- **Removed the brand registry** (`kit/brands/`, `BrandMark`): third-party logos the site never shows.
- **Removed `Chart`**: unused.
- **Strict TypeScript fixes**: non-null assertions and defaults where `noUncheckedIndexedAccess`
  flagged array access (`act.ts`, `ios.tsx`, `measure.ts`, `motion/Connector.tsx`,
  `motion/Count.tsx`, `stage.tsx`), and an unused import in `phone.tsx`. No behaviour changes.

To update: copy the new `kit/` over `kit/`, re-apply the list above, and run `pnpm typecheck`.
