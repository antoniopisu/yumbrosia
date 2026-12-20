import { lazy, Suspense, useDeferredValue, useEffect, type ComponentType } from 'react';
import { Redirect, Route, Router, Switch, useLocation } from 'wouter';
import { useHashLocation } from 'wouter/use-hash-location';
import { useProfile } from '../data/hooks';
import { InstallGuide, InstallGuideContent } from '../features/install/InstallGuide';
import { BackToProfile } from '../features/profile/BackToProfile';
import { TodayScreen } from '../features/today/TodayScreen';
import { useToday } from '../services/clock';
import { ensurePersistOnce } from '../services/storage';
import { preloadable, preloadLater, startPreloading } from '../ui/preloadable';
import { Screen } from '../ui/Screen';
import { Toaster } from '../ui/toast';
import { ErrorBoundary } from './ErrorBoundary';
import { TabBar } from './TabBar';
import { UpdateBanner } from './UpdateBanner';
import { useInstallGate } from './useInstallGate';
import { useScrollMemory } from './useScrollMemory';

/**
 * Le schermate diverse da Oggi non sono nel codice iniziale: l'avvio resta leggero. Dopo l'avvio si caricano in
 * sottofondo, in quest'ordine (prima i tab), così al primo tocco sono già pronte. Tutti i pezzi sono nella cache
 * del service worker, quindi funzionano anche offline.
 */
function page<K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K): ComponentType {
  return preloadable(() => load().then((m) => m[name]));
}

const DiaryScreen = page(() => import('../features/diary/DiaryScreen'), 'DiaryScreen');
const AddScreen = page(() => import('../features/add/AddScreen'), 'AddScreen');
// Banca dati svizzera e indice di ricerca pronti prima di aprire Aggiungi.
preloadLater(() => import('../data/catalog').then((m) => m.warmFoodCatalog()));
const ProgressScreen = page(() => import('../features/progress/ProgressScreen'), 'ProgressScreen');
const ProfileScreen = page(() => import('../features/profile/ProfileScreen'), 'ProfileScreen');
const CustomFoodEditor = page(() => import('../features/foods/CustomFoodEditor'), 'CustomFoodEditor');
const RecipeEditor = page(() => import('../features/recipes/RecipeEditor'), 'RecipeEditor');
const RecipesScreen = page(() => import('../features/recipes/RecipeEditor'), 'RecipesScreen');
const ProfileDataScreen = page(() => import('../features/profile/ProfileDataScreen'), 'ProfileDataScreen');
const GoalsScreen = page(() => import('../features/profile/GoalsScreen'), 'GoalsScreen');
const WeightGoalScreen = page(() => import('../features/profile/WeightGoalScreen'), 'WeightGoalScreen');
const MealsScreen = page(() => import('../features/profile/ListsScreens'), 'MealsScreen');
const CustomFoodsScreen = page(() => import('../features/profile/ListsScreens'), 'CustomFoodsScreen');
const SourcesScreen = page(() => import('../features/profile/ListsScreens'), 'SourcesScreen');
const SavedMealsScreen = page(() => import('../features/savedMeals/SavedMeals'), 'SavedMealsScreen');
const BackupScreen = page(() => import('../features/backup/BackupScreen'), 'BackupScreen');
const PrivacyScreen = page(() => import('../features/profile/PrivacyScreen'), 'PrivacyScreen');
// Serve solo al primo avvio: niente caricamento in sottofondo.
const Onboarding = lazy(() => import('../features/onboarding/Onboarding').then((m) => ({ default: m.Onboarding })));

/**
 * Posizione differita: React disegna la schermata nuova in secondo piano e, se il suo codice non è ancora
 * arrivato, lascia visibile quella di prima invece di mostrare "Caricamento…".
 */
function useSmoothHashLocation(...args: Parameters<typeof useHashLocation>): [string, ReturnType<typeof useHashLocation>[1]] {
  const [location, navigate] = useHashLocation(...args);
  return [useDeferredValue(location), navigate];
}

function InstallInfoScreen() {
  return (
    <Screen title="Installazione" leading={<BackToProfile />}>
      <InstallGuideContent />
    </Screen>
  );
}

/** Mentre una schermata si carica: spazio della stessa forma, annunciato a VoiceOver. */
function Loading() {
  return (
    <main className="mx-auto w-full max-w-xl px-4 pt-[calc(env(safe-area-inset-top)+0.75rem)]" aria-busy="true">
      <div className="h-10 w-40 animate-pulse rounded-lg bg-surface-2 motion-reduce:animate-none" />
      <p className="sr-only" role="status">
        Caricamento…
      </p>
    </main>
  );
}

function Routes() {
  return (
    <Suspense fallback={<Loading />}>
      <Switch>
        <Route path="/" component={TodayScreen} />
        <Route path="/diario" component={DiaryScreen} />
        <Route path="/diario/:date" component={DiaryScreen} />
        <Route path="/aggiungi" component={AddScreen} />
        <Route path="/aggiungi/:meal/:date" component={AddScreen} />
        <Route path="/alimenti/nuovo" component={CustomFoodEditor} />
        <Route path="/alimenti/nuovo/codice/:barcode" component={CustomFoodEditor} />
        <Route path="/alimenti/nuovo/:name" component={CustomFoodEditor} />
        <Route path="/alimenti/:id" component={CustomFoodEditor} />
        <Route path="/ricette/nuova" component={RecipeEditor} />
        <Route path="/ricette/:id" component={RecipeEditor} />
        <Route path="/progressi" component={ProgressScreen} />
        <Route path="/profilo" component={ProfileScreen} />
        <Route path="/profilo/dati" component={ProfileDataScreen} />
        <Route path="/profilo/obiettivi" component={GoalsScreen} />
        <Route path="/profilo/peso" component={WeightGoalScreen} />
        <Route path="/profilo/pasti" component={MealsScreen} />
        <Route path="/profilo/alimenti" component={CustomFoodsScreen} />
        <Route path="/profilo/fonti" component={SourcesScreen} />
        <Route path="/profilo/backup" component={BackupScreen} />
        <Route path="/profilo/ricette" component={RecipesScreen} />
        <Route path="/profilo/pasti-salvati" component={SavedMealsScreen} />
        <Route path="/profilo/privacy" component={PrivacyScreen} />
        <Route path="/profilo/installazione" component={InstallInfoScreen} />
        <Route>
          <Redirect to="/" replace />
        </Route>
      </Switch>
    </Suspense>
  );
}

function Shell() {
  const profile = useProfile();
  const [location] = useLocation();
  // Al cambio di giorno (mezzanotte o app riaperta il mattino dopo) si ridisegna tutto con la data nuova.
  useToday();
  useScrollMemory(location);
  useEffect(() => {
    void ensurePersistOnce();
  }, []);
  const ready = Boolean(profile);
  useEffect(() => {
    if (ready) startPreloading();
  }, [ready]);

  if (profile === undefined) return <Loading />;
  return (
    <>
      {profile === null ? (
        <Suspense fallback={<Loading />}>
          <Onboarding />
        </Suspense>
      ) : (
        <>
          <ErrorBoundary>
            <Routes />
          </ErrorBoundary>
          <TabBar />
        </>
      )}
      <Toaster />
      <UpdateBanner />
    </>
  );
}

export function App() {
  const gate = useInstallGate();
  if (gate.state === 'loading') return <Loading />;
  if (gate.state === 'guide') return <InstallGuide onContinueInBrowser={gate.continueInBrowser} />;
  return (
    <Router hook={useSmoothHashLocation}>
      <Shell />
    </Router>
  );
}
