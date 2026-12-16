import { buildFixtureRenders } from './renders.ts';

// `pnpm build:e2e`: fills the e2e build's render store (see renders.ts).
await buildFixtureRenders();
console.log('Fixture render store written to dist-e2e/renders/');
