import React from 'react';
import {
  PageSection,
  Title,
  EmptyState,
  EmptyStateIcon,
  EmptyStateBody,
} from '@patternfly/react-core';
import { DatabaseIcon } from '@patternfly/react-icons';

interface ResourcesViewerProps {
  mockServerUrl: string;
}

export const ResourcesViewer: React.FC<ResourcesViewerProps> = ({ mockServerUrl }) => {
  return (
    <PageSection>
      <Title headingLevel="h1" size="2xl" style={{ marginBottom: '1rem' }}>
        Resources
      </Title>
      <EmptyState>
        <EmptyStateIcon icon={DatabaseIcon} />
        <Title headingLevel="h2" size="lg">
          Resources Viewer
        </Title>
        <EmptyStateBody>
          This component is under development. It will allow you to:
          <ul style={{ textAlign: 'left', marginTop: '1rem' }}>
            <li>Browse all Kubernetes resources (Pods, Deployments, Services, etc.)</li>
            <li>Filter resources by namespace, kind, and labels</li>
            <li>View resource details and YAML definitions</li>
            <li>Create, edit, and delete resources</li>
            <li>Export/import resources in YAML format</li>
          </ul>
        </EmptyStateBody>
      </EmptyState>
    </PageSection>
  );
};
