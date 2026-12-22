# maaii.de

Minimal URL shortener with click tracking, a Discord OAuth-protected admin backend, and a Bearer-authenticated HTTP API. Built with TanStack Start, React 19, Tailwind CSS v4, Neon Postgres, and Cloudflare Workers.

The theme follows the OS color scheme using Catppuccin Latte (light) and Catppuccin Macchiato (dark).

## Documentation

- [Quick start](docs/quick-start.md) — local setup, `.dev.vars` configuration, Discord OAuth setup, and commands.
- [API guide](docs/api.md) — endpoints, authentication rules, payloads, and `curl` examples (also served live at `/docs`).
- [Authentication & deployment](docs/auth-and-deployment.md) — Discord OAuth flow, whitelist model, database schema, and Cloudflare Workers (`cf`) deployment.

## Routes

| Path             | Access                   | Purpose                                                                          |
| ---------------- | ------------------------ | -------------------------------------------------------------------------------- |
| `/`              | Public                   | Link shortener UI (calls `POST /api/shorten` from the same host with no API key) |
| `/docs`          | Public                   | Interactive HTTP API documentation with live origin `curl` snippets              |
| `/login`         | Public                   | Discord sign-in page with safe error messages                                    |
| `/admin`         | Whitelisted Discord user | Backend with `Dashboard`, `Shortened links`, `API keys`, and `Whitelist` tabs    |
| `/$code`         | Public                   | Atomic click increment and `302` redirect (`404` on missing links, `no-store`)   |
| `/auth/discord`  | Public                   | Starts Discord OAuth2 authorization code flow with PKCE S256 and `state`         |
| `/auth/callback` | Public                   | Validates `state`, exchanges code, checks whitelist, issues session cookie       |
| `/api/shorten`   | Same-host or Bearer key  | `POST` endpoint to create a short link                                           |
| `/api/links`     | Bearer key or session    | `GET` (list or fetch by `?code=`) and `DELETE` (`?code=`) endpoints              |
