import { useMemo, useState } from 'react';
import { CATEGORIES, OPTIONS_BY_ID, type CategoryId } from '../../avatar/catalogue';
import { normaliseConfig } from '../../avatar/config';
import type { AvatarAnimation } from './assemble';
import AvatarStage from './AvatarStage';

/**
 * Developer-only: renders one avatar for screenshot tests (#/dev/avatar/<ids>/<animation>), where
 * <ids> is a comma-separated list of option ids; unspecified categories use defaults.
 */
export default function AvatarPreview({ ids, animation }: { ids: string; animation: string }) {
  const config = useMemo(() => {
    const options: Partial<Record<CategoryId, string>> = {};
    for (const id of ids.split(',')) {
      const o = OPTIONS_BY_ID.get(id);
      if (o) options[o.category] = id;
    }
    return normaliseConfig({ version: 1, options });
  }, [ids]);
  const [ready, setReady] = useState(false);
  const anim = (
    ['idle', 'walk', 'cheer', 'wave'].includes(animation) ? animation : 'idle'
  ) as AvatarAnimation;
  return (
    <main
      id="main"
      data-avatar-ready={ready ? 'true' : undefined}
      style={{ width: '100vw', height: '100dvh', background: '#efe9dc' }}
    >
      <h1 className="visually-hidden">Avatar preview</h1>
      <AvatarStage
        config={config}
        animation={anim}
        label={CATEGORIES.map((c) => OPTIONS_BY_ID.get(config[c.id])?.name).join(', ')}
        reducedMotion={anim === 'idle'}
        onReady={() => setTimeout(() => setReady(true), 300)}
      />
    </main>
  );
}
