# Mock admin configuration

All **mock routes**, **response handlers**, **redirect rules**, and **admin settings** are persisted here. The server loads these files on startup; the admin dashboard writes them when you save.

Set a custom directory with `MOCK_CONFIG_DIR` in `.env` (default: `./config`).

## Files

| File | Purpose |
|------|---------|
| `settings.json` | Admin options (auto-capture, default redirect target URL) |
| `redirect-rules.json` | Browser extension redirect patterns → mock server |
| `response-handlers.json` | JSON responses returned by the mock server |
| `endpoint-overrides.json` | Global path overrides (wildcard patterns) |

## API

- `GET /api/admin/config` — full snapshot of persisted state
- `GET /api/admin/settings` / `PUT /api/admin/settings` — update `settings.json`

## Migration

On first start, existing files under `data/redirect-rules.json`, `data/redirected-responses.json`, and `data/endpoint-overrides.json` are copied here automatically.

## Examples

See `config/examples/` for sample JSON you can copy into the files above.
