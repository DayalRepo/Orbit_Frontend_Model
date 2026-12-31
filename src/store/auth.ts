import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { apiRequest, setAuthToken, setRefreshToken } from '@/services/apiClient'
import { hydrateFromBackend } from '@/services/syncBootstrap'
import { env } from '@/services/env'
import { getPlatform } from '@/platform/runtime'
import { createOrbitStorage } from '@/platform/storage'
import { useOrbit } from '@/store/useOrbitStore'
import { isRoleActive } from '@/config/roles'
import type { PersonaId, RoleKey, User } from '@/types'

const AUTH_STORAGE_KEY = 'orbit-auth-v1'
export const SEED_DEMO_OTP = '123456'

export function normalizePhoneE164(raw: string): string | null {
  const cleaned = raw.replace(/[\s\-().]/g, '')
  if (/^\+[1-9]\d{7,14}$/.test(cleaned)) return cleaned
  if (/^[6-9]\d{9}$/.test(cleaned)) return `+91${cleaned}`
  return null
}

export function roleToPersona(role: RoleKey): PersonaId {
  if (role === 'super_admin' || role === 'executive' || role === 'procurement' || role === 'commercial') return 'executive'
  if (role === 'project_lead') return 'project_lead'
  if (role === 'project_manager' || role === 'package_manager') return 'project_manager'
  if (role === 'qc' || role === 'survey') return 'qc'
  if (role === 'safety') return 'safety'
  if (role === 'stores') return 'stores'
  return 'site_engineer'
}

export interface OtpChallengeState {
  phoneE164: string
  challengeId: string
  isDemoAccount: boolean
  localGeneratedOtp?: string
  expiresAt: number
}

interface AuthState {
  isAuthenticated: boolean
  userId: string | null
  phoneE164: string | null
  pendingChallenge: OtpChallengeState | null
  requestOtp: (rawPhone: string) => Promise<{ ok: true; challenge: OtpChallengeState } | { ok: false; error: string }>
  verifyOtp: (code: string) => Promise<{ ok: true; user: User } | { ok: false; error: string }>
  clearChallenge: () => void
  logout: () => Promise<void>
  signInAsUserDirect: (userId: string) => void
}

export const useAuth = create<AuthState>()(
  persist(
    (set, get) => ({
      isAuthenticated: false,
      userId: null,
      phoneE164: null,
      pendingChallenge: null,

      requestOtp: async (rawPhone) => {
        const phoneE164 = normalizePhoneE164(rawPhone)
        if (!phoneE164) {
          return { ok: false, error: 'Enter a valid mobile number with country code (e.g. +91 90000 00001).' }
        }

        if (env.dataMode === 'api' && env.apiBaseUrl && import.meta.env.MODE !== 'test') {
          try {
            const res = await apiRequest<{
              challengeId: string
              phoneE164: string
              expiresInSeconds: number
              isDemoAccount?: boolean
            }>('/v1/auth/request-otp', {
              method: 'POST',
              skipAuth: true,
              body: JSON.stringify({ phone: phoneE164 }),
            })
            const challenge: OtpChallengeState = {
              phoneE164: res.phoneE164,
              challengeId: res.challengeId,
              isDemoAccount: Boolean(res.isDemoAccount),
              expiresAt: Date.now() + res.expiresInSeconds * 1000,
            }
            set({ pendingChallenge: challenge })
            return { ok: true, challenge }
          } catch (err) {
            return { ok: false, error: err instanceof Error ? err.message : 'Unable to send OTP.' }
          }
        }

        // Local/offline DB direct onboarding check
        const users = useOrbit.getState().db.users
        const matched = users.find((u) => {
          const norm = normalizePhoneE164(u.phoneE164 || u.phone || '')
          return norm === phoneE164 && u.isActive !== false
        })

        if (!matched) {
          return {
            ok: false,
            error: 'This mobile number is not onboarded yet. Ask your admin to add your number in Team & Orgs.',
          }
        }
        if (!isRoleActive(matched.role)) {
          return {
            ok: false,
            error: 'This role is scheduled for Phase 2 rollout and is currently paused.',
          }
        }

        const isDemo = matched.isDemoAccount !== false
        const localGeneratedOtp = isDemo
          ? SEED_DEMO_OTP
          : String(Math.floor(100000 + Math.random() * 900000))

        const challenge: OtpChallengeState = {
          phoneE164,
          challengeId: `local-${Date.now()}`,
          isDemoAccount: isDemo,
          localGeneratedOtp,
          expiresAt: Date.now() + 5 * 60 * 1000,
        }
        set({ pendingChallenge: challenge })
        return { ok: true, challenge }
      },

      verifyOtp: async (code) => {
        const challenge = get().pendingChallenge
        if (!challenge) {
          return { ok: false, error: 'Request an OTP first.' }
        }
        if (!/^\d{6}$/.test(code)) {
          return { ok: false, error: 'Enter the 6-digit OTP.' }
        }
        if (Date.now() > challenge.expiresAt) {
          return { ok: false, error: 'OTP expired. Request a new code.' }
        }

        if (env.dataMode === 'api' && env.apiBaseUrl && import.meta.env.MODE !== 'test') {
          try {
            const res = await apiRequest<{
              accessToken: string
              refreshToken: string
              user: {
                id: string
                name?: string
                initials?: string
                title?: string
                role: RoleKey
                department?: string
                phoneE164: string
                projectIds?: string[]
              }
            }>('/v1/auth/verify-otp', {
              method: 'POST',
              skipAuth: true,
              body: JSON.stringify({
                phone: challenge.phoneE164,
                otp: code,
                challengeId: challenge.challengeId,
                devicePlatform: getPlatform(),
              }),
            })
            await setAuthToken(res.accessToken)
            await setRefreshToken(res.refreshToken)

            const orbit = useOrbit.getState()
            const matched: User =
              orbit.db.users.find((u) => u.id === res.user.id) ?? {
                id: res.user.id,
                name: res.user.name || 'Orbit Member',
                initials: res.user.initials || 'OR',
                title: res.user.title || 'Team Member',
                role: res.user.role,
                department: res.user.department || 'Operations',
                projectIds: res.user.projectIds ?? [],
                phoneE164: res.user.phoneE164,
              }
            orbit.switchPersona(roleToPersona(res.user.role))
            orbit.setActiveUserId(res.user.id)
            set({
              isAuthenticated: true,
              userId: res.user.id,
              phoneE164: res.user.phoneE164,
              pendingChallenge: null,
            })
            void hydrateFromBackend()
            return { ok: true, user: matched }
          } catch (err) {
            return { ok: false, error: err instanceof Error ? err.message : 'Invalid OTP.' }
          }
        }

        const expected = challenge.localGeneratedOtp || SEED_DEMO_OTP
        if (code !== expected && !(challenge.isDemoAccount && code === SEED_DEMO_OTP)) {
          return { ok: false, error: 'Incorrect OTP. Try again.' }
        }

        const orbit = useOrbit.getState()
        const matched = orbit.db.users.find(
          (u) => normalizePhoneE164(u.phoneE164 || u.phone || '') === challenge.phoneE164 && u.isActive !== false,
        )
        if (!matched) {
          return { ok: false, error: 'Account not found or inactive.' }
        }

        orbit.switchPersona(roleToPersona(matched.role))
        orbit.setActiveUserId(matched.id)
        set({
          isAuthenticated: true,
          userId: matched.id,
          phoneE164: challenge.phoneE164,
          pendingChallenge: null,
        })
        return { ok: true, user: matched }
      },

      clearChallenge: () => set({ pendingChallenge: null }),

      signInAsUserDirect: (userId) => {
        const orbit = useOrbit.getState()
        const user = orbit.db.users.find((u) => u.id === userId)
        if (!user) return
        orbit.switchPersona(roleToPersona(user.role))
        orbit.setActiveUserId(user.id)
        set({
          isAuthenticated: true,
          userId: user.id,
          phoneE164: user.phoneE164 || user.phone || null,
          pendingChallenge: null,
        })
      },

      logout: async () => {
        if (env.dataMode === 'api' && env.apiBaseUrl && import.meta.env.MODE !== 'test') {
          await apiRequest('/v1/auth/logout', { method: 'POST', body: JSON.stringify({}) }).catch(() => {})
        }
        await setAuthToken(null)
        await setRefreshToken(null)
        useOrbit.getState().setActiveUserId(null)
        set({ isAuthenticated: false, userId: null, phoneE164: null, pendingChallenge: null })
      },
    }),
    {
      name: AUTH_STORAGE_KEY,
      storage: createJSONStorage(() => createOrbitStorage()),
      partialize: (s) => ({
        isAuthenticated: s.isAuthenticated,
        userId: s.userId,
        phoneE164: s.phoneE164,
      }),
    },
  ),
)
