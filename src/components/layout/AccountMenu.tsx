import type { ReactNode } from 'react'
import { Building2, Keyboard, LogOut, Monitor, Moon, Sun, Users } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Avatar } from '@/components/ui/display'
import { MenuItem, Popover } from '@/components/ui/overlays'
import { useAuth } from '@/store/auth'
import { useCurrentUser, useOrbit } from '@/store/useOrbitStore'
import { toast } from '@/store/ui'
import { useTheme, type ThemePref } from '@/store/theme'
import { useShell } from '@/store/shell'
import { cn } from '@/utils/format'

export function AccountMenu({
  align = 'right',
  trigger,
  block,
}: {
  align?: 'left' | 'right'
  block?: boolean
  trigger: (props: { onClick: () => void; 'aria-expanded': boolean; 'aria-haspopup': true }) => ReactNode
}) {
  const current = useCurrentUser()
  const company = useOrbit((s) => s.db.company)
  const logout = useAuth((s) => s.logout)
  const nav = useNavigate()
  const isSuperAdmin = current.role === 'super_admin'
  const canAdmin = current.role === 'executive' || current.role === 'project_manager'

  return (
    <Popover align={align} width={288} trigger={trigger} block={block}>
      {(close) => (
        <>
          <div className="flex items-center gap-3 px-3 pb-3 pt-2">
            <Avatar user={current} size="xl" />
            <div className="min-w-0">
              <p className="text-label font-semibold leading-snug text-ink">{current.name}</p>
              <p className="text-meta leading-snug text-ink-2">{current.title}{company.name ? `, ${company.name}` : ''}</p>
              {(current.phoneE164 || current.phone) && (
                <p className="mt-0.5 font-code text-micro text-ink-3">{current.phoneE164 || current.phone}</p>
              )}
            </div>
          </div>
          <div className="border-t border-line px-3 py-2">
            <ThemePicker />
          </div>
          <div className="border-t border-line pt-1">
            {isSuperAdmin && (
              <MenuItem
                onClick={() => {
                  close()
                  nav('/super-admin')
                }}
              >
                <Building2 size={15} className="text-tint" /> Super-Admin Onboarding
              </MenuItem>
            )}
            {canAdmin && (
              <MenuItem
                onClick={() => {
                  close()
                  nav('/admin')
                }}
              >
                <Users size={15} className="text-ink-2" /> Team & Mobile Onboarding
              </MenuItem>
            )}
            <div className="max-md:hidden">
              <MenuItem
                onClick={() => {
                  close()
                  useShell.getState().setShortcutsOpen(true)
                }}
              >
                <Keyboard size={15} className="text-ink-2" />
                <span className="flex-1">Keyboard shortcuts</span>
                <kbd className="font-sans text-micro text-ink-3">?</kbd>
              </MenuItem>
            </div>
            <MenuItem
              onClick={() => {
                close()
                void logout().then(() => toast('Signed out'))
              }}
            >
              <LogOut size={15} className="text-bad" />
              <span className="text-bad">Sign out</span>
            </MenuItem>
          </div>
        </>
      )}
    </Popover>
  )
}

const THEMES: { value: ThemePref; label: string; icon: typeof Sun }[] = [
  { value: 'system', label: 'Auto', icon: Monitor },
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
]

/** Light, dark, or follow the phone or computer */
function ThemePicker() {
  const pref = useTheme((s) => s.pref)
  const setPref = useTheme((s) => s.setPref)
  return (
    <div className="flex items-center gap-3">
      <span className="flex-1 text-label font-medium text-ink">Appearance</span>
      <div role="radiogroup" aria-label="Appearance" className="flex rounded-control bg-subtle p-0.5">
        {THEMES.map(({ value, label, icon: Icon }) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={pref === value}
            aria-label={label}
            title={label}
            onClick={() => setPref(value)}
            className={cn(
              'flex h-7 w-9 items-center justify-center rounded-[6px] transition-colors max-md:h-9 max-md:w-11',
              pref === value ? 'bg-raised text-ink shadow-[0_0_0_1px_var(--color-line-strong)]' : 'text-ink-3 hover:text-ink',
            )}
          >
            <Icon size={14} />
          </button>
        ))}
      </div>
    </div>
  )
}
