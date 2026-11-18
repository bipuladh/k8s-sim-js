import { Suspense, lazy, useState } from 'react';
import { Spinner } from '@patternfly/react-core';
import AdminPage from './components/AdminPage';

const TrafficTab = lazy(() => import('./components/TrafficTab'));
const MockRoutesTab = lazy(() => import('./components/MockRoutesTab'));
const TrafficRoutingTab = lazy(() => import('./components/TrafficRoutingTab'));
const OperatorMocksTab = lazy(() => import('./components/OperatorMocksTab'));
const OverridesTab = lazy(() => import('./components/OverridesTab'));

export type AdminTabId = 'traffic' | 'routes' | 'routing' | 'operators' | 'overrides';

function TabFallback() {
  return (
    <div className="admin-page__empty">
      <Spinner size="lg" />
    </div>
  );
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AdminTabId>('traffic');

  return (
    <AdminPage activeTab={activeTab} onTabChange={setActiveTab}>
      <Suspense fallback={<TabFallback />}>
        {activeTab === 'traffic' && <TrafficTab onNavigateToRoutes={() => setActiveTab('routes')} />}
        {activeTab === 'routes' && <MockRoutesTab />}
        {activeTab === 'routing' && <TrafficRoutingTab />}
        {activeTab === 'operators' && (
          <OperatorMocksTab
            onNavigateToRoutes={() => setActiveTab('routes')}
            onNavigateToRouting={() => setActiveTab('routing')}
          />
        )}
        {activeTab === 'overrides' && <OverridesTab />}
      </Suspense>
    </AdminPage>
  );
}
