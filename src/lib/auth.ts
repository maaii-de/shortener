export interface SessionUser {
  id: string
  username: string
  displayName: string
  avatarUrl: string | null
}

export interface SessionPayload extends SessionUser {
  exp: number
}

export interface OAuthStatePayload {
  state: string
  verifier: string
  exp: number
}

export const DISCORD_ID_RE = /^\d{17,20}$/
const SAFE_HOST_RE = /^(?:[A-Za-z0-9.-]+|\[[0-9a-fA-F:]+\])(?::\d+)?$/

const encoder = new TextEncoder()
const decoder = new TextDecoder()

export function resolveRequestOrigin(request: Request): string {
  const url = new URL(request.url)
  const forwardedProto = request.headers
    .get('x-forwarded-proto')
    ?.split(',')[0]
    ?.trim()
    .toLowerCase()
  const proto =
    forwardedProto === 'https' || forwardedProto === 'http'
      ? forwardedProto
      : url.protocol.replace(/:$/, '')
  const candidateHost =
    request.headers.get('x-forwarded-host')?.split(',')[0]?.trim() ||
    request.headers.get('host')?.trim() ||
    url.host
  const host = SAFE_HOST_RE.test(candidateHost) ? candidateHost : url.host
  return `${proto}://${host}`
}

export function isSameHostRequest(request: Request): boolean {
  if (request.headers.get('sec-fetch-site')?.toLowerCase() === 'cross-site') {
    return false
  }
  const allowedHosts = new Set([
    new URL(resolveRequestOrigin(request)).host.toLowerCase(),
    new URL(request.url).host.toLowerCase(),
  ])
  const origin = request.headers.get('origin')
  if (origin) {
    try {
      return allowedHosts.has(new URL(origin).host.toLowerCase())
    } catch {
      return false
    }
  }
  const referer = request.headers.get('referer')
  if (referer) {
    try {
      return allowedHosts.has(new URL(referer).host.toLowerCase())
    } catch {
      return false
    }
  }
  return false
}

export function isValidDiscordId(id: string): boolean {
  return DISCORD_ID_RE.test(id.trim())
}

export function base64UrlEncode(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) {
    binary += String.fromCharCode(byte)
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function base64UrlDecode(input: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*$/.test(input)) {
    return null
  }
  const padLen = (4 - (input.length % 4)) % 4
  const padded =
    input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(padLen)
  try {
    const binary = atob(padded)
    const out = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) {
      out[i] = binary.charCodeAt(i)
    }
    return out
  } catch {
    return null
  }
}

export function randomToken(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength)
  crypto.getRandomValues(bytes)
  return base64UrlEncode(bytes)
}

export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(input))
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('')
}

export function generateApiKey(): { rawKey: string; prefix: string } {
  const rawKey = `maaii_${randomToken(24)}`
  return { rawKey, prefix: rawKey.slice(0, 14) }
}

export async function createPkceChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(verifier))
  return base64UrlEncode(new Uint8Array(digest))
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  )
}

export async function signToken<T extends { exp: number }>(
  payload: T,
  secret: string,
): Promise<string> {
  const encodedPayload = base64UrlEncode(
    encoder.encode(JSON.stringify(payload)),
  )
  const key = await importHmacKey(secret)
  const sig = await crypto.subtle.sign(
    'HMAC',
    key,
    encoder.encode(encodedPayload),
  )
  return `${encodedPayload}.${base64UrlEncode(new Uint8Array(sig))}`
}

export async function verifyToken<T extends { exp: number }>(
  token: string,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<T | null> {
  const parts = token.split('.')
  if (parts.length !== 2) {
    return null
  }
  const [encodedPayload, encodedSig] = parts
  if (!encodedPayload || !encodedSig) {
    return null
  }
  const sigBytes = base64UrlDecode(encodedSig)
  if (!sigBytes) {
    return null
  }
  const key = await importHmacKey(secret)
  const valid = await crypto.subtle.verify(
    'HMAC',
    key,
    sigBytes as BufferSource,
    encoder.encode(encodedPayload),
  )
  if (!valid) {
    return null
  }
  const payloadBytes = base64UrlDecode(encodedPayload)
  if (!payloadBytes) {
    return null
  }
  try {
    const parsed = JSON.parse(decoder.decode(payloadBytes)) as T
    if (
      typeof parsed !== 'object' ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= nowSeconds
    ) {
      return null
    }
    return parsed
  } catch {
    return null
  }
}

export function parseAllowedDiscordIds(
  allowListEnv: string | undefined,
): string[] {
  const trimmed = allowListEnv?.trim()
  if (!trimmed) {
    return []
  }
  return Array.from(
    new Set(
      trimmed
        .split(',')
        .map((entry) => entry.trim())
        .filter(Boolean),
    ),
  )
}

export function isAllowedDiscordUser(
  userId: string,
  allowListEnv: string | undefined,
): boolean {
  return parseAllowedDiscordIds(allowListEnv).includes(userId)
}

export function buildDiscordAuthorizeUrl(opts: {
  clientId: string
  redirectUri: string
  state: string
  challenge: string
}): string {
  const params = new URLSearchParams({
    client_id: opts.clientId,
    response_type: 'code',
    redirect_uri: opts.redirectUri,
    scope: 'identify',
    state: opts.state,
    code_challenge: opts.challenge,
    code_challenge_method: 'S256',
  })
  return `https://discord.com/oauth2/authorize?${params.toString()}`
}

export function getDiscordAvatarUrl(
  id: string,
  avatar: string | null,
): string | null {
  return avatar
    ? `https://cdn.discordapp.com/avatars/${id}/${avatar}.png?size=64`
    : null
}
