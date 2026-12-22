# maaii.de

Minimal URL shortener with click tracking, a Discord OAuth-protected admin backend, and a Bearer-authenticated HTTP API. Built with TanStack Start, React 19, Tailwind CSS v4, Neon Postgres, and Cloudflare Workers.

The theme follows the OS color scheme using Catppuccin Latte (light) and Catppuccin Macchiato (dark).

## Documentation

- [API reference](docs/api.md) — endpoints, authentication rules, payloads, and `curl` examples.
- [Authentication & deployment](docs/auth-and-deployment.md) — Discord OAuth flow, whitelist model, database schema, and Cloudflare Workers deployment.

## Routes

| Path             | Access                   | Purpose                                                                          |
| ---------------- | ------------------------ | -------------------------------------------------------------------------------- |
| `/`              | Public                   | Link shortener UI (calls `POST /api/shorten` from the same host with no API key) |
| `/docs`          | Public                   | Interactive HTTP API documentation with live origin `curl` snippets              |
| `/login`         | Public                   | Discord sign-in page with safe error messages                                    |
| `/admin`         | Whitelisted Discord user | Backend with `Dashboard`, `Shortened links`, `API keys`, and `Whitelist` tabs    |
| `/$code`         | Public                   | Atomic click increment and `302` redirect (`Cache-Control: no-store`)            |
| `/auth/discord`  | Public                   | Starts Discord OAuth2 authorization code flow with PKCE S256 and `state`         |
| `/auth/callback` | Public                   | Validates `state`, exchanges code, checks whitelist, issues session cookie       |
| `/api/shorten`   | Same-host or Bearer key  | `POST` endpoint to create a short link                                           |
| `/api/links`     | Bearer key or session    | `GET` (list or fetch by `?code=`) and `DELETE` (`?code=`) endpoints              |

## Local Setup

1. Install dependencies:

   ```bash
   bun install
   ```

2. Create `.dev.vars` from `.dev.vars.example` and configure the environment variables:

   ```bash
   cp .dev.vars.example .dev.vars
   ```

   | Variable                   | Required | Description                                                                                                          |
   | -------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------- |
   | `DATABASE_URL`             | Yes      | Neon Postgres connection string                                                                                      |
   | `DISCORD_CLIENT_ID`        | For auth | Discord application OAuth2 client ID                                                                                 |
   | `DISCORD_CLIENT_SECRET`    | For auth | Discord application OAuth2 client secret                                                                             |
   | `SESSION_SECRET`           | For auth | Random secret string (at least 16 characters) used to sign session and OAuth state cookies                           |
   | `DISCORD_ALLOWED_USER_IDS` | For auth | Comma-separated bootstrap Discord user IDs allowed to access `/admin` (additional users can be added in the backend) |
   | `DISCORD_REDIRECT_URI`     | No       | Optional override; defaults to `<request-origin>/auth/callback`                                                      |

3. Apply `db/init.sql` to your Neon Postgres database to create the `links`, `whitelist`, and `api_keys` tables.

4. Register the OAuth redirect URI in the Discord Developer Portal:
   - Local: `http://localhost:3000/auth/callback`
   - Production: `https://maaii.de/auth/callback`

5. Start the dev server:

   ```bash
   bun run dev
   ```

## Commands

```bash
bun run dev                                          # Start Vite dev server on port 3000
bun run build                                        # Build client and SSR bundles + regenerate route tree
bun run preview                                      # Preview the production build locally
bun run deploy                                          # Deploy to Cloudflare Workers with cf
bun run cf-typegen                                      # Generate Cloudflare runtime types
node --test src/lib/links.test.ts src/lib/auth.test.ts  # Run unit tests
bunx tsc --noEmit                                    # Typecheck
bunx eslint src/                                     # Lint application source
bunx prettier --check src/                           # Check formatting
```

Note: `bun run lint` scans the entire workspace including `.agents/skills/`; use `bunx eslint src/` to lint application code.
