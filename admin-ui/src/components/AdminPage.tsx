import { ReactNode, useCallback, useEffect, useState } from 'react';
import {
  Button,
  Page,
  PageSection,
  Tab,
  Tabs,
  TabTitleText,
  Toolbar,
  ToolbarContent,
  ToolbarItem,
} from '@patternfly/react-core';
import type { AdminTabId } from '@/App';
import { adminClient } from '@/api/admin-client';
import { checkExtension, pushRulesToExtension } from '@/bridge/extension';
import { useRedirectRulesQuery, useReplaceRedirectRulesMutation } from '@/hooks/useAdminQueries';

type AdminPageProps = {
  activeTab: AdminTabId;
  onTabChange: (tab: AdminTabId) => void;
  children: ReactNode;
};

export default function AdminPage({ activeTab, onTabChange, children }: AdminPageProps) {
  const [extensionOk, setExtensionOk] = useState<boolean | null>(null);
  const { data: rules = [] } = useRedirectRulesQuery();
  const replaceRules = useReplaceRedirectRulesMutation();
  const refreshExtension = useCallback(async () => {
    const ok = await checkExtension(async () => { await adminClient.extensionHeartbeat(); });
    setExtensionOk(ok);
  }, []);

  useEffect(() => {
    refreshExtension();
    const t = setInterval(refreshExtension, 10000);
    return () => clearInterval(t);
  }, [refreshExtension]);

  const onPushRules = async () => {
    try {
      const toPush = rules.length ? await replaceRules.mutateAsync(rules) : rules;
      const result = await pushRulesToExtension(toPush);
      alert(result.message ?? (result.ok ? 'Pushed rules' : 'Failed'));
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e));
    }
  };


  const getExtensionBadge = (): { className: string; text: string } => {
    if (extensionOk === null) {
      return {
        className: 'admin-page__badge admin-page__badge--muted',
        text: 'Extension: checking…',
      };
    }
    if (extensionOk) {
      return {
        className: 'admin-page__badge admin-page__badge--ok',
        text: 'Extension: connected',
      };
    }
    return {
      className: 'admin-page__badge admin-page__badge--warn',
      text: 'Extension: not connected (load extension & reload this tab)',
    };
  };

  const { className: badgeClass, text: badgeText } = getExtensionBadge();

  return (
    <Page className="admin-page">
      <PageSection className="admin-page__header" padding={{ default: 'noPadding' }}>
        <div className="admin-page__brand">
          <span className="admin-page__logo" aria-hidden>
            ⎈
          </span>
          <h1 className="admin-page__title">K8s API Mocker</h1>
        </div>
        <Toolbar>
          <ToolbarContent>
            <ToolbarItem>
              <span className={badgeClass}>{badgeText}</span>
            </ToolbarItem>
            <ToolbarItem>
              <Button variant="secondary" onClick={onPushRules}>
                Push routes → extension
              </Button>
            </ToolbarItem>
          </ToolbarContent>
        </Toolbar>
      </PageSection>

      <PageSection type="tabs" className="admin-page__tabs" padding={{ default: 'noPadding' }}>
        <Tabs
          component="nav"
          aria-label="Admin views"
          activeKey={activeTab}
          onSelect={(_e, k) => onTabChange(k as AdminTabId)}
          usePageInsets
        >
          <Tab eventKey="traffic" title={<TabTitleText>Traffic</TabTitleText>} />
          <Tab eventKey="routes" title={<TabTitleText>Mock routes</TabTitleText>} />
          <Tab eventKey="routing" title={<TabTitleText>API routing</TabTitleText>} />
          <Tab eventKey="operators" title={<TabTitleText>Operator mocks</TabTitleText>} />
          <Tab eventKey="overrides" title={<TabTitleText>Global overrides</TabTitleText>} />
        </Tabs>
      </PageSection>

      <PageSection className="admin-page__main">{children}</PageSection>
    </Page>
  );
}
