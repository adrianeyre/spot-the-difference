import { ExternalLink } from './ExternalLink';
import { issuesUrl } from './links';
import styles from './legal.module.css';

/** The accessibility statement's text, shown in its dialog from the footer. */
export default function AccessibilityStatement() {
  return (
    <>
      <p className={styles.updated}>Last reviewed: December 2026</p>

      <div className={styles.status}>
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
          <path
            d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6l7-3zM8.5 12l2.5 2.5 4.5-5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <p>
          <strong>Conformance status:</strong> Spot the Difference is built to meet the Web Content
          Accessibility Guidelines (WCAG) 2.2 at <strong>Level AA</strong>.
        </p>
      </div>

      <h3>What we have done</h3>
      <ul>
        <li>
          <strong>Keyboard access</strong>: every screen, menu and dialog works with a keyboard
          alone, with a clear focus outline that is never hidden behind the footer or other content.
          A &ldquo;Skip to content&rdquo; link leads each page.
        </li>
        <li>
          <strong>Playing without a mouse</strong>: each picture can be focused, and a crosshair is
          moved with the arrow keys (hold Shift for larger steps); Enter or Space checks that spot.
          There is no time limit, and the game pauses itself when you switch tabs.
        </li>
        <li>
          <strong>The 3D journey map</strong>: every level can also be chosen from the list view,
          and the map has on-screen buttons to pan and zoom, so no dragging or pinching is needed.
        </li>
        <li>
          <strong>Screen readers</strong>: every screen has its own title, one main heading and
          labelled landmarks; finds, misses, the score and level completion are announced as they
          happen.
        </li>
        <li>
          <strong>Colour and contrast</strong>: text has at least 4.5:1 contrast with its
          background, and controls, icons and focus outlines at least 3:1. Nothing is shown by
          colour alone.
        </li>
        <li>
          <strong>Motion</strong>: animations are short and calm, and switched off when your device
          asks for reduced motion. The moving scene behind the home screen has a pause button.
          Nothing flashes.
        </li>
        <li>
          <strong>Sound</strong>: only short effects, after something you do; never music, never on
          its own. Sound can be turned off in Settings or the pause menu.
        </li>
        <li>
          <strong>Zoom and reflow</strong>: screens reflow down to 320 pixels wide and at 400% zoom,
          and text spacing can be changed without losing content.
        </li>
        <li>
          <strong>Target sizes</strong>: every control is at least 24 by 24 pixels, and most are 44
          by 44.
        </li>
        <li>
          <strong>Checked automatically</strong>: every screen and dialog is checked with the
          axe-core accessibility engine, and keyboard use and focus are checked in a real browser,
          by the end-to-end tests.
        </li>
      </ul>

      <h3>Known limitations</h3>
      <ul>
        <li>
          Finding differences is, by its nature, a visual puzzle; the pictures themselves cannot be
          described to a screen reader without giving the answers away.
        </li>
        <li>
          The 3D map and home scene need WebGL. Without it, a still picture is shown instead and the
          list view works as usual.
        </li>
      </ul>

      <h3>Feedback</h3>
      <p>
        If something is hard to use, please{' '}
        <ExternalLink href={issuesUrl}>open an issue on GitHub</ExternalLink>, saying what you were
        trying to do, and with which browser and assistive technology.
      </p>
    </>
  );
}
