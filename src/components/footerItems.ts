/** The dialogs the site footer opens, in footer order: the design credit, the changelog (from
 * the version) and the policies. Their content lives in FooterDialogs, loaded on first use. */
export const FOOTER_DIALOGS = {
  design: { label: 'Website design', closeLabel: 'Close website design' },
  changelog: { label: 'Changelog', closeLabel: 'Close changelog' },
  privacy: { label: 'Privacy Policy', closeLabel: 'Close privacy policy' },
  terms: { label: 'Terms and Conditions', closeLabel: 'Close terms and conditions' },
  cookies: { label: 'Cookie Policy', closeLabel: 'Close cookie policy' },
  accessibility: { label: 'Accessibility', closeLabel: 'Close accessibility statement' },
} as const;

export type FooterDialog = keyof typeof FOOTER_DIALOGS;
