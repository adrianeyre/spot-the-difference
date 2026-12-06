// Measures journey-map frame rates while panning (issue #22, PRD JM12).
// Usage: pnpm build && pnpm preview --port 4173 & node scripts/measure-map-fps.mjs
// Runs Chromium with the real GPU. "Phone" = Pixel 7 viewport + touch + 4× CPU slowdown,
// an approximation of a mid-range phone, not a real device.
/* global window, document, KeyboardEvent, requestAnimationFrame -- used inside page.evaluate callbacks */
import { chromium, devices } from '@playwright/test';

const URL = process.env.URL ?? 'http://localhost:4173/spot-the-difference/#/map';
const SECONDS = 5;

async function measure(name, contextOptions, cpuRate) {
  const browser = await chromium.launch({ headless: false, args: ['--ignore-gpu-blocklist'] });
  const context = await browser.newContext(contextOptions);
  const page = await context.newPage();
  await page.addInitScript(() => {
    localStorage.setItem(
      'spot-the-difference/save',
      JSON.stringify({
        schemaVersion: 1,
        generatorVersion: 1,
        highestUnlocked: 120,
        flags: { howToPlaySeen: true },
        // Include the idling avatar (AV8), which renders frames while it's on screen.
        avatar: { version: 1, options: { theme: 'theme-explorer', pet: 'pet-dog' } },
      }),
    );
  });
  await page.goto(URL);
  await page.waitForSelector('body[data-map-ready="true"]', { state: 'attached', timeout: 90_000 });
  const gpu = await page.evaluate(() => {
    const gl = window.__mapRenderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown';
  });
  if (cpuRate > 1) {
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpuRate });
  }
  // Drive the camera from inside the page: one pan per animation frame, so we measure what
  // the renderer sustains rather than how fast automation can send events.
  const { frames, elapsed } = await page.evaluate(async (seconds) => {
    const el = document.querySelector('[data-testid="journey-map"]');
    el.focus();
    const r = window.__mapRenderer;
    const f0 = r.info.render.frame;
    const t0 = performance.now();
    let i = 0;
    await new Promise((resolve) => {
      const step = () => {
        const key = Math.floor(i++ / 30) % 2 ? 'ArrowLeft' : 'ArrowUp';
        el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
        if (performance.now() - t0 < seconds * 1000) requestAnimationFrame(step);
        else resolve();
      };
      requestAnimationFrame(step);
    });
    return { frames: r.info.render.frame - f0, elapsed: (performance.now() - t0) / 1000 };
  }, SECONDS);
  const quality = await page.evaluate(() => {
    const r = window.__mapRenderer;
    const i = r.info.render;
    return `dpr ${r.getPixelRatio()}, shadows ${r.shadowMap.enabled}, ${i.calls} draw calls, ${Math.round(i.triangles / 1000)}k triangles in the last frame`;
  });
  console.log(
    `${name}: ${(frames / elapsed).toFixed(1)} fps over ${elapsed.toFixed(1)} s (${quality}; GPU: ${gpu})`,
  );
  await browser.close();
}

await measure('Desktop 1280×800', { viewport: { width: 1280, height: 800 } }, 1);
await measure(
  'Desktop 1440×900 Retina (2× DPR)',
  { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 },
  1,
);
await measure('Phone (Pixel 7 emulation, 4× CPU)', { ...devices['Pixel 7'] }, 4);
