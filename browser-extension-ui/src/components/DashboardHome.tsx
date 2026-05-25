import React from 'react';
import {
  PageSection,
  Title,
  Card,
  CardBody,
  Grid,
  GridItem,
  Text,
  TextContent,
  TextVariants,
} from '@patternfly/react-core';

interface DashboardHomeProps {
  mockServerUrl: string;
  connected: boolean | null;
}

export const DashboardHome: React.FC<DashboardHomeProps> = ({ mockServerUrl, connected }) => {
  return (
    <PageSection>
      <TextContent>
        <Title headingLevel="h1" size="2xl">K8s API Mocker Dashboard</Title>
        <Text component={TextVariants.p}>
          Welcome to the Kubernetes API Mocker browser extension. This dashboard provides
          a complete interface for managing and monitoring your mock Kubernetes environment.
        </Text>
      </TextContent>

      <Grid hasGutter style={{ marginTop: '2rem' }}>
        <GridItem span={6}>
          <Card>
            <CardBody>
              <Title headingLevel="h2" size="lg">📊 Quick Stats</Title>
              <Text component={TextVariants.p}>
                View real-time statistics about your mock K8s cluster, including resource counts,
                active controllers, and system metrics.
              </Text>
            </CardBody>
          </Card>
        </GridItem>

        <GridItem span={6}>
          <Card>
            <CardBody>
              <Title headingLevel="h2" size="lg">🔍 Resources</Title>
              <Text component={TextVariants.p}>
                Browse and manage all Kubernetes resources in your mock cluster including
                Pods, Deployments, Services, and Custom Resources.
              </Text>
            </CardBody>
          </Card>
        </GridItem>

        <GridItem span={6}>
          <Card>
            <CardBody>
              <Title headingLevel="h2" size="lg">⚙️ Controllers</Title>
              <Text component={TextVariants.p}>
                Manage custom JavaScript controllers that reconcile resources and implement
                custom business logic for your mock cluster.
              </Text>
            </CardBody>
          </Card>
        </GridItem>

        <GridItem span={6}>
          <Card>
            <CardBody>
              <Title headingLevel="h2" size="lg">🪝 Hooks</Title>
              <Text component={TextVariants.p}>
                Configure admission webhooks (validating and mutating) to intercept and
                modify resource operations before they are processed.
              </Text>
            </CardBody>
          </Card>
        </GridItem>
      </Grid>
    </PageSection>
  );
};
