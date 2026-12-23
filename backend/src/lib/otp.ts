import type { WorkerEnv } from '../types'
import { constantTimeEqual, randomOtpDigits, randomToken, sha256Hex } from './crypto'

export interface OtpDispatchResult {
  challengeId: string
  expiresInSeconds: number
  provider: 'demo' | 'msg91' | 'twilio'
  demoHint?: boolean
}

const OTP_TTL_SECONDS = 300 // 5 minutes
const RATE_LIMIT_WINDOW_SECONDS = 900 // 15 minutes
const MAX_REQUESTS_PER_WINDOW = 5
const COOLDOWN_SECONDS = 25

export async function sendOtpChallenge(
  env: WorkerEnv,
  phoneE164: string,
  isDemoAccount: boolean,
  ipHash: string,
): Promise<OtpDispatchResult> {
  const cooldownKey = `otp:cd:${phoneE164}`
  const rateKey = `otp:rl:${phoneE164}:${ipHash.slice(0, 12)}`

  // Demo accounts bypass cooldown in dev/QA so switching roles on one phone is frictionless
  if (!isDemoAccount) {
    const inCooldown = await env.KV.get(cooldownKey)
    if (inCooldown) {
      throw new OtpError('Please wait a few seconds before requesting another OTP.', 429, 'OTP_COOLDOWN')
    }
    const existingCount = Number((await env.KV.get(rateKey)) || '0')
    if (existingCount >= MAX_REQUESTS_PER_WINDOW) {
      throw new OtpError('Too many OTP requests. Please try again in 15 minutes.', 429, 'OTP_RATE_LIMITED')
    }
    await env.KV.put(cooldownKey, '1', { expirationTtl: COOLDOWN_SECONDS })
    await env.KV.put(rateKey, String(existingCount + 1), { expirationTtl: RATE_LIMIT_WINDOW_SECONDS })
  }

  const allowDemo = env.ALLOW_DEMO_OTP !== 'false'
  const demoCode = env.DEMO_OTP_CODE || '123456'
  const useDemoCode = isDemoAccount && allowDemo
  const code = useDemoCode ? demoCode : randomOtpDigits(6)

  const salt = randomToken(16)
  const otpHash = await sha256Hex(`${salt}:${code}`)
  const challengeId = `otp_${crypto.randomUUID().replace(/-/g, '')}`
  const expiresAt = new Date(Date.now() + OTP_TTL_SECONDS * 1000).toISOString()

  const configuredProvider = env.SMS_PROVIDER || 'demo'
  const provider: 'demo' | 'msg91' | 'twilio' = useDemoCode ? 'demo' : configuredProvider

  await env.DB.prepare(
    `INSERT INTO otp_challenges (id, phone_e164, otp_hash, salt, provider, attempts, max_attempts, ip_hash, expires_at)
     VALUES (?, ?, ?, ?, ?, 0, 5, ?, ?)`,
  )
    .bind(challengeId, phoneE164, otpHash, salt, provider, ipHash, expiresAt)
    .run()

  if (!useDemoCode) {
    await dispatchSms(env, provider, phoneE164, code)
  }

  return {
    challengeId,
    expiresInSeconds: OTP_TTL_SECONDS,
    provider,
    demoHint: useDemoCode || undefined,
  }
}

export async function verifyOtpChallenge(
  env: WorkerEnv,
  phoneE164: string,
  code: string,
  isDemoAccount: boolean,
  challengeId?: string,
): Promise<boolean> {
  const allowDemo = env.ALLOW_DEMO_OTP !== 'false'
  const demoCode = env.DEMO_OTP_CODE || '123456'

  const query = challengeId
    ? env.DB.prepare(
        `SELECT id, otp_hash, salt, attempts, max_attempts, expires_at, consumed_at
         FROM otp_challenges WHERE id = ? AND phone_e164 = ? LIMIT 1`,
      ).bind(challengeId, phoneE164)
    : env.DB.prepare(
        `SELECT id, otp_hash, salt, attempts, max_attempts, expires_at, consumed_at
         FROM otp_challenges WHERE phone_e164 = ? AND consumed_at IS NULL
         ORDER BY created_at DESC LIMIT 1`,
      ).bind(phoneE164)

  const row = await query.first<{
    id: string
    otp_hash: string
    salt: string
    attempts: number
    max_attempts: number
    expires_at: string
    consumed_at: string | null
  }>()

  // Allow direct demo verification for seeded accounts even if challenge expired/not requested in quick QA
  if (!row) {
    if (isDemoAccount && allowDemo && constantTimeEqual(code, demoCode)) {
      return true
    }
    throw new OtpError('OTP expired or not found. Please request a new code.', 400, 'OTP_NOT_FOUND')
  }

  if (row.consumed_at) {
    throw new OtpError('This OTP has already been used. Request a new code.', 400, 'OTP_USED')
  }

  if (new Date(row.expires_at).getTime() < Date.now()) {
    throw new OtpError('OTP has expired. Please request a new code.', 400, 'OTP_EXPIRED')
  }

  if (row.attempts >= row.max_attempts) {
    throw new OtpError('Maximum verification attempts exceeded. Request a new OTP.', 429, 'OTP_LOCKED')
  }

  const candidateHash = await sha256Hex(`${row.salt}:${code}`)
  const matched =
    constantTimeEqual(candidateHash, row.otp_hash) ||
    (isDemoAccount && allowDemo && constantTimeEqual(code, demoCode))

  if (!matched) {
    await env.DB.prepare(`UPDATE otp_challenges SET attempts = attempts + 1 WHERE id = ?`)
      .bind(row.id)
      .run()
    return false
  }

  await env.DB.prepare(
    `UPDATE otp_challenges SET consumed_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?`,
  )
    .bind(row.id)
    .run()

  return true
}

async function dispatchSms(
  env: WorkerEnv,
  provider: 'demo' | 'msg91' | 'twilio',
  phoneE164: string,
  otpCode: string,
): Promise<void> {
  if (provider === 'msg91' && env.MSG91_AUTH_KEY && env.MSG91_TEMPLATE_ID) {
    const mobile = phoneE164.replace(/^\+/, '')
    const res = await fetch('https://control.msg91.com/api/v5/otp', {
      method: 'POST',
      headers: {
        authkey: env.MSG91_AUTH_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        template_id: env.MSG91_TEMPLATE_ID,
        mobile,
        otp: otpCode,
      }),
    })
    if (!res.ok) {
      throw new OtpError('Unable to dispatch SMS via MSG91', 502, 'SMS_DISPATCH_FAILED')
    }
    return
  }

  if (provider === 'twilio' && env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_FROM_NUMBER) {
    const auth = btoa(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`)
    const body = new URLSearchParams({
      To: phoneE164,
      From: env.TWILIO_FROM_NUMBER,
      Body: `Your Orbit verification code is ${otpCode}. Valid for 5 minutes. Do not share this code.`,
    })
    const res = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Messages.json`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body.toString(),
      },
    )
    if (!res.ok) {
      throw new OtpError('Unable to dispatch SMS via Twilio', 502, 'SMS_DISPATCH_FAILED')
    }
    return
  }

  // Fallback structured log for local Docker / pre-SMS-key staging (never logs OTP in production)
  if (env.APP_ENV !== 'production') {
    console.log(JSON.stringify({ event: 'otp_dispatched_dev', phone: phoneE164, otp: otpCode }))
  } else {
    console.log(JSON.stringify({ event: 'otp_provider_unconfigured', phoneLast4: phoneE164.slice(-4) }))
  }
}

export class OtpError extends Error {
  status: number
  code: string
  constructor(message: string, status: number, code: string) {
    super(message)
    this.name = 'OtpError'
    this.status = status
    this.code = code
  }
}
