export interface LinkRecord {
  code: string
  url: string
  clicks: number
  createdAt: string
}

const CODE_RE = /^[A-Za-z0-9]{1,32}$/
const SCHEME_RE = /^[a-zA-Z][a-zA-Z0-9+.-]*:/
const ALPHABET =
  '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'

export function isValidCode(code: string): boolean {
  return CODE_RE.test(code)
}

export function normalizeUrl(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) {
    throw new Error('Enter a URL')
  }
  if (trimmed.length > 2048) {
    throw new Error('URL is too long (max 2048 characters)')
  }

  const candidate = SCHEME_RE.test(trimmed) ? trimmed : `https://${trimmed}`
  let parsed: URL
  try {
    parsed = new URL(candidate)
  } catch {
    throw new Error('Enter a valid http or https URL')
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Enter a valid http or https URL')
  }

  if (parsed.hostname !== 'localhost' && !parsed.hostname.includes('.')) {
    throw new Error('Enter a valid http or https URL')
  }

  return parsed.toString()
}

export function generateCode(length = 6): string {
  const out: string[] = []
  while (out.length < length) {
    const bytes = new Uint8Array(length - out.length)
    crypto.getRandomValues(bytes)
    for (const byte of bytes) {
      if (byte < 248 && out.length < length) {
        out.push(ALPHABET[byte % ALPHABET.length])
      }
    }
  }
  return out.join('')
}
