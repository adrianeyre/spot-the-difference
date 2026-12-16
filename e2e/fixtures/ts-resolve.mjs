// Lets Node run e2e/fixtures/build.ts, which imports the game's TypeScript modules: they import
// each other without file extensions, as Vite allows, so this resolves `./x` to `./x.ts` (or a
// folder's `./x/index.ts`).
import { registerHooks } from 'node:module';

registerHooks({
  resolve(specifier, context, next) {
    if (/^\.\.?\//.test(specifier) && !/\.[cm]?[jt]sx?$/.test(specifier)) {
      for (const candidate of [`${specifier}.ts`, `${specifier}/index.ts`]) {
        try {
          return next(candidate, context);
        } catch {
          // Try the next form, then the specifier as written.
        }
      }
    }
    return next(specifier, context);
  },
});
