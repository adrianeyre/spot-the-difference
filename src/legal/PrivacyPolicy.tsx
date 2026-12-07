import { ExternalLink } from './ExternalLink';
import { issuesUrl } from './links';
import styles from './legal.module.css';

/** The privacy policy's text, shown in its dialog from the footer. */
export default function PrivacyPolicy() {
  return (
    <>
      <p className={styles.updated}>Last updated: December 2026</p>

      <h3>The short version</h3>
      <p>
        Spot the Difference collects no personal data. There is no account, no sign-up, no
        analytics, no tracking, no advertising and no cookies. Your progress never leaves your
        device.
      </p>

      <h3>What stays on your device</h3>
      <p>
        The game keeps your progress in your browser&apos;s local storage, on this device only:
        which levels are unlocked, your best scores, stars and badges, your play statistics, whether
        sound is on, whether you have seen How to play, and your avatar. It is never sent anywhere.
        The <strong>Cookie Policy</strong> lists exactly what is stored.
      </p>

      <h3>Hosting</h3>
      <p>
        The site is a set of static files served by GitHub Pages. Like any web server, GitHub
        receives your IP address and browser details when your browser asks for the files, and may
        keep them in its logs for security. That is covered by the{' '}
        <ExternalLink href="https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement">
          GitHub General Privacy Statement
        </ExternalLink>
        . The game itself loads nothing from any other site: its fonts, pictures, 3D scenery and
        sounds are all part of it.
      </p>

      <h3>Your rights</h3>
      <p>
        Because nothing about you is collected, there is nothing for us to give you, correct or
        delete. To remove your progress, use <strong>Reset progress</strong> in Settings, or clear
        this site&apos;s data in your browser.
      </p>

      <h3>Children</h3>
      <p>The game is suitable for all ages and collects nothing from anyone, children included.</p>

      <h3>Changes and questions</h3>
      <p>
        Any change to this policy is listed in the changelog (the version in the footer). For
        questions, please <ExternalLink href={issuesUrl}>open an issue on GitHub</ExternalLink>.
      </p>
    </>
  );
}
