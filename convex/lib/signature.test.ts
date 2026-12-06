// @vitest-environment edge-runtime
import { describe, expect, it } from 'vitest'
import { SIGNATURE_TOLERANCE_SECONDS, signPayload, verifySignature } from './signature'

const secret = 'test-secret'
const body = '{"hello":"world"}'
const timestamp = 1_700_000_000
const nowMs = timestamp * 1000
// node -e "require('crypto').createHmac('sha256','test-secret').update('1700000000.{\"hello\":\"world\"}').digest('hex')"
const expected = 'f85455a1b55ea86f7a15f5f9923d0abc4b888da84ec485f2ff358f427776beca'

describe('signPayload', () => {
  it('is the lowercase hex HMAC-SHA256 of "<timestamp>.<body>"', async () => {
    expect(await signPayload(secret, timestamp, body)).toBe(expected)
  })

  it('signs an empty body', async () => {
    expect(await signPayload(secret, timestamp, '')).toMatch(/^[0-9a-f]{64}$/)
  })
})

describe('verifySignature', () => {
  const signed = { timestamp: String(timestamp), signature: expected, body }

  it('accepts a fresh, correct signature', async () => {
    expect(await verifySignature(secret, signed, nowMs)).toBe(true)
  })

  it('accepts an uppercase hex signature', async () => {
    expect(await verifySignature(secret, { ...signed, signature: expected.toUpperCase() }, nowMs)).toBe(true)
  })

  it('rejects a changed body', async () => {
    expect(await verifySignature(secret, { ...signed, body: '{"hello":"there"}' }, nowMs)).toBe(false)
  })

  it('rejects another secret', async () => {
    expect(await verifySignature('other-secret', signed, nowMs)).toBe(false)
  })

  it('rejects a timestamp the signature was not made for', async () => {
    expect(await verifySignature(secret, { ...signed, timestamp: String(timestamp + 1) }, nowMs + 1000)).toBe(false)
  })

  it('rejects a timestamp outside the tolerance, in either direction', async () => {
    const skew = (SIGNATURE_TOLERANCE_SECONDS + 1) * 1000
    expect(await verifySignature(secret, signed, nowMs + skew)).toBe(false)
    expect(await verifySignature(secret, signed, nowMs - skew)).toBe(false)
  })

  it('accepts a timestamp at the edge of the tolerance', async () => {
    expect(await verifySignature(secret, signed, nowMs + SIGNATURE_TOLERANCE_SECONDS * 1000)).toBe(true)
  })

  it.each([
    ['missing timestamp', { ...signed, timestamp: null }],
    ['missing signature', { ...signed, signature: null }],
    ['non-numeric timestamp', { ...signed, timestamp: 'yesterday' }],
    ['fractional timestamp', { ...signed, timestamp: '1700000000.5' }],
    ['non-hex signature', { ...signed, signature: 'z'.repeat(64) }],
    ['short signature', { ...signed, signature: expected.slice(0, 62) }],
    ['odd-length signature', { ...signed, signature: expected.slice(0, 63) }],
  ])('rejects a %s', async (_, input) => {
    expect(await verifySignature(secret, input, nowMs)).toBe(false)
  })

  it('rejects everything when the secret is empty', async () => {
    expect(await verifySignature('', signed, nowMs)).toBe(false)
  })
})
