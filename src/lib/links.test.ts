import assert from 'node:assert/strict'
import test from 'node:test'
import { generateCode, isValidCode, normalizeUrl } from './links.ts'

test('normalizeUrl accepts http, https, bare domains, and localhost', () => {
  assert.equal(normalizeUrl('https://example.com/a'), 'https://example.com/a')
  assert.equal(normalizeUrl('http://example.com'), 'http://example.com/')
  assert.equal(normalizeUrl('  example.com/path  '), 'https://example.com/path')
  assert.equal(
    normalizeUrl('http://localhost:3000/test'),
    'http://localhost:3000/test',
  )
})

test('normalizeUrl rejects invalid or unsafe URLs', () => {
  assert.throws(() => normalizeUrl(''), /Enter a URL/)
  assert.throws(() => normalizeUrl('   '), /Enter a URL/)
  assert.throws(() => normalizeUrl('javascript:alert(1)'), /http or https/)
  assert.throws(() => normalizeUrl('data:text/html,hi'), /http or https/)
  assert.throws(() => normalizeUrl('ftp://example.com/file'), /http or https/)
  assert.throws(() => normalizeUrl('notadomain'), /http or https/)
  assert.throws(
    () => normalizeUrl(`https://example.com/${'a'.repeat(2048)}`),
    /max 2048/,
  )
})

test('isValidCode accepts alphanumeric codes 1..32 chars only', () => {
  assert.equal(isValidCode('a'), true)
  assert.equal(isValidCode('Ab09Zz'), true)
  assert.equal(isValidCode('a'.repeat(32)), true)
  assert.equal(isValidCode(''), false)
  assert.equal(isValidCode('favicon.ico'), false)
  assert.equal(isValidCode('a/b'), false)
  assert.equal(isValidCode('a'.repeat(33)), false)
})

test('generateCode returns valid unique codes of requested length', () => {
  const seen = new Set<string>()
  for (let i = 0; i < 50; i++) {
    const code = generateCode(6)
    assert.equal(code.length, 6)
    assert.equal(isValidCode(code), true)
    seen.add(code)
  }
  assert.equal(seen.size, 50)
})
