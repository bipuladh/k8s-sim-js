import React from 'react';
import {
  PageSection,
  Title,
  Form,
  FormGroup,
  TextInput,
  Switch,
  Button,
  ActionGroup,
} from '@patternfly/react-core';

export const SettingsPanel: React.FC = () => {
  const [serverUrl, setServerUrl] = React.useState('http://localhost:3000');
  const [interceptEnabled, setInterceptEnabled] = React.useState(true);
  const [metricsEnabled, setMetricsEnabled] = React.useState(true);

  const handleSave = () => {
    console.log('Settings saved:', { serverUrl, interceptEnabled, metricsEnabled });
  };

  return (
    <PageSection>
      <Title headingLevel="h1" size="2xl" style={{ marginBottom: '1rem' }}>
        Settings
      </Title>

      <Form style={{ maxWidth: '600px' }}>
        <FormGroup label="Mock Server URL" fieldId="server-url">
          <TextInput
            id="server-url"
            type="text"
            value={serverUrl}
            onChange={(_event, value) => setServerUrl(value)}
          />
        </FormGroup>

        <FormGroup label="Request Interception" fieldId="intercept-enabled">
          <Switch
            id="intercept-enabled"
            label="Enabled"
            labelOff="Disabled"
            isChecked={interceptEnabled}
            onChange={(_event, checked) => setInterceptEnabled(checked)}
          />
        </FormGroup>

        <FormGroup label="Metrics Collection" fieldId="metrics-enabled">
          <Switch
            id="metrics-enabled"
            label="Enabled"
            labelOff="Disabled"
            isChecked={metricsEnabled}
            onChange={(_event, checked) => setMetricsEnabled(checked)}
          />
        </FormGroup>

        <ActionGroup>
          <Button variant="primary" onClick={handleSave}>
            Save Settings
          </Button>
          <Button variant="link">Reset to Defaults</Button>
        </ActionGroup>
      </Form>
    </PageSection>
  );
};
