import { lazy, Suspense } from 'react';
import { Screen } from '../components/Screen';
import { LinkButton } from '../components/Button';
import { REALISTIC_LEVELS } from '../realistic/flag';
import styles from './NotFoundScreen.module.css';

// A Stageshow still of a rendered level with something missing, loaded on demand. A build without
// realistic levels leaves it out (PRD 0003 RO1).
const NotFoundArt = lazy(() => import('../showcase/NotFoundArt'));

export default function NotFoundScreen() {
  return (
    <Screen title="Page not found" back={{ href: '#/', label: 'Home' }}>
      <div className={styles.body}>
        {REALISTIC_LEVELS && (
          <div className={styles.art} aria-hidden="true">
            <Suspense fallback={null}>
              <NotFoundArt />
            </Suspense>
          </div>
        )}
        <p className={styles.text}>Something’s missing here: there’s no page at this address.</p>
        <p>
          <LinkButton variant="primary" href="#/">
            Go home
          </LinkButton>
        </p>
      </div>
    </Screen>
  );
}
