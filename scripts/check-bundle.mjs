// Fails if any 3D code (three.js / React Three Fiber / map / badge 3D modules) or the scene
// generator (scenegen/) is statically reachable from the app entry or the Game screen chunk
// (ADR-0006, ADR-0015), or if the Game path exceeds its size budget.
import { readFileSync } from 'node:fs';

const GAME_FACADE = 'src/screens/GameScreen.tsx';
// Uncompressed JS reachable when opening a level. The Game screen only shows a level's two
// rendered images and tests clicks (ADR-0015): about 300 KiB, with a little headroom.
const BUDGET_BYTES = 310 * 1024;
const FORBIDDEN = [
  /node_modules\/.*\/three\//,
  /node_modules\/.*@react-three\//,
  /^src\/map\//,
  /^src\/three\//,
  // The avatar never appears on the Game screen (AV9).
  /^src\/avatar\//,
  // The showcase's demos load on demand, so they never add to opening a level (ADR-0013).
  /^src\/(showcase|stageshow)\//,
  // Levels are generated and rendered offline (ADR-0015).
  /^scenegen\//,
];

const chunks = JSON.parse(readFileSync('dist/chunk-report.json', 'utf8'));
const byName = new Map(chunks.map((c) => [c.fileName, c]));

function staticClosure(start) {
  const seen = new Set();
  const stack = [...start];
  while (stack.length) {
    const c = stack.pop();
    if (!c || seen.has(c.fileName)) continue;
    seen.add(c.fileName);
    for (const i of c.imports) stack.push(byName.get(i));
  }
  return [...seen].map((n) => byName.get(n));
}

const entry = chunks.filter((c) => c.isEntry);
const game = chunks.find((c) => c.facadeModuleId === GAME_FACADE);
if (!game) {
  console.error(`No chunk found for ${GAME_FACADE}; it must be a lazily loaded chunk.`);
  process.exit(1);
}
const reachable = staticClosure([...entry, game]);
const offenders = [];
for (const c of reachable) {
  for (const m of c.modules)
    if (FORBIDDEN.some((re) => re.test(m))) offenders.push(`${c.fileName}: ${m}`);
}
const bytes = reachable.reduce((s, c) => s + c.bytes, 0);
console.log(`Game path: ${reachable.length} chunks = ${(bytes / 1024).toFixed(1)} KiB`);
if (offenders.length) {
  console.error(
    '3D code or the scene generator reaches the Game screen bundle:\n' +
      offenders.slice(0, 20).join('\n'),
  );
  process.exit(1);
}
if (bytes > BUDGET_BYTES) {
  console.error(`Game path exceeds budget of ${BUDGET_BYTES / 1024} KiB`);
  process.exit(1);
}
console.log('Bundle check passed: no 3D code or scene generator on the Game path.');
