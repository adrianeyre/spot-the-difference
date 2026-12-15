// Fails if any 3D code (three.js / React Three Fiber / map / badge 3D modules) is statically
// reachable from the app entry or the Game screen chunk (ADR-0006), or if the Game path
// exceeds its size budget.
import { readFileSync } from 'node:fs';

const GAME_FACADE = 'src/screens/GameScreen.tsx';
// Uncompressed JS reachable when opening a level. Raised from 400 KiB for the sticky site footer
// every screen carries (its dialogs load on demand) and the board's keyboard play and status
// announcements (WCAG 2.2 AA; ADR-0010, ADR-0012), then to 425 KiB for Perspective mode's 2.5D
// reprojection and per-view invariants, which run when a level is generated (ADR-0014).
const BUDGET_BYTES = 425 * 1024;
const FORBIDDEN = [
  /node_modules\/.*\/three\//,
  /node_modules\/.*@react-three\//,
  /^src\/map\//,
  /^src\/three\//,
  // The avatar never appears on the Game screen (AV9).
  /^src\/avatar\//,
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
// Theme art is split per theme; a level loads exactly one. Count the heaviest theme's closure.
const THEME = /^src\/scene\/themes\/[a-z]+\.tsx$/;
const themeExtras = chunks
  .filter((c) => THEME.test(c.facadeModuleId ?? ''))
  .map((t) => staticClosure([t]).filter((c) => !reachable.includes(c)));
for (const extra of themeExtras) {
  for (const c of extra)
    for (const m of c.modules)
      if (FORBIDDEN.some((re) => re.test(m))) offenders.push(`${c.fileName}: ${m}`);
}
const themeBytes = Math.max(0, ...themeExtras.map((x) => x.reduce((s, c) => s + c.bytes, 0)));
const bytes = reachable.reduce((s, c) => s + c.bytes, 0) + themeBytes;
console.log(
  `Game path: ${reachable.length} chunks + heaviest theme ${(themeBytes / 1024).toFixed(1)} KiB = ${(bytes / 1024).toFixed(1)} KiB`,
);
if (!themeExtras.length) {
  console.error('No per-theme art chunks found; theme art must be lazily loaded.');
  process.exit(1);
}
if (offenders.length) {
  console.error('3D code reaches the Game screen bundle:\n' + offenders.slice(0, 20).join('\n'));
  process.exit(1);
}
if (bytes > BUDGET_BYTES) {
  console.error(`Game path exceeds budget of ${BUDGET_BYTES / 1024} KiB`);
  process.exit(1);
}
console.log('Bundle check passed: no 3D code on the Game path.');
