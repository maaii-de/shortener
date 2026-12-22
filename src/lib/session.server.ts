import {
  deleteCookie,
  getCookie,
  getRequest,
  setCookie,
} from '@tanstack/react-start/server'
import { getDb } from '#/db'
import type { OAuthStatePayload, SessionPayload, SessionUser } from './auth'
import {
  isAllowedDiscordUser,
  isSameHostRequest,
  parseAllowedDiscordIds,
  resolveRequestOrigin,
  sha256Hex,
  signToken,
  verifyToken,
} from './auth'

const SESSION_MAX_AGE = 60 * 60 * 24 * 7
const OAUTH_MAX_AGE = 60 * 10

export function getOrigin(): string {
  return resolveRequestOrigin(getRequest(), process.env.PUBLIC_ORIGIN)
}

function isSecureRequest(): boolean {
  return getOrigin().startsWith('https://')
}

function cookieName(base: 'session' | 'oauth'): string {
  return isSecureRequest() ? `__Host-shorter_${base}` : `shorter_${base}`
}

function cookieOptions(maxAge?: number) {
  return {
    httpOnly: true,
    secure: isSecureRequest(),
    sameSite: 'lax' as const,
    path: '/',
    ...(maxAge !== undefined ? { maxAge } : {}),
  }
}

export function getSessionSecret(): string | null {
  const secret = process.env.SESSION_SECRET?.trim()
  if (!secret || secret.length < 16) {
    return null
  }
  return secret
}

export function getEnvWhitelistIds(): string[] {
  return parseAllowedDiscordIds(process.env.DISCORD_ALLOWED_USER_IDS)
}

export function isEnvWhitelisted(discordId: string): boolean {
  return isAllowedDiscordUser(discordId, process.env.DISCORD_ALLOWED_USER_IDS)
}

export async function isWhitelistedDiscordUser(
  discordId: string,
): Promise<boolean> {
  if (isEnvWhitelisted(discordId)) {
    return true
  }
  const sql = getDb()
  const rows = (await sql`
    SELECT 1 AS ok
    FROM whitelist
    WHERE discord_id = ${discordId}
    LIMIT 1
  `) as Array<{ ok?: number }>
  return rows.length > 0
}

export function getDiscordConfig(origin: string) {
  const clientId = process.env.DISCORD_CLIENT_ID?.trim()
  const clientSecret = process.env.DISCORD_CLIENT_SECRET?.trim()
  const secret = getSessionSecret()
  if (!clientId || !clientSecret || !secret) {
    return null
  }
  return {
    clientId,
    clientSecret,
    redirectUri:
      process.env.DISCORD_REDIRECT_URI?.trim() || `${origin}/auth/callback`,
  }
}

export async function getSession(): Promise<SessionUser | null> {
  const secret = getSessionSecret()
  if (!secret) {
    return null
  }
  const token = getCookie(cookieName('session'))
  if (!token) {
    return null
  }
  const payload = await verifyToken<SessionPayload>(token, secret)
  if (!payload || !payload.id || !payload.username) {
    return null
  }
  return {
    id: payload.id,
    username: payload.username,
    displayName: payload.displayName || payload.username,
    avatarUrl: payload.avatarUrl ?? null,
  }
}

export async function setSessionCookie(user: SessionUser): Promise<void> {
  const secret = getSessionSecret()
  if (!secret) {
    throw new Error('SESSION_SECRET is not configured')
  }
  // shortcut: stateless HMAC session cannot be server-revoked before 7d expiry, move to DB sessions table if instant revocation is required
  const token = await signToken<SessionPayload>(
    {
      ...user,
      exp: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE,
    },
    secret,
  )
  setCookie(cookieName('session'), token, cookieOptions(SESSION_MAX_AGE))
}

export function clearSessionCookie(): void {
  deleteCookie(cookieName('session'), cookieOptions())
}

export async function setOAuthStateCookie(
  payload: OAuthStatePayload,
): Promise<void> {
  const secret = getSessionSecret()
  if (!secret) {
    throw new Error('SESSION_SECRET is not configured')
  }
  const token = await signToken(payload, secret)
  setCookie(cookieName('oauth'), token, cookieOptions(OAUTH_MAX_AGE))
}

export async function consumeOAuthStateCookie(): Promise<OAuthStatePayload | null> {
  const name = cookieName('oauth')
  const token = getCookie(name)
  deleteCookie(name, cookieOptions())
  if (!token) {
    return null
  }
  const secret = getSessionSecret()
  if (!secret) {
    return null
  }
  return verifyToken<OAuthStatePayload>(token, secret)
}

export async function authenticateApiKey(
  request: Request,
): Promise<
  | { ok: true; keyId: string; discordId: string }
  | { ok: false; status: 401 | 403; error: string }
> {
  const header = request.headers.get('authorization') ?? ''
  const match = header.match(/^Bearer\s+(maaii_\S+)$/i)
  const rawKey = match?.[1]
  if (!rawKey) {
    return { ok: false, status: 401, error: 'Missing or invalid API key' }
  }

  const keyHash = await sha256Hex(rawKey)
  const sql = getDb()
  const rows = (await sql`
    SELECT id, discord_id
    FROM api_keys
    WHERE key_hash = ${keyHash}
    LIMIT 1
  `) as Array<{ id?: string; discord_id?: string }>

  const row = rows[0] as { id?: string; discord_id?: string } | undefined
  if (!row?.id || !row.discord_id) {
    return { ok: false, status: 401, error: 'Missing or invalid API key' }
  }

  const allowed = await isWhitelistedDiscordUser(String(row.discord_id))
  if (!allowed) {
    return { ok: false, status: 403, error: 'Account is not whitelisted' }
  }

  await sql`
    UPDATE api_keys
    SET last_used_at = NOW()
    WHERE id = ${row.id}
      AND (last_used_at IS NULL OR last_used_at < NOW() - INTERVAL '5 minutes')
  `

  return { ok: true, keyId: String(row.id), discordId: String(row.discord_id) }
}

export async function authenticateApiAccess(
  request: Request,
  opts: { allowAnonymousSameHost: boolean },
): Promise<
  | { ok: true; mode: 'api-key' | 'same-host' | 'session'; discordId?: string }
  | { ok: false; status: 401 | 403; error: string }
> {
  if (request.headers.has('authorization')) {
    const auth = await authenticateApiKey(request)
    if (!auth.ok) {
      return auth
    }
    return { ok: true, mode: 'api-key', discordId: auth.discordId }
  }

  if (isSameHostRequest(request, process.env.PUBLIC_ORIGIN)) {
    if (opts.allowAnonymousSameHost) {
      // shortcut: Origin/Referer can be spoofed by non-browser clients, matching public homepage shortener exposure; add Cloudflare rate limiting in production
      return { ok: true, mode: 'same-host' }
    }
    const session = await getSession()
    if (session && (await isWhitelistedDiscordUser(session.id))) {
      return { ok: true, mode: 'session', discordId: session.id }
    }
  }

  return { ok: false, status: 401, error: 'Missing or invalid API key' }
}
