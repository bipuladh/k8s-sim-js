# K8s API Mocker — Browser Extension

Redirects matching API requests from web pages to the local mock server (`http://localhost:8443`).

## Install

```bash
# From repo root
npm run build:extension
```

Chrome → `chrome://extensions` → Developer mode → **Load unpacked** → `browser-extension/build/`

## Use with the admin dashboard

1. Start the server: `npm run start:dev`
2. Open http://localhost:8443/admin
3. Configure **Redirect rules** and click **Push to extension**
4. Use your K8s/OpenShift UI; traffic appears under **Traffic**

The extension installs an **admin bridge** on `localhost:8443` so the dashboard can push rules and detect when the extension is connected.

## Redirect rules

Rules live in `chrome.storage.local` and can be synced from the server (`config/redirect-rules.json`).

- **Source pattern**: wildcard URL, e.g. `*/api/kubernetes/*`, `*/apis/*`
- **Target URL**: usually `http://localhost:8443`
- **Protocols**: `https`, `ws`

Without rules, nothing is intercepted.

## Popup

- **Open Dashboard** → http://localhost:8443/admin
- **Configure URL redirects** → options page (legacy rule editor)
- **Refresh Status** → checks `GET /api/v1/namespaces`

## Development

```bash
cd browser-extension
npm run build    # compile TS → build/, copy assets
```

Reload the extension after changes.

## Permissions

- `storage` — redirect rules
- `tabs` — tab metadata in traffic log
- `<all_urls>` — match redirect patterns on any origin

Data stays local; requests are only sent to your mock server.
