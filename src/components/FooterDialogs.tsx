import { lazy, Suspense, type ComponentType, type RefObject } from 'react';
import AccessibilityStatement from '../legal/AccessibilityStatement';
import CookiePolicy from '../legal/CookiePolicy';
import PrivacyPolicy from '../legal/PrivacyPolicy';
import TermsAndConditions from '../legal/TermsAndConditions';
import WebsiteDesign from '../legal/WebsiteDesign';
import { FOOTER_DIALOGS, type FooterDialog } from './footerItems';
import { SiteDialog } from './SiteDialog';

// The changelog brings a Markdown parser, so it loads only when it is opened.
const Changelog = lazy(() => import('../legal/Changelog'));

const BODIES: Record<FooterDialog, ComponentType> = {
  design: WebsiteDesign,
  changelog: Changelog,
  privacy: PrivacyPolicy,
  terms: TermsAndConditions,
  cookies: CookiePolicy,
  accessibility: AccessibilityStatement,
};

/**
 * Every footer dialog, with its content. Loaded the first time one is opened (SiteFooter), so
 * none of it is on any screen's start-up path (the Game screen's budget, check-bundle.mjs).
 */
export default function FooterDialogs({
  open,
  onClose,
  opener,
}: {
  open: FooterDialog | null;
  onClose: () => void;
  /** The footer button that opened the dialog, which gets focus back on close. */
  opener: RefObject<HTMLElement | null>;
}) {
  return (Object.keys(FOOTER_DIALOGS) as FooterDialog[]).map((key) => {
    const { label, closeLabel } = FOOTER_DIALOGS[key];
    const Body = BODIES[key];
    return (
      <SiteDialog
        key={key}
        open={open === key}
        onClose={onClose}
        title={label}
        closeLabel={closeLabel}
        returnFocusTo={opener}
      >
        <Suspense fallback={<p role="status">Loading…</p>}>
          <Body />
        </Suspense>
      </SiteDialog>
    );
  });
}
