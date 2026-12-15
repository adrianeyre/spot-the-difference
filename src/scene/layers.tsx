import type { ReactNode } from 'react';
import type { BackdropTransform } from '../generator/view';

/**
 * A backdrop layer (PRD 0002 V8). In the standard view it adds nothing to the markup, so Classic
 * backdrops render exactly as before; in a shifted view it moves its content with the layer's
 * transform.
 */
export function layer(
  layers: BackdropTransform | null | undefined,
  which: keyof BackdropTransform,
  children: ReactNode,
): ReactNode {
  if (!layers) return <>{children}</>;
  return (
    <g transform={layers[which]} data-layer={which}>
      {children}
    </g>
  );
}
