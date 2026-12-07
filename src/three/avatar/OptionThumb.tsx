import { useEffect, useState, type ReactNode } from 'react';
import type { ThumbRequest } from '../../avatar/thumbs';
import { cachedThumbnail, requestThumbnail, retainThumbnails } from './thumbnails';

/**
 * An avatar option's 3D thumbnail (AV5): shows `fallback` until the image is rendered, then the
 * image. Decorative: the option button carries the accessible name.
 */
export default function OptionThumb({
  request,
  className,
  fallback,
}: {
  request: ThumbRequest;
  className?: string;
  fallback?: ReactNode;
}) {
  const [shown, setShown] = useState<{ key: string; url: string } | null>(() => {
    const url = cachedThumbnail(request.key);
    return url ? { key: request.key, url } : null;
  });
  useEffect(() => retainThumbnails(), []);
  useEffect(() => {
    const key = request.key;
    return requestThumbnail(request, (url) => setShown({ key, url }));
    // The key identifies the request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request.key]);
  // Keep the previous image while a changed request renders, so the grid doesn't flash.
  if (!shown) return <>{fallback}</>;
  return (
    <img
      src={shown.url}
      alt=""
      draggable={false}
      className={className}
      data-thumb={shown.key === request.key ? 'ready' : 'stale'}
    />
  );
}
