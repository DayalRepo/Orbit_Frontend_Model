import type { ReactNode } from 'react'
import { useAuth } from '@/store/auth'
import { LoginPage } from './LoginPage'

export function AuthGate({ children }: { children: ReactNode }) {
  const isAuthenticated = useAuth((s) => s.isAuthenticated)
  if (isAuthenticated) return <>{children}</>
  return <LoginPage />
}
