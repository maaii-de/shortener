import { getDb } from '#/db'
import type { LinkRecord } from './links'
import { generateCode, normalizeUrl } from './links'

export const RESERVED_CODES = new Set(['admin', 'login', 'auth', 'api', 'docs'])

export function toLinkRecord(row: Record<string, unknown>): LinkRecord {
  return {
    code: String(row.code),
    url: String(row.url),
    clicks: Number(row.clicks),
    createdAt: new Date(row.created_at as string | Date).toISOString(),
  }
}

export async function insertShortLink(rawUrl: string): Promise<LinkRecord> {
  const url = normalizeUrl(rawUrl)
  const sql = getDb()
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateCode(6)
    if (RESERVED_CODES.has(code.toLowerCase())) {
      continue
    }
    const rows = (await sql`
      INSERT INTO links (code, url)
      VALUES (${code}, ${url})
      ON CONFLICT (code) DO NOTHING
      RETURNING code, url, clicks, created_at
    `) as Record<string, unknown>[]

    if (rows[0]) {
      return toLinkRecord(rows[0])
    }
  }
  throw new Error('Could not generate a unique short code, try again')
}

export async function getLinkByCode(code: string): Promise<LinkRecord | null> {
  const sql = getDb()
  const rows = (await sql`
    SELECT code, url, clicks, created_at
    FROM links
    WHERE code = ${code}
    LIMIT 1
  `) as Record<string, unknown>[]
  return rows[0] ? toLinkRecord(rows[0]) : null
}

export async function listRecentLinks(limit = 50): Promise<LinkRecord[]> {
  const sql = getDb()
  const rows = (await sql`
    SELECT code, url, clicks, created_at
    FROM links
    ORDER BY created_at DESC
    LIMIT ${limit}
  `) as Record<string, unknown>[]
  return rows.map(toLinkRecord)
}

export async function deleteLinkByCode(code: string): Promise<boolean> {
  const sql = getDb()
  const rows = (await sql`
    DELETE FROM links
    WHERE code = ${code}
    RETURNING code
  `) as Array<{ code?: string }>
  return Boolean(rows[0]?.code)
}
