import type { ComponentType } from 'react';
import GameplayDemo from './GameplayDemo';
import { AvatarTile, BadgeTile, LevelsTile, PerspectiveTile } from './tiles';
import { HowToDemo } from './HowToDemos';
import { NotFoundArt } from './NotFoundArt';

const DEMOS: Record<string, ComponentType> = {
  gameplay: GameplayDemo,
  levels: LevelsTile,
  badge: BadgeTile,
  hero: AvatarTile,
  perspective: PerspectiveTile,
  'howto-1': () => <HowToDemo step={0} />,
  'howto-2': () => <HowToDemo step={1} />,
  'howto-3': () => <HowToDemo step={2} />,
  'howto-perspective-1': () => <HowToDemo step={0} mode="perspective" />,
  'howto-perspective-2': () => <HowToDemo step={1} mode="perspective" />,
  'not-found': NotFoundArt,
};

/** Developer-only (`#/dev/showcase/<name>`): one Stageshow demo alone, for filming and tests. */
export default function ShowcasePreview({ demo }: { demo: string }) {
  const Demo = DEMOS[demo];
  return (
    <main
      id="main"
      tabIndex={-1}
      style={{ padding: 24, display: 'flex', justifyContent: 'center' }}
      data-testid="showcase-preview"
    >
      <div style={{ width: '100%', maxWidth: 1104, display: 'flex', justifyContent: 'center' }}>
        {Demo ? <Demo /> : <p>No demo called “{demo}”.</p>}
      </div>
    </main>
  );
}
