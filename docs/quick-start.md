# Quick Start

Set up `maaii.de` locally, configure `.dev.vars`, and run common development commands.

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
bun run dev                                             # Start Vite dev server on port 3000
bun run build                                           # Build client and SSR bundles + regenerate route tree
bun run preview                                         # Preview the production build locally
bun run deploy                                          # Deploy to Cloudflare Workers with cf
bun run cf-typegen                                      # Generate Cloudflare runtime types
node --test src/lib/links.test.ts src/lib/auth.test.ts  # Run unit tests
bunx tsc --noEmit                                       # Typecheck
bunx eslint src/                                        # Lint application source
bunx prettier --check src/                              # Check formatting
```

Note: `bun run lint` scans the entire workspace including `.agents/skills/`; use `bunx eslint src/` to lint application code.

## Next Steps

- [API guide](api.md) — endpoints, authentication rules, payloads, and `curl` examples.
- [Authentication & deployment](auth-and-deployment.md) — Discord OAuth flow, whitelist model, database schema, and Cloudflare Workers (`cf`) deployment.
