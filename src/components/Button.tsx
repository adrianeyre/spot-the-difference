import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from 'react';
import styles from './Button.module.css';
import { unlockAudio } from '../audio/sfx';

export type ButtonVariant = 'primary' | 'secondary' | 'accent' | 'danger' | 'ghost' | 'plain';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface Common {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: boolean;
  children: ReactNode;
}

function cls(variant: ButtonVariant, size: ButtonSize, icon: boolean, extra?: string) {
  return [
    styles.button,
    variant !== 'plain' ? styles[variant] : '',
    size !== 'md' ? styles[size] : '',
    icon ? styles.icon : '',
    extra ?? '',
  ]
    .filter(Boolean)
    .join(' ');
}

/** Calm button with a subtle 1px press (H6); motion is disabled under reduced motion. */
export function Button({
  variant = 'plain',
  size = 'md',
  icon = false,
  className,
  type = 'button',
  onClick,
  ...rest
}: Common & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type}
      className={cls(variant, size, icon, className)}
      onClick={(e) => {
        unlockAudio();
        onClick?.(e);
      }}
      {...rest}
    />
  );
}

/** A navigation link styled as a button (keeps link semantics for routes). */
export function LinkButton({
  variant = 'plain',
  size = 'md',
  icon = false,
  className,
  onClick,
  ...rest
}: Common & AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  return (
    <a
      className={cls(variant, size, icon, className)}
      onClick={(e) => {
        unlockAudio();
        onClick?.(e);
      }}
      {...rest}
    />
  );
}
