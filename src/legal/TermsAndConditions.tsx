import { ExternalLink } from './ExternalLink';
import { issuesUrl } from './links';
import styles from './legal.module.css';

/** The terms and conditions' text, shown in its dialog from the footer. */
export default function TermsAndConditions() {
  return (
    <>
      <p className={styles.updated}>Last updated: December 2026</p>

      <h3>Using the game</h3>
      <p>
        Spot the Difference is free to play in your web browser for your own enjoyment. You need no
        account, and there are no purchases, subscriptions or adverts. By playing, you agree to
        these terms.
      </p>

      <h3>Fair use</h3>
      <p>
        Please don&apos;t try to disrupt the site, or present the game or its artwork as your own.
        Third-party fonts and 3D scenery are used under their own licences, listed under Website
        design in the footer.
      </p>

      <h3>Your progress</h3>
      <p>
        Progress is stored only in your browser. It can be lost if you clear your browser&apos;s
        data, use a private window, or switch device, and it cannot be recovered for you. Levels can
        change between versions; when one does, its best score is cleared but it stays completed and
        unlocked.
      </p>

      <h3>No warranty</h3>
      <p>
        The game is provided &ldquo;as is&rdquo;, without warranty of any kind. We aim to keep it
        available and working, but can&apos;t promise it will always be either. To the extent the
        law allows, we are not liable for any loss arising from its use. Nothing in these terms
        limits rights you have that cannot be limited by law.
      </p>

      <h3>Changes</h3>
      <p>
        These terms may change as the game does; changes are listed in the changelog (the version in
        the footer). They are governed by the laws of England and Wales.
      </p>

      <h3>Contact</h3>
      <p>
        To report a problem or ask a question,{' '}
        <ExternalLink href={issuesUrl}>open an issue on GitHub</ExternalLink>.
      </p>
    </>
  );
}
