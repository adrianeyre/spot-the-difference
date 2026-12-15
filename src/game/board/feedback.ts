import { useCallback, useEffect, useRef, useState } from 'react';

import type { Panel } from '../hitTest';

export type { Panel };

export interface Feedback {
  key: number;
  panel: Panel;
  x: number;
  y: number;
  kind: 'find' | 'miss';
  label: string;
}

/** Keeps transient feedback for ~1 s (B6, B7). */
export function useFeedback(): [Feedback[], (f: Omit<Feedback, 'key'>) => void, () => void] {
  const [items, setItems] = useState<Feedback[]>([]);
  const next = useRef(0);
  const timers = useRef(new Set<number>());
  useEffect(() => {
    const t = timers.current;
    return () => t.forEach((id) => window.clearTimeout(id));
  }, []);
  const add = useCallback((f: Omit<Feedback, 'key'>) => {
    const key = next.current++;
    setItems((xs) => [...xs, { ...f, key }]);
    const id = window.setTimeout(() => {
      timers.current.delete(id);
      setItems((xs) => xs.filter((x) => x.key !== key));
    }, 1000);
    timers.current.add(id);
  }, []);
  const clear = useCallback(() => setItems([]), []);
  return [items, add, clear];
}
