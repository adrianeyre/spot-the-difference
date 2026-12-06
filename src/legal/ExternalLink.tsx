import type { ReactNode } from 'react';

/** A link that opens in a new tab and says so to screen readers (WCAG 3.2.5 advisory, 2.4.4). */
export function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
      <span className="visually-hidden"> (opens in a new tab)</span>
    </a>
  );
}
