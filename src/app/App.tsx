import { useEffect } from 'react';
import { Redirect, Route, Router, Switch } from 'wouter';
import { useHashLocation } from 'wouter/use-hash-location';
import { useProfile } from '../data/hooks';
import { AddScreen } from '../features/add/AddScreen';
import { BackupScreen } from '../features/backup/BackupScreen';
import { DiaryScreen } from '../features/diary/DiaryScreen';
import { RecipeEditor, RecipesScreen } from '../features/recipes/RecipeEditor';
import { SavedMealsScreen } from '../features/savedMeals/SavedMeals';
import { CustomFoodEditor } from '../features/foods/CustomFoodEditor';
import { InstallGuide, InstallGuideContent } from '../features/install/InstallGuide';
import { Onboarding } from '../features/onboarding/Onboarding';
import { GoalsScreen } from '../features/profile/GoalsScreen';
import { CustomFoodsScreen, MealsScreen, SourcesScreen } from '../features/profile/ListsScreens';
import { BackToProfile, PrivacyScreen } from '../features/profile/PrivacyScreen';
import { ProfileDataScreen } from '../features/profile/ProfileDataScreen';
import { ProfileScreen } from '../features/profile/ProfileScreen';
import { WeightGoalScreen } from '../features/profile/WeightGoalScreen';
import { ProgressScreen } from '../features/progress/ProgressScreen';
import { TodayScreen } from '../features/today/TodayScreen';
import { ensurePersistOnce } from '../services/storage';
import { Screen } from '../ui/Screen';
import { Toaster } from '../ui/toast';
import { TabBar } from './TabBar';
import { UpdateBanner } from './UpdateBanner';
import { useInstallGate } from './useInstallGate';

function InstallInfoScreen() {
  return (
    <Screen title="Installazione" leading={<BackToProfile />}>
      <InstallGuideContent />
    </Screen>
  );
}

function Routes() {
  return (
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
  );
}

function Shell() {
  const profile = useProfile();
  useEffect(() => {
    void ensurePersistOnce();
  }, []);

  if (profile === undefined) {
    return (
      <p className="sr-only" role="status">
        Caricamento…
      </p>
    );
  }
  return (
    <>
      {profile === null ? (
        <Onboarding />
      ) : (
        <>
          <Routes />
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
  if (gate.state === 'loading') {
    return (
      <p className="sr-only" role="status">
        Caricamento…
      </p>
    );
  }
  if (gate.state === 'guide') return <InstallGuide onContinueInBrowser={gate.continueInBrowser} />;
  return (
    <Router hook={useHashLocation}>
      <Shell />
    </Router>
  );
}
