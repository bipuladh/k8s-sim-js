import React, { useState, useEffect } from 'react';
import ReactDOM from 'react-dom/client';
import {
  Page,
  PageSection,
  PageSectionVariants,
  Masthead,
  MastheadMain,
  MastheadBrand,
  MastheadContent,
  Nav,
  NavList,
  NavItem,
  PageSidebar,
  PageSidebarBody,
  Tabs,
  Tab,
  TabTitleText,
  Title,
  Alert,
  Toolbar,
  ToolbarContent,
  ToolbarItem,
  Button,
  Switch,
  TextInput,
} from '@patternfly/react-core';
import { CubesIcon } from '@patternfly/react-icons';
import '@patternfly/react-core/dist/styles/base.css';

import { LogsViewer } from './components/LogsViewer';
import { TerminalPanel } from './components/TerminalPanel';
import { ControllersManager } from './components/ControllersManager';
import { HooksManager } from './components/HooksManager';
import { SettingsPanel } from './components/SettingsPanel';
import { ResourcesViewer } from './components/ResourcesViewer';
import { DashboardHome } from './components/DashboardHome';
import { MetricsViewer } from './components/MetricsViewer';
import { InterceptedRequests } from './components/InterceptedRequests';
import { DashboardAPI } from './api/dashboard-api';

type View = 'home' | 'logs' | 'terminal' | 'controllers' | 'hooks' | 'resources' | 'metrics' | 'requests' | 'settings';

const App: React.FC = () => {
  const [currentView, setCurrentView] = useState<View>('home');
  const [isEnabled, setIsEnabled] = useState(true);
  // Use localhost:8443 for local NestJS server
  const [mockServerUrl, setMockServerUrl] = useState('http://localhost:8443');
  const [connected, setConnected] = useState<boolean | null>(null);

  useEffect(() => {
    // Load config from storage
    chrome.storage.sync.get(['config'], (result) => {
      if (result.config) {
        setIsEnabled(result.config.enabled ?? true);
        setMockServerUrl(result.config.mockServerUrl || 'http://localhost:8443');
      }
    });
    
    // Check connection
    checkConnection();
  }, []);

  const checkConnection = async () => {
    try {
      // Check if local server is running
      const response = await fetch(`${mockServerUrl}/api/v1/namespaces`);
      setConnected(response.ok);
    } catch (error) {
      console.error('Connection check failed:', error);
      setConnected(false);
    }
  };

  const toggleEnabled = async () => {
    const newState = !isEnabled;
    setIsEnabled(newState);
    
    const config = { enabled: newState, mockServerUrl };
    await chrome.storage.sync.set({ config });
    await chrome.runtime.sendMessage({ action: 'updateConfig', config });
  };

  const renderView = () => {
    switch (currentView) {
      case 'home':
        return <DashboardHome mockServerUrl={mockServerUrl} connected={connected} />;
      case 'logs':
        return <LogsViewer mockServerUrl={mockServerUrl} />;
      case 'terminal':
        return <TerminalPanel mockServerUrl={mockServerUrl} />;
      case 'controllers':
        return <ControllersManager mockServerUrl={mockServerUrl} />;
      case 'hooks':
        return <HooksManager mockServerUrl={mockServerUrl} />;
      case 'resources':
        return <ResourcesViewer mockServerUrl={mockServerUrl} />;
      case 'metrics':
        return <MetricsViewer mockServerUrl={mockServerUrl} />;
      case 'requests':
        return <InterceptedRequests mockServerUrl={mockServerUrl} />;
      case 'settings':
        return <SettingsPanel />;
      default:
        return <div>Select a view</div>;
    }
  };

  const Header = (
    <Masthead>
      <MastheadMain>
        <MastheadBrand>
          <CubesIcon style={{ marginRight: '12px', fontSize: '24px' }} />
          <Title headingLevel="h1" size="2xl">
            K8s API Mocker
          </Title>
        </MastheadBrand>
      </MastheadMain>
      <MastheadContent>
        <Toolbar>
          <ToolbarContent>
            <ToolbarItem>
              <Switch
                id="enabled-switch"
                label="Enabled"
                labelOff="Disabled"
                isChecked={isEnabled}
                onChange={toggleEnabled}
              />
            </ToolbarItem>
            <ToolbarItem>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ 
                  width: '10px', 
                  height: '10px', 
                  borderRadius: '50%', 
                  background: connected ? '#3e8635' : '#c9190b',
                  display: 'inline-block'
                }} />
                <span>{connected ? 'Connected' : 'Disconnected'}</span>
              </div>
            </ToolbarItem>
            <ToolbarItem>
              <TextInput
                value={mockServerUrl}
                type="text"
                readOnly
                style={{ width: '250px', fontSize: '12px' }}
              />
            </ToolbarItem>
          </ToolbarContent>
        </Toolbar>
      </MastheadContent>
    </Masthead>
  );

  const Sidebar = (
    <PageSidebar>
      <PageSidebarBody>
        <Nav>
          <NavList>
            <NavItem
              itemId="home"
              isActive={currentView === 'home'}
              onClick={() => setCurrentView('home')}
            >
              🏠 Home
            </NavItem>
            <NavItem
              itemId="logs"
              isActive={currentView === 'logs'}
              onClick={() => setCurrentView('logs')}
            >
              📊 Logs
            </NavItem>
            <NavItem
              itemId="terminal"
              isActive={currentView === 'terminal'}
              onClick={() => setCurrentView('terminal')}
            >
              💻 Terminal
            </NavItem>
            <NavItem
              itemId="controllers"
              isActive={currentView === 'controllers'}
              onClick={() => setCurrentView('controllers')}
            >
              🎮 Controllers
            </NavItem>
            <NavItem
              itemId="hooks"
              isActive={currentView === 'hooks'}
              onClick={() => setCurrentView('hooks')}
            >
              🪝 Hooks
            </NavItem>
            <NavItem
              itemId="resources"
              isActive={currentView === 'resources'}
              onClick={() => setCurrentView('resources')}
            >
              📦 Resources
            </NavItem>
            <NavItem
              itemId="metrics"
              isActive={currentView === 'metrics'}
              onClick={() => setCurrentView('metrics')}
            >
              📈 Metrics
            </NavItem>
            <NavItem
              itemId="requests"
              isActive={currentView === 'requests'}
              onClick={() => setCurrentView('requests')}
            >
              🔍 Requests
            </NavItem>
            <NavItem
              itemId="settings"
              isActive={currentView === 'settings'}
              onClick={() => setCurrentView('settings')}
            >
              ⚙️ Settings
            </NavItem>
          </NavList>
        </Nav>
      </PageSidebarBody>
    </PageSidebar>
  );

  return (
    <Page header={Header} sidebar={Sidebar}>
      <PageSection variant={PageSectionVariants.light}>
        {connected === false && (
          <Alert
            variant="warning"
            title="NestJS Server Not Running"
            style={{ marginBottom: '20px' }}
          >
            Cannot connect to {mockServerUrl}. Make sure the NestJS server is running with: npm run start:dev
          </Alert>
        )}
        {renderView()}
      </PageSection>
    </Page>
  );
};

const root = ReactDOM.createRoot(document.getElementById('root')!);
root.render(<App />);
