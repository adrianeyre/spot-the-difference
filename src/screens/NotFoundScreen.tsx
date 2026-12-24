import { lazy, Suspense } from 'react';
import { Screen } from '../components/Screen';
import { LinkButton } from '../components/Button';
import styles from './NotFoundScreen.module.css';

// A Stageshow still of a rendered level with something missing, loaded on demand.
const NotFoundArt = lazy(() => import('../showcase/NotFoundArt'));

export default function NotFoundScreen() {
  return (
    <Screen title="Page not found" back={{ href: '#/', label: 'Home' }}>
      <div className={styles.body}>
        <div className={styles.art} aria-hidden="true">
          <Suspense fallback={null}>
            <NotFoundArt />
          </Suspense>
        </div>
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
