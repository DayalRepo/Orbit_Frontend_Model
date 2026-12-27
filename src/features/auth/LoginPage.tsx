import { useEffect, useRef, useState } from 'react'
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
  { code: '+91', short: '+91 IN', label: 'India (+91)' },
  { code: '+971', short: '+971 AE', label: 'UAE (+971)' },
  { code: '+966', short: '+966 SA', label: 'Saudi Arabia (+966)' },
  { code: '+44', short: '+44 UK', label: 'UK (+44)' },
  { code: '+1', short: '+1 US', label: 'USA / Canada (+1)' },
  { code: '+61', short: '+61 AU', label: 'Australia (+61)' },
  { code: '+49', short: '+49 DE', label: 'Germany (+49)' },
  { code: '+33', short: '+33 FR', label: 'France (+33)' },
]

// Phase 1 active site-execution role accounts (see docs/ROLES_ROADMAP.md)
const ACTIVE_TEST_IDS = [
  'u-arvind',       // Executive Director
  'u-project-lead', // Project Lead (All Projects)
  'u-vikram',       // Project Manager
  'u-naresh',       // Store In-charge
  'u-mahesh',       // Site Engineer
  'u-anitha',       // QA/QC Team
  'u-meena',        // Safety Officer
]

interface DemoAccountItem {
  id: string
  name: string
  title: string
  role: RoleKey
  phoneE164: string
}

const FALLBACK_ACTIVE_ACCOUNTS: DemoAccountItem[] = [
  { id: 'u-arvind', name: 'Arvind Rao', title: 'Executive Director', role: 'executive', phoneE164: '+919000000001' },
  { id: 'u-project-lead', name: 'Suresh Varma', title: 'Project Lead · All Projects', role: 'project_lead', phoneE164: '+919000000050' },
  { id: 'u-vikram', name: 'Vikram Goud', title: 'Project Manager · Palm Meadows', role: 'project_manager', phoneE164: '+919000000002' },
  { id: 'u-naresh', name: 'Naresh Kumar', title: 'Store In-charge · Palm Meadows', role: 'stores', phoneE164: '+919000000005' },
  { id: 'u-mahesh', name: 'Mahesh Chowdary', title: 'Site Engineer · Villas 101–180', role: 'site_engineer', phoneE164: '+919000000003' },
  { id: 'u-anitha', name: 'Anitha Reddy', title: 'QA/QC Engineer · Palm Meadows', role: 'qc', phoneE164: '+919000000004' },
  { id: 'u-meena', name: 'Meena Joshi', title: 'Safety Officer', role: 'safety', phoneE164: '+919000000008' },
]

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
        const ordered = ACTIVE_TEST_IDS.map((id) => active.find((a) => a.id === id)).filter(
          (a): a is DemoAccountItem => Boolean(a),
        )
        const extras = active.filter((a) => !ACTIVE_TEST_IDS.includes(a.id))
        setRemoteDemos([...ordered, ...extras].slice(0, ACTIVE_SITE_ROLES.length + 2))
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
    const fromStore = ACTIVE_TEST_IDS.map((id) => users.find((u) => u.id === id))
      .filter((u): u is User => Boolean(u && u.isActive !== false && isRoleActive(u.role)))
      .map((u) => ({
        id: u.id,
        name: u.name,
        title: u.title,
        role: u.role,
        phoneE164: u.phoneE164 || u.phone || '',
      }))
    return fromStore.length ? fromStore : FALLBACK_ACTIVE_ACCOUNTS
  })()

  async function handleSendOtp(fullOverride?: string) {
    setError(null)
    const raw = fullOverride ?? `${countryCode}${localNumber.replace(/\D/g, '')}`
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
    const code = codeOverride ?? otpDigits.join('')
    if (code.length !== 6) {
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
      return
    }
    hapticSuccess()
    toast(`Signed in as ${res.user.name}`)
  }

  function onOtpInput(idx: number, raw: string) {
    const digits = raw.replace(/\D/g, '')
    if (!digits) {
      setOtpDigits((prev) => {
        const next = [...prev]
        next[idx] = ''
        return next
      })
      return
    }
    if (digits.length > 1) {
      const filled = digits.slice(0, 6).split('')
      const next = Array.from({ length: 6 }, (_, i) => filled[i] || '')
      setOtpDigits(next)
      if (filled.length === 6) void handleVerify(next.join(''))
      else otpRefs.current[Math.min(filled.length, 5)]?.focus()
      return
    }
    const next = [...otpDigits]
    next[idx] = digits
    setOtpDigits(next)
    if (idx < 5) otpRefs.current[idx + 1]?.focus()
    if (next.every((d) => d.length === 1)) {
      void handleVerify(next.join(''))
    }
  }

  return (
    <div className="flex min-h-[100dvh] w-full flex-col items-center justify-center overflow-y-auto bg-canvas px-4 py-6 pt-safe pb-safe">
      <div className="w-full max-w-[420px] rounded-sheet bg-surface p-5 shadow-float sm:p-7">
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

            <div className="space-y-1.5">
              <label className="block text-label font-medium text-ink" htmlFor="orbit-phone">
                Mobile number
              </label>
              <div className="flex w-full min-w-0 items-stretch gap-2">
                <div className="relative w-[96px] shrink-0">
                  <select
                    aria-label="Country code"
                    value={countryCode}
                    onChange={(e) => setCountryCode(e.target.value)}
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
                    inputMode="tel"
                    autoComplete="tel-national"
                    placeholder="90000 00001"
                    value={localNumber}
                    onChange={(e) => {
                      setError(null)
                      setLocalNumber(e.target.value)
                    }}
                    className="h-12 w-full min-w-0 rounded-control border border-line-strong bg-surface pl-9 pr-3 font-code text-[16px] text-ink placeholder:text-ink-3 focus:border-tint focus:outline-none"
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
              disabled={busy || localNumber.replace(/\D/g, '').length < 7}
            >
              {busy ? 'Sending OTP…' : 'Send 6-digit OTP'}
            </Button>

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
                <div className="mt-2 max-h-[240px] space-y-1 overflow-y-auto rounded-panel bg-canvas p-2">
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
                          const stripped = phone.replace(/^\+91/, '')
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
          </form>
        ) : (
          <div className="mt-5 space-y-4">
            <button
              type="button"
              onClick={() => {
                clearChallenge()
                setError(null)
              }}
              className="inline-flex items-center gap-1.5 py-1 text-label font-medium text-ink-2 hover:text-ink"
            >
              <ArrowLeft size={15} /> Change number
            </button>

            <div>
              <h2 className="text-section font-semibold leading-snug text-ink">Enter 6-digit OTP</h2>
              <p className="mt-1 text-label text-ink-2">
                Sent to <span className="font-code font-medium text-ink">{pendingChallenge.phoneE164}</span>
              </p>
              {pendingChallenge.isDemoAccount && (
                <p className="mt-2 inline-flex items-center gap-1.5 rounded-control bg-tint-soft px-2.5 py-1 text-meta font-medium text-tint">
                  <KeyRound size={13} className="shrink-0" /> Seed OTP for testing: {SEED_DEMO_OTP}
                </p>
              )}
            </div>

            <div className="grid grid-cols-6 gap-2">
              {otpDigits.map((digit, idx) => (
                <input
                  key={idx}
                  ref={(el) => {
                    otpRefs.current[idx] = el
                  }}
                  type="text"
                  inputMode="numeric"
                  autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                  maxLength={6}
                  aria-label={`OTP digit ${idx + 1}`}
                  value={digit}
                  onChange={(e) => onOtpInput(idx, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Backspace' && !otpDigits[idx] && idx > 0) {
                      otpRefs.current[idx - 1]?.focus()
                    }
                  }}
                  className="h-12 w-full min-w-0 rounded-control border border-line-strong bg-surface text-center font-code text-[18px] font-semibold text-ink focus:border-tint focus:outline-none"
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
              disabled={busy || otpDigits.join('').length !== 6}
              onClick={() => void handleVerify()}
            >
              {busy ? 'Verifying…' : 'Verify & continue'}
            </Button>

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

        <div className="mt-5 flex items-start gap-2 border-t border-line pt-4 text-meta leading-snug text-ink-3">
          <ShieldCheck size={14} className="mt-0.5 shrink-0 text-ok" />
          <span>Protected with OTP verification & role-scoped project access.</span>
        </div>
      </div>
    </div>
  )
}
