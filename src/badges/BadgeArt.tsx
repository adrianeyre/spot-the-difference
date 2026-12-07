import { useEffect, useState } from 'react';
import { BADGES_BY_ID } from './badges';
import { FlatBadge } from './FlatBadge';
import { hasWebGL } from '../platform';
import styles from './BadgeArt.module.css';

type Renderer = typeof import('../three/badges/renderer');
let rendererModule: Promise<Renderer> | null = null;
let loaded: Renderer | null = null;
/** The 3D badge renderer chunk, loaded on first need (PG4); never on the Game screen. */
export function loadBadgeRenderer(): Promise<Renderer> {
  rendererModule ??= import('../three/badges/renderer').then((m) => (loaded = m));
  return rendererModule;
}

/**
 * A badge's medallion image: the cached 3D render when WebGL is available, a skeleton while it
 * renders, and the flat 2D medallion otherwise (BG3, BG11, PG4). Locked badges get CSS greyscale
 * and dimming on the same image (BG4). Decorative; the caller provides the accessible name.
 */
export function BadgeArt({
  id,
  locked,
  className,
}: {
  id: string;
  locked: boolean;
  className?: string;
}) {
  const def = BADGES_BY_ID.get(id);
  const webgl = hasWebGL();
  const [url, setUrl] = useState<string | null | undefined>(() =>
    webgl ? loaded?.cachedBadgeImage(id) : null,
  );
  useEffect(() => {
    if (!webgl || url !== undefined) return;
    let live = true;
    loadBadgeRenderer()
      .then((m) => m.badgeImage(id))
      .then((u) => live && setUrl(u))
      .catch(() => live && setUrl(null));
    return () => {
      live = false;
    };
  }, [id, webgl, url]);
  if (!def) return null;
  const cls = [styles.art, locked ? styles.locked : '', className ?? ''].join(' ');
  if (url === undefined)
    return (
      <span className={[cls, styles.skeleton].join(' ')} aria-hidden="true" data-badge-skeleton />
    );
  if (url === null)
    return (
      <span className={cls} aria-hidden="true">
        <FlatBadge emblem={def.emblem} material={def.material} className={styles.img} />
      </span>
    );
  return (
    <span className={cls} aria-hidden="true">
      <img src={url} alt="" className={styles.img} draggable={false} data-badge-image={id} />
    </span>
  );
}
