import { useEffect } from 'react';
import { LEVEL_COUNT } from '../generator/constants';
import { generateLevel } from '../generator/level';
import type { Mode, Rect } from '../generator/types';
import { IDENTITY_VIEW, type View } from '../generator/view';
import { SceneContent, VIEW_BOX } from './SceneSvg';
import { SceneDefs } from './SceneDefs';
import { useThemeArt } from './themes';

/** Sample views: each part of the view shift alone, then the tiers' indicative turns. */
const SAMPLES: ReadonlyArray<{ label: string; view: View }> = [
  { label: 'Standard view', view: IDENTITY_VIEW },
  { label: 'Slide right', view: { ...IDENTITY_VIEW, slide: 0.3 } },
  { label: 'Turn 10°', view: { ...IDENTITY_VIEW, yaw: 10 } },
  { label: 'Turn −20°', view: { ...IDENTITY_VIEW, yaw: -20 } },
  { label: 'Turn 30°, higher', view: { ...IDENTITY_VIEW, yaw: 30, height: 1.2 } },
  { label: 'Turn −40°, lower, zoom in', view: { slide: 0, yaw: -40, height: 0.8, zoom: 1.12 } },
];

const box = (r: Rect, colour: string, key: number) => (
  <rect
    key={key}
    x={r.x}
    y={r.y}
    width={r.w}
    height={r.h}
    fill="none"
    stroke={colour}
    strokeWidth="3"
    strokeDasharray="8 5"
  />
);

/**
 * Developer-only (`#/dev/views/<mode>/<level>`): one level's scene in several views side by side
 * (ADR-0014). The first row is the level as played: its Original image with each difference's
 * Original-view hit area, and its Altered image with the Altered-view hit areas (a Perspective
 * level's own view). Below are sample views of the same Original scene.
 */
export default function ViewsPreview({ mode, level }: { mode: Mode; level: number }) {
  const valid = Number.isInteger(level) && level >= 1 && level <= LEVEL_COUNT;
  const data = valid ? generateLevel(mode, level) : null;
  const { art } = useThemeArt(data?.theme ?? 'park');
  useEffect(() => {
    document.title = `Views · level ${level}`;
  }, [level]);
  if (!data) return <p>No level {level}.</p>;
  if (!art) return <p>Loading…</p>;
  const cell = (label: string, children: React.ReactNode, key: string) => (
    <figure key={key} style={{ margin: 0 }} data-view={key}>
      <svg viewBox={VIEW_BOX} style={{ width: '100%', display: 'block', borderRadius: 8 }}>
        {children}
      </svg>
      <figcaption style={{ fontSize: 14, padding: '4px 0 12px' }}>{label}</figcaption>
    </figure>
  );
  return (
    <main
      id="main"
      tabIndex={-1}
      style={{ padding: 16, maxWidth: 1400, margin: '0 auto' }}
      data-testid="views-preview"
    >
      <SceneDefs />
      <h1 style={{ fontSize: 20 }}>
        {mode === 'perspective' ? 'Perspective' : 'Classic'} level {level} ({data.theme}
        {data.view ? `, view ${JSON.stringify(data.view)}` : ''})
      </h1>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12 }}>
        {cell(
          'Original image, Original-view hit areas',
          <>
            <SceneContent scene={data.original} />
            {data.differences.map((d) => box(d.hitArea, '#ff2d55', d.id))}
          </>,
          'level-original',
        )}
        {cell(
          'Altered image, Altered-view hit areas',
          <>
            <SceneContent scene={data.altered} view={data.view} />
            {data.differences.map((d) => box(d.altered?.hitArea ?? d.hitArea, '#00c2ff', d.id))}
          </>,
          'level-altered',
        )}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
        {SAMPLES.map((s, i) =>
          cell(s.label, <SceneContent scene={data.original} view={s.view} />, `sample-${i}`),
        )}
      </div>
    </main>
  );
}
