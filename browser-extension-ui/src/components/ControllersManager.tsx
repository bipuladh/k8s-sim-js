import React from 'react';
import {
  PageSection,
  Title,
  EmptyState,
  EmptyStateIcon,
  EmptyStateBody,
} from '@patternfly/react-core';
import { CubesIcon } from '@patternfly/react-icons';

interface ControllersManagerProps {
  mockServerUrl: string;
}

export const ControllersManager: React.FC<ControllersManagerProps> = ({ mockServerUrl }) => {
  return (
    <PageSection>
      <Title headingLevel="h1" size="2xl" style={{ marginBottom: '1rem' }}>
        Controllers
      </Title>
      <EmptyState>
        <EmptyStateIcon icon={CubesIcon} />
        <Title headingLevel="h2" size="lg">
          Controllers Manager
        </Title>
        <EmptyStateBody>
          This component is under development. It will allow you to:
          <ul style={{ textAlign: 'left', marginTop: '1rem' }}>
            <li>View and manage custom JavaScript controllers</li>
            <li>Create new controllers with inline code editor</li>
            <li>Enable/disable controllers dynamically</li>
            <li>Monitor controller execution logs</li>
            <li>Set reconciliation intervals</li>
          </ul>
        </EmptyStateBody>
      </EmptyState>
    </PageSection>
  );
};
