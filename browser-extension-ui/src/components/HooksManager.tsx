import React from 'react';
import {
  PageSection,
  Title,
  EmptyState,
  EmptyStateIcon,
  EmptyStateBody,
} from '@patternfly/react-core';
import { CodeIcon } from '@patternfly/react-icons';

interface HooksManagerProps {
  mockServerUrl: string;
}

export const HooksManager: React.FC<HooksManagerProps> = ({ mockServerUrl }) => {
  return (
    <PageSection>
      <Title headingLevel="h1" size="2xl" style={{ marginBottom: '1rem' }}>
        Admission Hooks
      </Title>
      <EmptyState>
        <EmptyStateIcon icon={CodeIcon} />
        <Title headingLevel="h2" size="lg">
          Hooks Manager
        </Title>
        <EmptyStateBody>
          This component is under development. It will allow you to:
          <ul style={{ textAlign: 'left', marginTop: '1rem' }}>
            <li>Create validating and mutating admission webhooks</li>
            <li>Write JavaScript code to intercept resource operations</li>
            <li>Configure hook phases (PreCreate, PostCreate, PreUpdate, etc.)</li>
            <li>Test hooks with sample resources</li>
            <li>View hook execution logs and errors</li>
          </ul>
        </EmptyStateBody>
      </EmptyState>
    </PageSection>
  );
};
