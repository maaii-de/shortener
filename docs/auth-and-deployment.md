# Authentication & Deployment

## Discord OAuth Flow

1. A user navigates to `/auth/discord`.
2. The server generates a random `state` and PKCE `verifier`, computes the S256 `code_challenge`, signs `{ state, verifier, exp }` with HMAC-SHA256, stores it in a 10-minute `HttpOnly`, `SameSite=Lax` cookie, and redirects to Discord (`scope=identify`).
3. Discord redirects back to `/auth/callback?code=...&state=...`.
4. The server reads and immediately deletes the OAuth cookie, verifies the signature and `state`, exchanges the authorization code with the PKCE `code_verifier`, and fetches `https://discord.com/api/users/@me`.
5. Access is checked against both `DISCORD_ALLOWED_USER_IDS` (env) and the `whitelist` table (Postgres). If the user is not listed in either source, login fails closed and redirects to `/login?error=not_allowed`.
6. On success, the server sets a 7-day HMAC-SHA256 signed session cookie and redirects to `/admin`.

Cookies automatically use the `__Host-` prefix and `Secure` flag on HTTPS requests (`__Host-shorter_session`, `__Host-shorter_oauth`), and omit `__Host-`/`Secure` on plain HTTP `localhost` development.

## Whitelist & Access Control

- **Fail-closed:** if `DISCORD_ALLOWED_USER_IDS` is empty and the `whitelist` table has no matching row, no Discord account can access `/admin` or use API keys.
- **Bootstrap owners:** Discord IDs in `DISCORD_ALLOWED_USER_IDS` appear as read-only `Env` entries in `/admin?tab=whitelist`.
- **Database whitelist:** admins can add or remove 17–20 digit Discord user IDs with optional notes in `/admin?tab=whitelist`.
- **Immediate revocation:** every `/admin` server function, `getSessionFn`, and API key request re-checks whitelist membership. Removing a user blocks both their backend access and their API keys immediately.
- **Self-lockout guard:** a database-only admin cannot remove their own Discord ID from the whitelist.

## API Keys

- Keys use the `maaii_` prefix (`maaii_` + 32 base64url chars from `crypto.getRandomValues`).
- Only the display prefix (`key_prefix`) and SHA-256 hex digest (`key_hash`) are stored in Postgres.
- The plaintext key is returned exactly once on creation.
- Revoking a key deletes its row from `api_keys`.

## Request Origin Resolution

`resolveRequestOrigin(request, configuredOrigin)` in `src/lib/auth.ts` uses:

1. An explicit `PUBLIC_ORIGIN` binding (if configured as a valid `http:` or `https:` URL).
2. Otherwise `new URL(request.url).origin`.

Client-supplied `X-Forwarded-Host` and `X-Forwarded-Proto` headers are ignored to prevent open redirects and same-host bypasses. Internal OAuth redirects use relative paths (`/login?error=...`, `/admin`).

## Database Schema

Defined in `db/init.sql`:

- `links` — `code` (`VARCHAR(32)` PK), `url` (`TEXT`), `clicks` (`INTEGER`), `created_at` (`TIMESTAMPTZ`), indexed by `created_at DESC`.
- `whitelist` — `discord_id` (`VARCHAR(32)` PK), `note` (`TEXT`), `added_by` (`VARCHAR(32)`), `created_at` (`TIMESTAMPTZ`).
- `api_keys` — `id` (`VARCHAR(32)` PK), `discord_id` (`VARCHAR(32)`), `name` (`VARCHAR(64)`), `key_prefix` (`VARCHAR(16)`), `key_hash` (`VARCHAR(64)` UNIQUE), `created_at` (`TIMESTAMPTZ`), `last_used_at` (`TIMESTAMPTZ`), indexed by `discord_id`.

## Deploying to Cloudflare Workers

Configuration lives in `cloudflare.config.ts` (deployed with the `cf` CLI).

1. Authenticate with Cloudflare:

   ```bash
   cf auth login
   ```

2. Set production secrets (never commit `.dev.vars` or put secrets in `cloudflare.config.ts`). Upload all values at once with `cf deploy --secrets-file .dev.vars`, or set them individually:

   ```bash
   cf workers secrets update DATABASE_URL --worker shortener --type secret_text --text "..."
   cf workers secrets update DISCORD_CLIENT_ID --worker shortener --type secret_text --text "..."
   cf workers secrets update DISCORD_CLIENT_SECRET --worker shortener --type secret_text --text "..."
   cf workers secrets update SESSION_SECRET --worker shortener --type secret_text --text "..."
   cf workers secrets update DISCORD_ALLOWED_USER_IDS --worker shortener --type secret_text --text "..."
   ```

   Optionally pin `DISCORD_REDIRECT_URI` with `bindings.text(...)` in `cloudflare.config.ts`.

3. Build and deploy:

   ```bash
   bun run deploy
   ```

4. Add your production custom domain (for example `maaii.de`) in Cloudflare Workers and register `https://maaii.de/auth/callback` in the Discord Developer Portal.

5. Recommended production protection: add a Cloudflare rate-limiting rule on `POST /api/shorten`, since anonymous same-host requests are permitted for the public homepage shortener and non-browser clients can spoof `Origin` or `Referer` headers.

## Known Limits

- Admin and API link listings return the 50 newest links (no pagination).
- Sessions are stateless HMAC cookies with a 7-day expiry. Rotating `SESSION_SECRET` invalidates all active sessions at once; removing a user from the whitelist revokes their access immediately without rotating the secret.
