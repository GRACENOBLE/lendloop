/**
 * HMAC request signing between LendLoop and n8n. Both directions use the same scheme with
 * different secrets: Convex signs the loan events it POSTs to n8n with N8N_WEBHOOK_SECRET,
 * and n8n signs its calls to the `/automation/*` HTTP routes with N8N_API_SECRET.
 *
 * A request carries the Unix time in seconds (TIMESTAMP_HEADER) and the lowercase hex
 * HMAC-SHA256 of `<timestamp>.<body>` (SIGNATURE_HEADER). The receiver rejects a timestamp
 * more than SIGNATURE_TOLERANCE_SECONDS away from its own clock, so a captured request
 * can't be replayed later. Web Crypto only, so it runs in the Convex runtime and in tests.
 */

export const TIMESTAMP_HEADER = 'x-lendloop-timestamp'
export const SIGNATURE_HEADER = 'x-lendloop-signature'
/** How far, in seconds, a request's timestamp may be from the receiver's clock. */
export const SIGNATURE_TOLERANCE_SECONDS = 300

const encoder = new TextEncoder()
const DIGITS = /^\d+$/
const HEX_SHA256 = /^[0-9a-f]{64}$/i

function hmacKey(secret: string, usage: 'sign' | 'verify'): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [usage])
}

function signedData(timestamp: number | string, body: string): Uint8Array<ArrayBuffer> {
  return encoder.encode(`${timestamp}.${body}`)
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(hex.length / 2)
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  return bytes
}

/** Lowercase hex HMAC-SHA256 of `<timestamp>.<body>`; `timestamp` is Unix seconds. */
export async function signPayload(secret: string, timestamp: number, body: string): Promise<string> {
  const key = await hmacKey(secret, 'sign')
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, signedData(timestamp, body)))
  return Array.from(mac, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

/**
 * Whether `signature` is the HMAC of `<timestamp>.<body>` with `secret`, and `timestamp`
 * is within SIGNATURE_TOLERANCE_SECONDS of `nowMs`. False for an empty secret, a missing
 * or malformed header, or a stale timestamp. The comparison is Web Crypto's constant-time
 * `verify`, never a string comparison.
 */
export async function verifySignature(
  secret: string,
  { timestamp, signature, body }: { timestamp: string | null; signature: string | null; body: string },
  nowMs: number,
): Promise<boolean> {
  if (!secret) return false
  if (timestamp === null || !DIGITS.test(timestamp)) return false
  if (Math.abs(nowMs / 1000 - Number(timestamp)) > SIGNATURE_TOLERANCE_SECONDS) return false
  if (signature === null || !HEX_SHA256.test(signature)) return false
  const key = await hmacKey(secret, 'verify')
  return crypto.subtle.verify('HMAC', key, hexToBytes(signature), signedData(timestamp, body))
}
