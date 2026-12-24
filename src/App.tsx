import { lazy, Suspense, useEffect } from 'react';
import { navigate, redirectFor, routeMode, useRoute, type Route } from './router/router';
import { useSave } from './state/save';
import { isModeUnlocked, isPlayable } from './progress/progression';
import HomeScreen from './screens/HomeScreen';
import { StorageNotice } from './components/StorageNotice';
import { Loading } from './components/Loading';
import { loadRenderedLevel } from './realistic/rendered';
import { SiteFooter } from './components/SiteFooter';

// Every screen except Home is its own chunk. In particular the Game screen never pulls in 3D code
// (ADR-0006), which scripts/check-bundle.mjs verifies in CI.
const GameScreen = lazy(() => import('./screens/GameScreen'));
const LevelCompleteScreen = lazy(() => import('./screens/LevelCompleteScreen'));
const LevelListScreen = lazy(() => import('./screens/LevelListScreen'));
const MapScreen = lazy(() => import('./screens/MapScreen'));
const SettingsScreen = lazy(() => import('./screens/SettingsScreen'));
const ProgressScreen = lazy(() => import('./screens/ProgressScreen'));
const HeroScreen = lazy(() => import('./screens/HeroScreen'));
const AvatarEditorScreen = lazy(() => import('./screens/AvatarEditorScreen'));
const NotFoundScreen = lazy(() => import('./screens/NotFoundScreen'));
const LandmarkPreview = lazy(() => import('./map/landmarks/LandmarkPreview'));
const AvatarPreview = lazy(() => import('./three/avatar/AvatarPreview'));
const ShowcasePreview = lazy(() => import('./showcase/ShowcasePreview'));
const ViewsPreview = lazy(() => import('./scene/ViewsPreview'));

/** Sends the player on (replacing the history entry), e.g. from a locked Perspective level. */
function Redirect({ to }: { to: Route }) {
  useEffect(() => navigate(to, { replace: true }), [to]);
  return <Loading />;
}

export function App() {
  const route = useRoute();
  const save = useSave();
  // A rendered level's data is asked for as soon as it's opened, while the Game screen's code
  // loads, so its images can start sooner (PRD 0003 N4). The Game screen reports a failure.
  const playMode = route.name === 'play' ? routeMode(route) : null;
  const playLevel = route.name === 'play' ? route.level : null;
  useEffect(() => {
    if (playMode && playLevel !== null) loadRenderedLevel(playMode, playLevel).catch(() => {});
  }, [playMode, playLevel]);
  const redirect = redirectFor(
    route,
    (level, mode) => isPlayable(save, level, mode),
    (mode) => isModeUnlocked(save, mode),
  );
  let screen;
  if (redirect) {
    screen = <Redirect to={redirect} />;
  } else
    switch (route.name) {
      case 'home':
        screen = <HomeScreen />;
        break;
      case 'map':
        screen = <MapScreen />;
        break;
      case 'levels':
        screen = <LevelListScreen />;
        break;
      case 'play':
        screen = <GameScreen level={route.level} mode={routeMode(route)} />;
        break;
      case 'complete':
        screen = <LevelCompleteScreen level={route.level} mode={routeMode(route)} />;
        break;
      case 'progress':
        screen = <ProgressScreen />;
        break;
      case 'hero':
        screen = <HeroScreen next={route.next} />;
        break;
      case 'avatar':
        screen = <AvatarEditorScreen next={route.next} />;
        break;
      case 'settings':
        screen = <SettingsScreen />;
        break;
      case 'dev-landmark':
        screen = <LandmarkPreview level={route.level} />;
        break;
      case 'dev-avatar':
        screen = <AvatarPreview ids={route.ids} animation={route.animation} />;
        break;
      case 'dev-showcase':
        screen = <ShowcasePreview demo={route.demo} />;
        break;
      case 'dev-views':
        screen = <ViewsPreview mode={route.mode} level={route.level} />;
        break;
      default:
        screen = <NotFoundScreen />;
    }
  return (
    <>
      <a
        className="skip-link"
        href="#main"
        onClick={(e) => {
          // Every screen's <main id="main"> takes focus (tabIndex -1), so keyboard and screen
          // reader users land on the content itself (WCAG 2.4.1).
          const main = document.getElementById('main');
          if (!main) return;
          e.preventDefault();
          main.focus();
          main.scrollIntoView({ block: 'start' });
        }}
      >
        Skip to content
      </a>
      <Suspense fallback={<Loading />}>{screen}</Suspense>
      <StorageNotice />
      {/* The developer-only landmark preview is screenshot-tested full-screen, without it. */}
      {route.name !== 'dev-landmark' &&
        route.name !== 'dev-showcase' &&
        route.name !== 'dev-views' && <SiteFooter />}
    </>
  );
}
