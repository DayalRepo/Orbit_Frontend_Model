const encoder = new TextEncoder()
const decoder = new TextDecoder()

function toBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function fromBase64Url(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (input.length % 4)) % 4)
  const binary = atob(padded)
  const out = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i)
  }
  return out
}

export function randomToken(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength)
  crypto.getRandomValues(bytes)
  return toBase64Url(bytes)
}

export function randomOtpDigits(length = 6): string {
  const digits: string[] = []
  const buf = new Uint8Array(1)
  while (digits.length < length) {
    crypto.getRandomValues(buf)
    // Rejection sampling (< 250) avoids modulo bias for base-10 digits
    if (buf[0] < 250) {
      digits.push(String(buf[0] % 10))
    }
  }
  return digits.join('')
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(value))
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

export function constantTimeEqual(a: string, b: string): boolean {
  const ab = encoder.encode(a)
  const bb = encoder.encode(b)
  if (ab.length !== bb.length) return false
  let diff = 0
  for (let i = 0; i < ab.length; i++) {
    diff |= ab[i] ^ bb[i]
  }
  return diff === 0
}

export interface JwtPayload {
  sub: string
  sid: string
  role: string
  iat: number
  exp: number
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

export async function signJwt(
  claims: { sub: string; sid: string; role: string },
  secret: string,
  ttlSeconds = 3600,
): Promise<string> {
  const now = Math.floor(Date.now() / 1000)
  const header = toBase64Url(encoder.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })))
  const payload = toBase64Url(
    encoder.encode(
      JSON.stringify({
        sub: claims.sub,
        sid: claims.sid,
        role: claims.role,
        iat: now,
        exp: now + ttlSeconds,
      }),
    ),
  )
  const signingInput = `${header}.${payload}`
  const key = await importHmacKey(secret)
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(signingInput))
  return `${signingInput}.${toBase64Url(new Uint8Array(sig))}`
}

export async function verifyJwt(token: string, secret: string): Promise<JwtPayload | null> {
  const parts = token.split('.')
  if (parts.length !== 3) return null
  const [headerB64, payloadB64, sigB64] = parts
  try {
    const key = await importHmacKey(secret)
    const sigBytes = fromBase64Url(sigB64)
    const ok = await crypto.subtle.verify(
      'HMAC',
      key,
      sigBytes,
      encoder.encode(`${headerB64}.${payloadB64}`),
    )
    if (!ok) return null
    const payload = JSON.parse(decoder.decode(fromBase64Url(payloadB64))) as JwtPayload
    const now = Math.floor(Date.now() / 1000)
    if (!payload.sub || !payload.sid || !payload.exp || payload.exp <= now) {
      return null
    }
    return payload
  } catch {
    return null
  }
}

export function normalizePhoneE164(raw: string): string | null {
  const cleaned = raw.replace(/[\s\-().]/g, '')
  if (/^\+[1-9]\d{7,14}$/.test(cleaned)) {
    return cleaned
  }
  // Bare 10-digit Indian mobile number convenience normalization
  if (/^[6-9]\d{9}$/.test(cleaned)) {
    return `+91${cleaned}`
  }
  return null
}
