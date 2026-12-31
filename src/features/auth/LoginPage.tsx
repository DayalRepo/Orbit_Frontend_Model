import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react'
import { ArrowLeft, ChevronDown, KeyRound, Phone, ShieldCheck, Smartphone } from 'lucide-react'
import { Button } from '@/components/ui/controls'
import { OrbitLogo } from '@/components/ui/ArchMark'
import { Avatar } from '@/components/ui/display'
import { SEED_DEMO_OTP, useAuth } from '@/store/auth'
import { useOrbit } from '@/store/useOrbitStore'
import { toast } from '@/store/ui'
import { hapticError, hapticSelection, hapticSuccess } from '@/platform/haptics'
import { ACTIVE_SITE_ROLES, isRoleActive } from '@/config/roles'
import { apiRequest } from '@/services/apiClient'
import { env } from '@/services/env'
import type { RoleKey, User } from '@/types'
import { cn } from '@/utils/format'

const COUNTRY_CODES = [
  { code: '+91', digits: 10, short: '+91 IN', label: 'India (+91)', placeholder: '9000000001' },
  { code: '+971', digits: 9, short: '+971 AE', label: 'UAE (+971)', placeholder: '501234567' },
  { code: '+966', digits: 9, short: '+966 SA', label: 'Saudi Arabia (+966)', placeholder: '501234567' },
  { code: '+44', digits: 10, short: '+44 UK', label: 'UK (+44)', placeholder: '7700900077' },
  { code: '+1', digits: 10, short: '+1 US', label: 'USA / Canada (+1)', placeholder: '4165550199' },
  { code: '+61', digits: 9, short: '+61 AU', label: 'Australia (+61)', placeholder: '412345678' },
  { code: '+49', digits: 10, short: '+49 DE', label: 'Germany (+49)', placeholder: '1512345678' },
  { code: '+33', digits: 9, short: '+33 FR', label: 'France (+33)', placeholder: '612345678' },
]

interface DemoAccountItem {
  id: string
  name: string
  title: string
  role: RoleKey
  phoneE164: string
}

export function sanitizeMobileInput(raw: string, countryCode: string, requiredDigits: number): string {
  let digits = raw.replace(/\D/g, '')
  const ccDigits = countryCode.replace(/\D/g, '')
  // Smart paste: strip pasted leading country code (e.g. +919000000001 -> 9000000001)
  if (digits.length === requiredDigits + ccDigits.length && digits.startsWith(ccDigits)) {
    digits = digits.slice(ccDigits.length)
  } else if (digits.length === requiredDigits + 1 && digits.startsWith('0')) {
    digits = digits.slice(1)
  }
  return digits.slice(0, requiredDigits)
}

export function LoginPage() {
  const { pendingChallenge, requestOtp, verifyOtp, clearChallenge } = useAuth()
  const users = useOrbit((s) => s.db.users)

  const [countryCode, setCountryCode] = useState('+91')
  const [localNumber, setLocalNumber] = useState('')
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', ''])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [cooldown, setCooldown] = useState(0)
  const [showDirectory, setShowDirectory] = useState(false)
  const [remoteDemos, setRemoteDemos] = useState<DemoAccountItem[] | null>(null)

  const otpRefs = useRef<Array<HTMLInputElement | null>>([])
  const activeCountry = COUNTRY_CODES.find((c) => c.code === countryCode) ?? COUNTRY_CODES[0]
  const requiredDigits = activeCountry.digits
  const filledOtpCount = otpDigits.filter((d) => d.length === 1).length

  useEffect(() => {
    if (env.dataMode !== 'api' || !env.apiBaseUrl || import.meta.env.MODE === 'test') return
    let alive = true
    void apiRequest<{
      enabled: boolean
      accounts: Array<{ id: string; name: string; title: string; role: RoleKey; phone_e164: string }>
    }>('/v1/auth/demo-accounts', { skipAuth: true })
      .then((res) => {
        if (!alive || !res.enabled || !Array.isArray(res.accounts)) return
        const active = res.accounts
          .filter((a) => isRoleActive(a.role))
          .map((a) => ({ id: a.id, name: a.name, title: a.title, role: a.role, phoneE164: a.phone_e164 }))
        const rolePriority: RoleKey[] = ['super_admin', 'executive', 'project_lead', 'project_manager', 'stores', 'site_engineer', 'qc', 'safety']
        const ordered = [...active].sort((a, b) => {
          const ia = rolePriority.indexOf(a.role)
          const ib = rolePriority.indexOf(b.role)
          return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib) || a.name.localeCompare(b.name)
        })
        setRemoteDemos(ordered.slice(0, ACTIVE_SITE_ROLES.length + 2))
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000)
    return () => clearInterval(timer)
  }, [cooldown])

  useEffect(() => {
    if (pendingChallenge) {
      setTimeout(() => otpRefs.current[0]?.focus(), 80)
    }
  }, [pendingChallenge])

  const roleUsers: DemoAccountItem[] = (() => {
    if (remoteDemos && remoteDemos.length) return remoteDemos
    return users
      .filter((u): u is User => Boolean(u && u.isActive !== false && u.isDemoAccount && isRoleActive(u.role)))
      .map((u) => ({
        id: u.id,
        name: u.name,
        title: u.title,
        role: u.role,
        phoneE164: u.phoneE164 || u.phone || '',
      }))
      .filter((u) => Boolean(u.phoneE164))
      .slice(0, 10)
  })()

  async function handleSendOtp(fullOverride?: string) {
    setError(null)
    if (!fullOverride && localNumber.length !== requiredDigits) {
      hapticError()
      setError(`Enter a valid ${requiredDigits}-digit mobile number.`)
      return
    }
    const raw = fullOverride ?? `${countryCode}${localNumber}`
    setBusy(true)
    const res = await requestOtp(raw)
    setBusy(false)

    if (!res.ok) {
      hapticError()
      setError(res.error)
      return
    }

    hapticSuccess()
    setCooldown(30)
    setOtpDigits(['', '', '', '', '', ''])
    if (res.challenge.isDemoAccount) {
      toast(`OTP sent · use ${SEED_DEMO_OTP}`)
    } else if (res.challenge.localGeneratedOtp) {
      toast(`OTP: ${res.challenge.localGeneratedOtp}`)
    } else {
      toast(`OTP sent to ${res.challenge.phoneE164}`)
    }
  }

  async function handleVerify(codeOverride?: string) {
    const code = (codeOverride ?? otpDigits.join('')).replace(/\D/g, '')
    if (code.length !== 6) {
      hapticError()
      setError('Enter all 6 digits of your OTP.')
      return
    }
    setError(null)
    setBusy(true)
    const res = await verifyOtp(code)
    setBusy(false)
    if (!res.ok) {
      hapticError()
      setError(res.error)
      setOtpDigits(['', '', '', '', '', ''])
      setTimeout(() => otpRefs.current[0]?.focus(), 50)
      return
    }
    hapticSuccess()
    toast(`Signed in as ${res.user?.name || 'Orbit member'}`)
  }

  function applyOtpString(raw: string, startIdx = 0) {
    const digits = raw.replace(/\D/g, '').slice(0, 6)
    if (!digits) return
    setError(null)
    const next = [...otpDigits]
    if (digits.length >= 6) {
      const all = digits.slice(0, 6).split('')
      setOtpDigits(all)
      otpRefs.current[5]?.focus()
      void handleVerify(all.join(''))
      return
    }
    for (let i = 0; i < digits.length && startIdx + i < 6; i++) {
      next[startIdx + i] = digits[i]
    }
    setOtpDigits(next)
    const focusIdx = Math.min(startIdx + digits.length, 5)
    otpRefs.current[focusIdx]?.focus()
    if (next.every((d) => d.length === 1)) {
      void handleVerify(next.join(''))
    }
  }

  function onOtpInput(idx: number, raw: string) {
    setError(null)
    const digits = raw.replace(/\D/g, '')
    if (!digits) {
      setOtpDigits((prev) => {
        const next = [...prev]
        next[idx] = ''
        return next
      })
      return
    }

    // Full 6-digit OS SMS autofill or paste into any box
    if (digits.length >= 6) {
      applyOtpString(digits, 0)
      return
    }

    // Android/iOS keyboard typing over an already-filled box produces 2 digits (old + new):
    // Keep ONLY the newly typed digit in box `idx` without wiping boxes 2..5!
    const existing = otpDigits[idx]
    if (digits.length === 2 && existing) {
      const newDigit = digits[0] === existing ? digits[1] : digits[0]
      const next = [...otpDigits]
      next[idx] = newDigit
      setOtpDigits(next)
      if (idx < 5) otpRefs.current[idx + 1]?.focus()
      if (next.every((d) => d.length === 1)) {
        void handleVerify(next.join(''))
      }
      return
    }

    // Multi-digit paste (< 6 digits) into an empty box
    if (digits.length > 1) {
      applyOtpString(digits, idx)
      return
    }

    // Standard single-digit entry
    const next = [...otpDigits]
    next[idx] = digits
    setOtpDigits(next)
    if (idx < 5) otpRefs.current[idx + 1]?.focus()
    if (next.every((d) => d.length === 1)) {
      void handleVerify(next.join(''))
    }
  }

  function onOtpKeyDown(idx: number, e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Backspace') {
      e.preventDefault()
      setError(null)
      if (otpDigits[idx]) {
        const next = [...otpDigits]
        next[idx] = ''
        setOtpDigits(next)
      } else if (idx > 0) {
        const next = [...otpDigits]
        next[idx - 1] = ''
        setOtpDigits(next)
        otpRefs.current[idx - 1]?.focus()
      }
    } else if (e.key === 'ArrowLeft' && idx > 0) {
      e.preventDefault()
      otpRefs.current[idx - 1]?.focus()
    } else if (e.key === 'ArrowRight' && idx < 5) {
      e.preventDefault()
      otpRefs.current[idx + 1]?.focus()
    } else if (e.key === 'Enter' && filledOtpCount === 6 && !busy) {
      e.preventDefault()
      void handleVerify()
    }
  }

  function onOtpPaste(idx: number, e: ClipboardEvent<HTMLInputElement>) {
    e.preventDefault()
    const text = e.clipboardData.getData('text')
    const digits = text.replace(/\D/g, '')
    if (!digits) return
    applyOtpString(digits, digits.length >= 6 ? 0 : idx)
  }

  return (
    <div className="fixed inset-x-0 top-0 h-[var(--vv-height,100dvh)] w-full overflow-y-auto overscroll-contain bg-canvas">
      <div className="auth-scroll-inner pt-safe flex min-h-full w-full flex-col items-center justify-center px-4 py-4 pb-[max(20px,var(--safe-bottom-active))]">
        <div className="auth-card my-auto w-full max-w-[420px] rounded-sheet bg-surface p-5 shadow-float sm:p-7">
        <div className="flex items-center gap-3">
          <OrbitLogo size={36} />
          <div className="min-w-0">
            <h1 className="text-title font-semibold leading-tight text-ink">Orbit</h1>
            <p className="text-meta text-ink-2">Construction Site Execution Platform</p>
          </div>
        </div>

        {!pendingChallenge ? (
          <form
            className="mt-5 space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              void handleSendOtp()
            }}
          >
            <div>
              <h2 className="text-section font-semibold leading-snug text-ink">Sign in with your mobile number</h2>
              <p className="mt-1 text-label leading-relaxed text-ink-2">
                Only mobile numbers onboarded by your organization admin can sign in.
              </p>
            </div>

            <div data-kb-anchor="true" className="space-y-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-label font-medium text-ink" htmlFor="orbit-phone">
                    Mobile number
                  </label>
                  <span
                    className={cn(
                      'font-code text-micro tnum',
                      localNumber.length === requiredDigits ? 'font-medium text-ok' : 'text-ink-3',
                    )}
                  >
                    {localNumber.length}/{requiredDigits} digits
                  </span>
                </div>
                <div className="flex w-full min-w-0 items-stretch gap-2">
                  <div className="relative w-[96px] shrink-0">
                    <select
                      aria-label="Country code"
                      value={countryCode}
                      onChange={(e) => {
                        const nextCc = e.target.value
                        const nextDigits = COUNTRY_CODES.find((c) => c.code === nextCc)?.digits ?? 10
                        setCountryCode(nextCc)
                        setLocalNumber((prev) => prev.slice(0, nextDigits))
                        setError(null)
                      }}
                      className="h-12 w-full appearance-none rounded-control border border-line-strong bg-canvas pl-2.5 pr-7 text-[15px] font-medium text-ink focus:border-tint focus:outline-none"
                    >
                      {COUNTRY_CODES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.short}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      size={15}
                      className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-ink-3"
                    />
                  </div>
                  <div className="relative min-w-0 flex-1">
                    <Phone size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
                    <input
                      id="orbit-phone"
                      type="tel"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      autoComplete="tel-national"
                      enterKeyHint="send"
                      maxLength={requiredDigits}
                      placeholder={activeCountry.placeholder}
                      value={localNumber}
                      onChange={(e) => {
                        setError(null)
                        setLocalNumber(sanitizeMobileInput(e.target.value, countryCode, requiredDigits))
                      }}
                      onPaste={(e) => {
                        e.preventDefault()
                        setError(null)
                        const pasted = e.clipboardData.getData('text')
                        setLocalNumber(sanitizeMobileInput(pasted, countryCode, requiredDigits))
                      }}
                      className="h-12 w-full min-w-0 rounded-control border border-line-strong bg-surface pl-9 pr-3 font-code text-[16px] tracking-[0.04em] text-ink placeholder:text-ink-3 focus:border-tint focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {error && (
                <div role="alert" className="rounded-control bg-bad-soft px-3 py-2.5 text-label leading-snug text-bad">
                  {error}
                </div>
              )}

              <Button
                type="submit"
                variant="primary"
                className="h-12 w-full justify-center text-[15px]"
                disabled={busy || localNumber.length !== requiredDigits}
              >
                {busy ? 'Sending OTP…' : 'Send 6-digit OTP'}
              </Button>
            </div>

            {roleUsers.length > 0 && (
              <div className="border-t border-line pt-3">
                <button
                  type="button"
                  onClick={() => {
                    hapticSelection()
                    setShowDirectory((v) => !v)
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-control px-2 py-2 text-left text-label font-medium text-ink-2 hover:bg-hover hover:text-ink"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Smartphone size={15} className="shrink-0 text-tint" />
                    <span className="leading-snug">Onboarded role numbers (OTP: {SEED_DEMO_OTP})</span>
                  </span>
                  <ChevronDown size={16} className={cn('shrink-0 transition-transform', showDirectory && 'rotate-180')} />
                </button>

                {showDirectory && (
                  <div className="mt-2 max-h-[260px] space-y-1 overflow-y-auto rounded-panel bg-canvas p-2">
                    {roleUsers.map((u) => {
                      const phone = u.phoneE164
                      const avatarUser: User = {
                        id: u.id,
                        name: u.name,
                        initials: u.name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase(),
                        title: u.title,
                        role: u.role,
                        department: '',
                        projectIds: [],
                      }
                      return (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => {
                            hapticSelection()
                            const stripped = sanitizeMobileInput(phone, '+91', 10)
                            setCountryCode('+91')
                            setLocalNumber(stripped)
                            void handleSendOtp(phone)
                          }}
                          className="flex w-full items-center gap-2.5 rounded-control px-2.5 py-2 text-left transition-colors hover:bg-surface"
                        >
                          <Avatar user={avatarUser} size="md" />
                          <div className="min-w-0 flex-1">
                            <p className="text-label font-medium leading-tight text-ink">{u.name}</p>
                            <p className="text-meta leading-tight text-ink-2">{u.title}</p>
                          </div>
                          <span className="shrink-0 font-code text-micro text-tint">{phone.replace('+91', '')}</span>
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            )}
          </form>
        ) : (
          <div className="mt-5 space-y-4">
            <button
              type="button"
              onClick={() => {
                clearChallenge()
                setOtpDigits(['', '', '', '', '', ''])
                setError(null)
              }}
              className="inline-flex items-center gap-1.5 py-1 text-label font-medium text-ink-2 hover:text-ink"
            >
              <ArrowLeft size={15} /> Change number
            </button>

            <div>
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-section font-semibold leading-snug text-ink">Enter 6-digit OTP</h2>
                <span
                  className={cn(
                    'font-code text-micro tnum',
                    filledOtpCount === 6 ? 'font-medium text-ok' : 'text-ink-3',
                  )}
                >
                  {filledOtpCount}/6 digits
                </span>
              </div>
              <p className="mt-1 text-label text-ink-2">
                Sent to <span className="font-code font-medium text-ink">{pendingChallenge.phoneE164}</span>
              </p>
              {pendingChallenge.isDemoAccount && (
                <button
                  type="button"
                  onClick={() => {
                    hapticSelection()
                    applyOtpString(SEED_DEMO_OTP, 0)
                  }}
                  className="mt-2 inline-flex items-center gap-1.5 rounded-control bg-tint-soft px-2.5 py-1.5 text-meta font-medium text-tint hover:opacity-90 active:scale-[0.98]"
                >
                  <KeyRound size={13} className="shrink-0" /> Tap to fill test OTP: {SEED_DEMO_OTP}
                </button>
              )}
            </div>

            <div data-kb-anchor="true" className="space-y-3">
              <div className="grid grid-cols-6 gap-2">
                {otpDigits.map((digit, idx) => (
                  <input
                    key={idx}
                    ref={(el) => {
                      otpRefs.current[idx] = el
                    }}
                    type="tel"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                    enterKeyHint={idx === 5 ? 'done' : 'next'}
                    maxLength={6}
                    aria-label={`OTP digit ${idx + 1}`}
                    value={digit}
                    onFocus={(e) => e.currentTarget.select()}
                    onChange={(e) => onOtpInput(idx, e.target.value)}
                    onKeyDown={(e) => onOtpKeyDown(idx, e)}
                    onPaste={(e) => onOtpPaste(idx, e)}
                    className={cn(
                      'h-12 w-full min-w-0 rounded-control border bg-surface text-center font-code text-[18px] font-semibold text-ink focus:border-tint focus:outline-none',
                      digit ? 'border-tint/70 bg-tint-soft/20' : 'border-line-strong',
                    )}
                  />
                ))}
              </div>

              {error && (
                <div role="alert" className="rounded-control bg-bad-soft px-3 py-2.5 text-label leading-snug text-bad">
                  {error}
                </div>
              )}

              <Button
                variant="primary"
                className="h-12 w-full justify-center text-[15px]"
                disabled={busy || filledOtpCount !== 6}
                onClick={() => void handleVerify()}
              >
                {busy ? 'Verifying…' : 'Verify & continue'}
              </Button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-meta text-ink-2">
              <span>{cooldown > 0 ? `Resend OTP in ${cooldown}s` : 'Did not receive the code?'}</span>
              <button
                type="button"
                disabled={cooldown > 0 || busy}
                onClick={() => void handleSendOtp(pendingChallenge.phoneE164)}
                className="font-medium text-tint disabled:text-ink-3"
              >
                Resend OTP
              </button>
            </div>
          </div>
        )}

        <div className="auth-footer-note mt-5 flex items-start gap-2 border-t border-line pt-4 text-meta leading-snug text-ink-3">
          <ShieldCheck size={14} className="mt-0.5 shrink-0 text-ok" />
          <span>Protected with OTP verification & role-scoped project access.</span>
        </div>
      </div>
      </div>
    </div>
  )
}
