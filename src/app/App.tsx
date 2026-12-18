import { useEffect } from 'react';
import { Redirect, Route, Router, Switch } from 'wouter';
import { useHashLocation } from 'wouter/use-hash-location';
import { AddScreen } from '../features/add/AddScreen';
import { DiaryScreen } from '../features/diary/DiaryScreen';
import { InstallGuide, InstallGuideContent } from '../features/install/InstallGuide';
import { PrivacyScreen, BackToProfile } from '../features/profile/PrivacyScreen';
import { ProfileScreen } from '../features/profile/ProfileScreen';
import { ProgressScreen } from '../features/progress/ProgressScreen';
import { TodayScreen } from '../features/today/TodayScreen';
import { ensurePersistOnce } from '../services/storage';
import { Screen } from '../ui/Screen';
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

function Shell() {
  useEffect(() => {
    void ensurePersistOnce();
  }, []);

  return (
    <>
      <Switch>
        <Route path="/" component={TodayScreen} />
        <Route path="/diario" component={DiaryScreen} />
        <Route path="/diario/:date" component={DiaryScreen} />
        <Route path="/aggiungi" component={AddScreen} />
        <Route path="/progressi" component={ProgressScreen} />
        <Route path="/profilo" component={ProfileScreen} />
        <Route path="/profilo/privacy" component={PrivacyScreen} />
        <Route path="/profilo/installazione" component={InstallInfoScreen} />
        <Route>
          <Redirect to="/" replace />
        </Route>
      </Switch>
      <UpdateBanner />
      <TabBar />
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
