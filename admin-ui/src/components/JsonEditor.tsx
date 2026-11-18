import { lazy, Suspense } from 'react';
import { Spinner } from '@patternfly/react-core';

const Monaco = lazy(() => import('@monaco-editor/react'));

type JsonEditorProps = {
  value: string;
  onChange: (value: string) => void;
  height?: string;
  readOnly?: boolean;
};

export default function JsonEditor({ value, onChange, height = '280px', readOnly }: JsonEditorProps) {
  return (
    <Suspense fallback={<Spinner size="md" />}>
      <Monaco
        height={height}
        defaultLanguage="json"
        theme="vs-dark"
        value={value}
        onChange={(v) => onChange(v ?? '')}
        options={{
          minimap: { enabled: false },
          fontSize: 13,
          readOnly,
          scrollBeyondLastLine: false,
          automaticLayout: true,
        }}
      />
    </Suspense>
  );
}
