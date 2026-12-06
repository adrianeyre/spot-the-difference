#!/usr/bin/env node
/**
 * Builds every favicon, app icon and the social-sharing image from the artwork defined below.
 *
 *   pnpm assets:icons
 *
 * The artwork is the game in one picture: two paper cards, the same landscape on each, and the
 * one difference (the sun) circled in brass on the second. It is drawn in the design tokens'
 * colours (src/design/tokens.ts). Two drawings exist: the full one, and a bolder one with no
 * fine detail for the 16-48px favicons, where thin lines would blur.
 *
 * Output (all in public/):
 *   favicon.svg                 scalable favicon for modern browsers
 *   favicon.ico                 16, 32 and 48px, for older browsers and Windows
 *   apple-touch-icon.png        180px, full-bleed (iOS rounds the corners itself)
 *   icons/icon-192.png, icon-512.png                 Web App Manifest icons
 *   icons/icon-maskable-192.png, icon-maskable-512.png  Android adaptive icons (80% safe zone)
 *   icons/mstile-150x150.png    Windows tiles (browserconfig.xml)
 *   og-image.png                1200x630 Open Graph / Twitter card, rendered in the brand fonts
 *
 * Re-run it after changing the artwork; the output is committed.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { chromium } from '@playwright/test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = (path) => join(root, 'public', path);
mkdirSync(out('icons'), { recursive: true });

const C = {
  pineTop: '#25684f',
  pine: '#1f5a47',
  pineDeep: '#174537',
  paper: '#fdfbf7',
  sage: '#8aa593',
  brass: '#c8a45e',
  brassDeep: '#9a7228',
};

/** The two cards, in a 512 x 512 space. `bold` drops fine detail for tiny sizes. */
function art({ bold = false } = {}) {
  const cards = bold
    ? { y: 112, w: 180, h: 288, gap: 24, rx: 30 }
    : { y: 128, w: 164, h: 256, gap: 24, rx: 22 };
  const left = (512 - (cards.w * 2 + cards.gap)) / 2;
  const right = left + cards.w + cards.gap;
  const bottom = cards.y + cards.h;
  const sunX = (x) => x + cards.w * 0.7;
  const sunY = cards.y + cards.h * 0.27;
  const card = (x, id, extra) => {
    const hills = bold
      ? `<path d="M${x} ${bottom - 104} Q${x + cards.w / 2} ${bottom - 150} ${x + cards.w} ${bottom - 104} V${bottom} H${x}Z" fill="${C.pine}"/>`
      : `<path d="M${x} ${bottom - 54} L${x + 56} ${bottom - 122} L${x + 92} ${bottom - 84} L${x + 116} ${bottom - 108} L${x + cards.w} ${bottom - 54} V${bottom} H${x}Z" fill="${C.sage}"/>
         <path d="M${x} ${bottom - 40} Q${x + cards.w / 2} ${bottom - 72} ${x + cards.w} ${bottom - 40} V${bottom} H${x}Z" fill="${C.pine}"/>`;
    return `<clipPath id="${id}"><rect x="${x}" y="${cards.y}" width="${cards.w}" height="${cards.h}" rx="${cards.rx}"/></clipPath>
      <g clip-path="url(#${id})"><rect x="${x}" y="${cards.y}" width="${cards.w}" height="${cards.h}" fill="${C.paper}"/>${hills}${extra}</g>`;
  };
  const sunR = bold ? 34 : 24;
  const ringR = bold ? 44 : 36;
  const ringW = bold ? 16 : 10;
  return [
    card(left, 'cardA', `<circle cx="${sunX(left)}" cy="${sunY}" r="${sunR}" fill="${C.brass}"/>`),
    card(
      right,
      'cardB',
      `<circle cx="${sunX(right)}" cy="${sunY}" r="${ringR}" fill="none" stroke="${C.brassDeep}" stroke-width="${ringW}"/>`,
    ),
  ].join('\n');
}

/**
 * A complete icon. `shape` is `rounded` (favicon), `square` (full-bleed: iOS, maskable), and
 * `scale` shrinks the artwork about the centre (maskable icons keep it inside the safe zone).
 */
function icon({ shape = 'rounded', scale = 1, bold = false } = {}) {
  const t = (512 * (1 - scale)) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.pineTop}"/><stop offset="1" stop-color="${C.pineDeep}"/></linearGradient></defs>
  <rect width="512" height="512" rx="${shape === 'rounded' ? 112 : 0}" fill="url(#bg)"/>
  <g transform="translate(${t} ${t}) scale(${scale})">${art({ bold })}</g>
</svg>
`;
}

const png = (svg, size) =>
  sharp(Buffer.from(svg), { density: Math.max(72, (72 * size) / 512) * 4 })
    .resize(size, size)
    .png({ compressionLevel: 9, palette: false })
    .toBuffer();

/** An ICO file holding PNG images (supported by every browser and Windows Vista onwards). */
function ico(images) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = 6 + images.length * 16;
  const entries = images.map(({ size, data }) => {
    const e = Buffer.alloc(16);
    e.writeUInt8(size >= 256 ? 0 : size, 0);
    e.writeUInt8(size >= 256 ? 0 : size, 1);
    e.writeUInt8(0, 2);
    e.writeUInt8(0, 3);
    e.writeUInt16LE(1, 4);
    e.writeUInt16LE(32, 6);
    e.writeUInt32LE(data.length, 8);
    e.writeUInt32LE(offset, 12);
    offset += data.length;
    return e;
  });
  return Buffer.concat([header, ...entries, ...images.map((i) => i.data)]);
}

const favicon = icon();
const small = icon({ bold: true });
writeFileSync(out('favicon.svg'), favicon);
writeFileSync(
  out('favicon.ico'),
  ico(
    await Promise.all([16, 32, 48].map(async (size) => ({ size, data: await png(small, size) }))),
  ),
);
writeFileSync(out('apple-touch-icon.png'), await png(icon({ shape: 'square', scale: 0.92 }), 180));
writeFileSync(out('icons/icon-192.png'), await png(favicon, 192));
writeFileSync(out('icons/icon-512.png'), await png(favicon, 512));
const maskable = icon({ shape: 'square', scale: 0.86 });
writeFileSync(out('icons/icon-maskable-192.png'), await png(maskable, 192));
writeFileSync(out('icons/icon-maskable-512.png'), await png(maskable, 512));
writeFileSync(
  out('icons/mstile-150x150.png'),
  await png(icon({ shape: 'square', scale: 0.8 }), 150),
);
// The social card, rendered by a browser so it uses the game's own typefaces.
const require = createRequire(import.meta.url);
const fontUrl = (pkg, file) =>
  `data:font/woff2;base64,${readFileSync(join(dirname(require.resolve(`${pkg}/package.json`)), 'files', file)).toString('base64')}`;
const html = `<!doctype html><html><head><style>
@font-face{font-family:Fraunces;src:url(${fontUrl('@fontsource-variable/fraunces', 'fraunces-latin-opsz-normal.woff2')}) format('woff2');font-weight:100 900}
@font-face{font-family:Source;src:url(${fontUrl('@fontsource-variable/source-sans-3', 'source-sans-3-latin-wght-normal.woff2')}) format('woff2');font-weight:200 900}
*{margin:0;box-sizing:border-box}
body{width:1200px;height:630px;background:#f5f1e8;display:flex;align-items:center;gap:72px;padding:0 96px;font-family:Source;color:#1c2420;
 background-image:radial-gradient(1200px 500px at 85% 120%,#e2eae4 0,transparent 60%),radial-gradient(800px 400px at 0% -10%,#ebe4d6 0,transparent 70%)}
.mark{width:340px;height:340px;flex:none;filter:drop-shadow(0 24px 48px rgba(23,69,55,.28))}
.eyebrow{font-size:24px;font-weight:600;letter-spacing:.16em;text-transform:uppercase;color:#1f5a47;margin-bottom:20px}
h1{font-family:Fraunces;font-weight:500;font-size:92px;line-height:.98;letter-spacing:-.02em;font-variation-settings:'opsz' 144}
h1 em{font-style:italic;color:#1f5a47}
p{font-size:30px;line-height:1.35;color:#3d4641;margin-top:28px;max-width:600px}
.url{margin-top:36px;font-size:22px;font-weight:600;color:#555e58;letter-spacing:.02em}
</style></head><body>
<div class="mark">${favicon}</div>
<div><div class="eyebrow">Free browser game</div><h1>Spot the <em>Difference</em></h1>
<p>200 levels, from easy to extremely hard. Compare two pictures and find every change.</p>
<div class="url">adrianeyre.github.io/spot-the-difference</div></div>
</body></html>`;
const browser = await chromium.launch({ args: ['--mute-audio'] });
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.setContent(html, { waitUntil: 'load' });
  await page.evaluate(() => globalThis.document.fonts.ready);
  const shot = await page.screenshot({ type: 'png' });
  writeFileSync(out('og-image.png'), await sharp(shot).png({ compressionLevel: 9 }).toBuffer());
} finally {
  await browser.close();
}
console.log('Icons and social image written to public/.');
