import { createServerFn } from '@tanstack/react-start'
import { getDb } from '#/db'
import {
  generateApiKey,
  isValidDiscordId,
  randomToken,
  sha256Hex,
} from './auth'
import { authMiddleware } from './auth-middleware'
import type { LinkRecord } from './links'
import { isValidCode, normalizeUrl } from './links'
import {
  deleteLinkByCode,
  insertShortLink,
  listRecentLinks,
  toLinkRecord,
} from './links.server'
import {
  getEnvWhitelistIds,
  getOrigin,
  getSession,
  isEnvWhitelisted,
  isWhitelistedDiscordUser,
} from './session.server'

export interface ApiKeyRecord {
  id: string
  discordId: string
  name: string
  keyPrefix: string
  createdAt: string
  lastUsedAt: string | null
}

export interface WhitelistEntry {
  discordId: string
  note: string
  addedBy: string | null
  createdAt: string
}

export interface AdminStats {
  totalLinks: number
  totalClicks: number
  linksLast7Days: number
  activeKeys: number
  whitelistedUsers: number
  topLinks: LinkRecord[]
}

function toApiKeyRecord(row: Record<string, unknown>): ApiKeyRecord {
  return {
    id: String(row.id),
    discordId: String(row.discord_id),
    name: String(row.name),
    keyPrefix: String(row.key_prefix),
    createdAt: new Date(row.created_at as string | Date).toISOString(),
    lastUsedAt: row.last_used_at
      ? new Date(row.last_used_at as string | Date).toISOString()
      : null,
  }
}

function toWhitelistEntry(row: Record<string, unknown>): WhitelistEntry {
  return {
    discordId: String(row.discord_id),
    note: String(row.note ?? ''),
    addedBy: row.added_by ? String(row.added_by) : null,
    createdAt: new Date(row.created_at as string | Date).toISOString(),
  }
}

export const getHomeContext = createServerFn({ method: 'GET' }).handler(
  async () => {
    const session = await getSession()
    const signedIn = session
      ? await isWhitelistedDiscordUser(session.id)
      : false
    return {
      origin: getOrigin(),
      signedIn,
    }
  },
)

export const listLinks = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async () => ({
    origin: getOrigin(),
    links: await listRecentLinks(50),
  }))

export const getAdminData = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const sql = getDb()
    const envWhitelist = getEnvWhitelistIds()
    const [summaryRows, topRows, recentRows, keyRows, whitelistRows] =
      await Promise.all([
        sql`
          SELECT
            COUNT(*)::int AS total_links,
            COALESCE(SUM(clicks), 0)::int AS total_clicks,
            COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '7 days')::int AS links_last_7_days
          FROM links
        ` as Promise<Record<string, unknown>[]>,
        sql`
          SELECT code, url, clicks, created_at
          FROM links
          ORDER BY clicks DESC, created_at DESC
          LIMIT 5
        ` as Promise<Record<string, unknown>[]>,
        sql`
          SELECT code, url, clicks, created_at
          FROM links
          ORDER BY created_at DESC
          LIMIT 50
        ` as Promise<Record<string, unknown>[]>,
        sql`
          SELECT id, discord_id, name, key_prefix, created_at, last_used_at
          FROM api_keys
          ORDER BY created_at DESC
        ` as Promise<Record<string, unknown>[]>,
        sql`
          SELECT discord_id, note, added_by, created_at
          FROM whitelist
          ORDER BY created_at DESC
        ` as Promise<Record<string, unknown>[]>,
      ])

    const summary = summaryRows[0] ?? {}
    const apiKeys = keyRows.map(toApiKeyRecord)
    const whitelist = whitelistRows.map(toWhitelistEntry)
    const whitelistedSet = new Set([
      ...envWhitelist,
      ...whitelist.map((entry) => entry.discordId),
    ])

    return {
      origin: getOrigin(),
      user: context.session,
      stats: {
        totalLinks: Number(summary.total_links ?? 0),
        totalClicks: Number(summary.total_clicks ?? 0),
        linksLast7Days: Number(summary.links_last_7_days ?? 0),
        activeKeys: apiKeys.length,
        whitelistedUsers: whitelistedSet.size,
        topLinks: topRows.map(toLinkRecord),
      } satisfies AdminStats,
      links: recentRows.map(toLinkRecord),
      apiKeys,
      whitelist,
      envWhitelist,
    }
  })

export const createLink = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .validator((input: { url: string }) => ({
    url: normalizeUrl(input.url),
  }))
  .handler(async ({ data }) => insertShortLink(data.url))

export const deleteLink = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .validator((input: { code: string }) => {
    if (!isValidCode(input.code)) {
      throw new Error('Invalid code')
    }
    return { code: input.code }
  })
  .handler(async ({ data }) => {
    await deleteLinkByCode(data.code)
    return { code: data.code }
  })

export const createApiKey = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .validator((input: { name: string }) => {
    const name = input.name.trim()
    if (!name) {
      throw new Error('Enter a key name')
    }
    if (name.length > 64) {
      throw new Error('Key name max 64 characters')
    }
    return { name }
  })
  .handler(async ({ data, context }) => {
    const { rawKey, prefix } = generateApiKey()
    const id = randomToken(12)
    const keyHash = await sha256Hex(rawKey)
    const sql = getDb()
    const rows = (await sql`
      INSERT INTO api_keys (id, discord_id, name, key_prefix, key_hash)
      VALUES (${id}, ${context.session.id}, ${data.name}, ${prefix}, ${keyHash})
      RETURNING id, discord_id, name, key_prefix, created_at, last_used_at
    `) as Record<string, unknown>[]
    return {
      key: toApiKeyRecord(rows[0]),
      rawKey,
    }
  })

export const revokeApiKey = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .validator((input: { id: string }) => {
    if (!/^[A-Za-z0-9_-]{8,32}$/.test(input.id)) {
      throw new Error('Invalid key id')
    }
    return { id: input.id }
  })
  .handler(async ({ data }) => {
    const sql = getDb()
    await sql`DELETE FROM api_keys WHERE id = ${data.id}`
    return { id: data.id }
  })

export const addWhitelistUser = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .validator((input: { discordId: string; note?: string }) => {
    const discordId = input.discordId.trim()
    if (!isValidDiscordId(discordId)) {
      throw new Error('Enter a valid Discord user ID (17-20 digits)')
    }
    const note = (input.note ?? '').trim().slice(0, 120)
    return { discordId, note }
  })
  .handler(async ({ data, context }) => {
    const sql = getDb()
    const rows = (await sql`
      INSERT INTO whitelist (discord_id, note, added_by)
      VALUES (${data.discordId}, ${data.note}, ${context.session.id})
      ON CONFLICT (discord_id) DO UPDATE SET note = EXCLUDED.note
      RETURNING discord_id, note, added_by, created_at
    `) as Record<string, unknown>[]
    return toWhitelistEntry(rows[0])
  })

export const removeWhitelistUser = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .validator((input: { discordId: string }) => {
    const discordId = input.discordId.trim()
    if (!isValidDiscordId(discordId)) {
      throw new Error('Invalid Discord user ID')
    }
    return { discordId }
  })
  .handler(async ({ data, context }) => {
    if (
      data.discordId === context.session.id &&
      !isEnvWhitelisted(data.discordId)
    ) {
      throw new Error('Cannot remove your own account from the whitelist')
    }
    const sql = getDb()
    await sql`DELETE FROM whitelist WHERE discord_id = ${data.discordId}`
    return { discordId: data.discordId }
  })
