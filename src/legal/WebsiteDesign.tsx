import { AUDIO_CREDITS } from '../audio/sfx';
import { SCENERY_CREDITS } from '../world/sceneryCredits';
import { AVATAR_CREDITS, FONT_CREDITS, SOFTWARE_CREDITS } from './credits';
import { ExternalLink } from './ExternalLink';
import { repositoryUrl } from './links';
import styles from './legal.module.css';

/** The footer's design credit: who made the site, its source, and what it is built with. */
export default function WebsiteDesign() {
  return (
    <>
      <p className={styles.updated}>Version {__APP_VERSION__}</p>

      <h3>Design and build</h3>
      <p>
        Spot the Difference was designed and built by adrianeyre. Every level is a 3D scene
        generated in code and rendered as a pair of pictures with Blender; the models and textures
        they use are credited in Settings. The map and badges are generated in code, in the browser.
      </p>
      <p>
        <ExternalLink href={repositoryUrl}>View the source on GitHub</ExternalLink>
      </p>

      <h3>Built with</h3>
      <ul>
        <li>React, TypeScript and Vite; the 3D journey map uses three.js.</li>
        <li>Hosted on GitHub Pages; released automatically with semantic-release.</li>
      </ul>

      <h3>Typefaces</h3>
      <ul>
        {FONT_CREDITS.map((c) => (
          <li key={c.title}>
            <ExternalLink href={c.url}>{c.title}</ExternalLink> by {c.author} ({c.licence}),
            self-hosted.
          </li>
        ))}
      </ul>

      <h3>3D scenery</h3>
      <ul>
        {SCENERY_CREDITS.map((c) => (
          <li key={c.title}>
            <ExternalLink href={c.url}>{c.title}</ExternalLink> by {c.author} ({c.licence})
          </li>
        ))}
      </ul>

      <h3>Avatar</h3>
      <ul>
        {AVATAR_CREDITS.map((c) => (
          <li key={c.title}>
            <ExternalLink href={c.url}>{c.title}</ExternalLink> by {c.author} ({c.licence}):{' '}
            {c.detail}.
          </li>
        ))}
      </ul>

      <h3>Software</h3>
      <ul>
        {SOFTWARE_CREDITS.map((c) => (
          <li key={c.title}>
            <ExternalLink href={c.url}>{c.title}</ExternalLink> ({c.licence})
          </li>
        ))}
      </ul>

      <h3>Sound</h3>
      <ul>
        {AUDIO_CREDITS.map((c) => (
          <li key={c.title}>
            <strong>{c.title}</strong>: {c.detail}
          </li>
        ))}
      </ul>
    </>
  );
}
