# config/

Admin configuration files, loaded on startup and updated by the admin dashboard.

Set a custom directory with `MOCK_CONFIG_DIR` in `.env` (default: `./config`).

## Files

| File | Purpose |
|------|---------|
| `settings.json` | Admin options (auto-capture, default redirect target URL) |
| `redirect-rules.json` | Browser extension redirect patterns |
| `response-handlers.json` | Saved JSON responses returned by the mock server |
| `endpoint-overrides.json` | Global path overrides (wildcard patterns) |
| `traffic-routing.json` | Per-path routing to handlers, CR store, or fallback |

## API

- `GET /api/admin/config` — full snapshot of persisted state
- `GET /api/admin/settings` / `PUT /api/admin/settings` — read/update settings
