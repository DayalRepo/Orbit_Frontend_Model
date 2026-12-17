import { useState, type ReactNode } from 'react'
import { Check, Keyboard, Monitor, Moon, RotateCcw, Sun } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/controls'
import { Avatar } from '@/components/ui/display'
import { MenuItem, Popover, Sheet } from '@/components/ui/overlays'
import { PERSONA_LABEL, PERSONA_USER } from '@/data/users'
import { useCurrentUser, useOrbit } from '@/store/useOrbitStore'
import { toast } from '@/store/ui'
import { useTheme, type ThemePref } from '@/store/theme'
import { useShell } from '@/store/shell'
import { cn } from '@/utils/format'
import type { PersonaId } from '@/types'

const PERSONAS: PersonaId[] = ['executive', 'project_manager', 'site_engineer', 'qc', 'stores']

export function useSwitchPersona() {
  const switchPersona = useOrbit((s) => s.switchPersona)
  const users = useOrbit((s) => s.db.users)
  const nav = useNavigate()
  return (p: PersonaId) => {
    switchPersona(p)
    nav('/home')
    toast(`Now viewing as ${users.find((u) => u.id === PERSONA_USER[p])?.name}`)
  }
}

export function ResetDialog({ onClose }: { onClose: () => void }) {
  const reset = useOrbit((s) => s.resetDemo)
  const nav = useNavigate()
  return (
    <Sheet
      title="Reset demo?"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            onClick={() => {
              reset()
              onClose()
              nav('/home')
              toast('Demo is reset')
            }}
          >
            Reset demo
          </Button>
        </>
      }
    >
      <p className="text-body text-ink-2">Everything you added or changed will be removed. The first demo data will come back.</p>
    </Sheet>
  )
}

export function AccountMenu({
  align = 'right',
  trigger,
  block,
}: {
  align?: 'left' | 'right'
  block?: boolean
  trigger: (props: { onClick: () => void; 'aria-expanded': boolean; 'aria-haspopup': true }) => ReactNode
}) {
  const persona = useOrbit((s) => s.persona)
  const users = useOrbit((s) => s.db.users)
  const current = useCurrentUser()
  const change = useSwitchPersona()
  const [confirm, setConfirm] = useState(false)

  return (
    <>
      <Popover align={align} width={300} trigger={trigger} block={block}>
        {(close) => (
          <>
            <div className="flex items-center gap-3 px-3 pb-3 pt-2">
              <Avatar user={current} size={42} />
              <div className="min-w-0">
                <p className="truncate text-label font-semibold">{current.name}</p>
                <p className="truncate text-meta text-ink-2">{current.title}, Hallmark Residences</p>
              </div>
            </div>
            <div className="border-t border-line pt-1">
              <p className="px-3 pb-1 pt-2 text-micro font-medium text-ink-3">Viewing as</p>
              {PERSONAS.map((p) => {
                const u = users.find((x) => x.id === PERSONA_USER[p])
                return (
                  <MenuItem
                    key={p}
                    active={p === persona}
                    onClick={() => {
                      close()
                      if (p !== persona) change(p)
                    }}
                  >
                    <Avatar user={u} size={30} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{u?.name}</span>
                      <span className="block truncate text-meta text-ink-2">{PERSONA_LABEL[p]}</span>
                    </span>
                    {p === persona && <Check size={15} />}
                  </MenuItem>
                )
              })}
            </div>
            <div className="mt-1 border-t border-line px-3 py-2">
              <ThemePicker />
            </div>
            <div className="border-t border-line pt-1">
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
                  setConfirm(true)
                }}
              >
                <RotateCcw size={15} className="text-ink-2" /> Reset demo
              </MenuItem>
            </div>
          </>
        )}
      </Popover>
      {confirm && <ResetDialog onClose={() => setConfirm(false)} />}
    </>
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
      <span className="flex-1 text-label font-medium text-ink">Colours</span>
      <div role="radiogroup" aria-label="Colours" className="flex rounded-control bg-subtle p-0.5">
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
