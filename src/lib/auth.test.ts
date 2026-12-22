import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createPkceChallenge,
  generateApiKey,
  isAllowedDiscordUser,
  isSameHostRequest,
  isValidDiscordId,
  parseAllowedDiscordIds,
  resolveRequestOrigin,
  sha256Hex,
  signToken,
  verifyToken,
} from './auth.ts'

const SECRET = 'test-secret-key-at-least-16-chars'

test('signToken and verifyToken round-trip valid payload', async () => {
  const now = 1_700_000_000
  const payload = { id: '123', username: 'alice', exp: now + 60 }
  const token = await signToken(payload, SECRET)
  const verified = await verifyToken<typeof payload>(token, SECRET, now)
  assert.deepEqual(verified, payload)
})

test('verifyToken rejects tampered, wrong-secret, expired, and malformed tokens', async () => {
  const now = 1_700_000_000
  const payload = { id: '123', exp: now + 60 }
  const token = await signToken(payload, SECRET)
  const [body, sig] = token.split('.')

  assert.equal(await verifyToken(`tampered.${sig}`, SECRET, now), null)
  assert.equal(await verifyToken(`${body}.AAAA`, SECRET, now), null)
  assert.equal(await verifyToken(token, 'other-secret-key-1234', now), null)
  assert.equal(await verifyToken(token, SECRET, now + 60), null)
  assert.equal(await verifyToken('not-a-token', SECRET, now), null)
  assert.equal(await verifyToken('', SECRET, now), null)
})

test('createPkceChallenge returns deterministic 43-char base64url digest', async () => {
  const a = await createPkceChallenge('sample-verifier-value')
  const b = await createPkceChallenge('sample-verifier-value')
  assert.equal(a, b)
  assert.equal(a.length, 43)
  assert.match(a, /^[A-Za-z0-9_-]+$/)
})

test('isAllowedDiscordUser fails closed when env list is empty', () => {
  assert.equal(isAllowedDiscordUser('42', undefined), false)
  assert.equal(isAllowedDiscordUser('42', '   '), false)
  assert.equal(isAllowedDiscordUser('42', '10, 42 ,99'), true)
  assert.equal(isAllowedDiscordUser('77', '10, 42 ,99'), false)
})

test('parseAllowedDiscordIds deduplicates and trims entries', () => {
  assert.deepEqual(parseAllowedDiscordIds(undefined), [])
  assert.deepEqual(parseAllowedDiscordIds(' 123, 456 , 123 , '), ['123', '456'])
})

test('isValidDiscordId validates 17-20 digit snowflakes', () => {
  assert.equal(isValidDiscordId('12345678901234567'), true)
  assert.equal(isValidDiscordId(' 12345678901234567890 '), true)
  assert.equal(isValidDiscordId('12345'), false)
  assert.equal(isValidDiscordId('12345678901234567a'), false)
})

test('sha256Hex returns deterministic lowercase 64-char hex', async () => {
  const hash = await sha256Hex('maaii_test')
  assert.equal(hash, await sha256Hex('maaii_test'))
  assert.match(hash, /^[0-9a-f]{64}$/)
})

test('generateApiKey returns prefixed unique keys', () => {
  const a = generateApiKey()
  const b = generateApiKey()
  assert.ok(a.rawKey.startsWith('maaii_'))
  assert.equal(a.prefix, a.rawKey.slice(0, 14))
  assert.ok(a.rawKey.length >= 38)
  assert.notEqual(a.rawKey, b.rawKey)
})

test('resolveRequestOrigin ignores x-forwarded-host and honors configuredOrigin', () => {
  const direct = new Request('http://127.0.0.1:3000/api/shorten')
  assert.equal(resolveRequestOrigin(direct), 'http://127.0.0.1:3000')

  const spoofed = new Request('http://127.0.0.1:3000/api/shorten', {
    headers: {
      'x-forwarded-proto': 'https',
      'x-forwarded-host': 'evil.example',
    },
  })
  assert.equal(resolveRequestOrigin(spoofed), 'http://127.0.0.1:3000')

  const configured = resolveRequestOrigin(spoofed, 'https://maaii.de')
  assert.equal(configured, 'https://maaii.de')

  const invalidConfigured = resolveRequestOrigin(spoofed, 'not-a-url')
  assert.equal(invalidConfigured, 'http://127.0.0.1:3000')
})

test('isSameHostRequest validates origin, referer, and sec-fetch-site', () => {
  const sameOrigin = new Request('http://127.0.0.1:3000/api/shorten', {
    headers: { origin: 'http://127.0.0.1:3000' },
  })
  assert.equal(isSameHostRequest(sameOrigin), true)

  const spoofedForwarded = new Request('http://127.0.0.1:3000/api/shorten', {
    headers: {
      'x-forwarded-proto': 'https',
      'x-forwarded-host': 'evil.example',
      origin: 'https://evil.example',
    },
  })
  assert.equal(isSameHostRequest(spoofedForwarded), false)

  const configuredOrigin = new Request('http://127.0.0.1:3000/api/shorten', {
    headers: { origin: 'https://maaii.de' },
  })
  assert.equal(isSameHostRequest(configuredOrigin, 'https://maaii.de'), true)

  const sameReferer = new Request('http://127.0.0.1:3000/api/shorten', {
    headers: { referer: 'http://127.0.0.1:3000/' },
  })
  assert.equal(isSameHostRequest(sameReferer), true)

  const crossOrigin = new Request('http://127.0.0.1:3000/api/shorten', {
    headers: { origin: 'https://evil.example' },
  })
  assert.equal(isSameHostRequest(crossOrigin), false)

  const crossFetch = new Request('http://127.0.0.1:3000/api/shorten', {
    headers: {
      origin: 'http://127.0.0.1:3000',
      'sec-fetch-site': 'cross-site',
    },
  })
  assert.equal(isSameHostRequest(crossFetch), false)

  const noHeaders = new Request('http://127.0.0.1:3000/api/shorten')
  assert.equal(isSameHostRequest(noHeaders), false)
})
