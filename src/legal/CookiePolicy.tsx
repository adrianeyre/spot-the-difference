import { STORAGE_KEY } from '../persistence/schema';
import styles from './legal.module.css';

const storage = [
  {
    name: STORAGE_KEY,
    kind: 'Local storage',
    purpose:
      'Your progress and settings: unlocked levels, best scores, stars, badges, play statistics, sound on or off, whether you have seen How to play, and your avatar.',
    lasts: "Until you reset progress or clear this site's data",
  },
] as const;

/** The cookie policy's text, shown in its dialog from the footer. */
export default function CookiePolicy() {
  return (
    <>
      <p className={styles.updated}>Last updated: December 2026</p>

      <h3>No cookies</h3>
      <p>
        Spot the Difference sets no cookies, and nothing is used for analytics, tracking or
        advertising. It keeps one item in your browser&apos;s local storage so that your progress is
        still there next time. That is strictly necessary for the game you asked to play, so it
        needs no consent, and it never leaves your device.
      </p>

      <h3>What is stored</h3>
      <div className={styles.tableScroll} role="region" aria-label="Stored items" tabIndex={0}>
        <table>
          <caption>Browser storage Spot the Difference uses</caption>
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Type</th>
              <th scope="col">Purpose</th>
              <th scope="col">How long</th>
            </tr>
          </thead>
          <tbody>
            {storage.map(({ name, kind, purpose, lasts }) => (
              <tr key={name}>
                <th scope="row">
                  <code>{name}</code>
                </th>
                <td>{kind}</td>
                <td>{purpose}</td>
                <td>{lasts}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3>Removing it</h3>
      <p>
        Use <strong>Reset progress</strong> in Settings, or clear this site&apos;s data in your
        browser. If your browser blocks storage, the game still works; your progress lasts only
        until you close the tab, and the game tells you so once.
      </p>
    </>
  );
}
