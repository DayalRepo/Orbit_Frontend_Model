import { useEffect, useState } from 'react'
import { Network } from '@capacitor/network'
import { Plus, Search, WifiOff } from 'lucide-react'
import { Link, Outlet, useLocation, useMatch, useNavigate, useSearchParams } from 'react-router-dom'
import { IconButton } from '@/components/ui/controls'
import { getPlatformIconSpec } from '@/components/ui/Icon'
import { OrbitLogo } from '@/components/ui/ArchMark'
import { OrbitMark } from '@/components/ui/orbit'
import { hapticLight, hapticMedium } from '@/platform/haptics'
import { isNativePlatform } from '@/platform/runtime'
import { Avatar } from '@/components/ui/display'
import { ActionSheet, Toaster } from '@/components/ui/overlays'
import { parseRecordParam } from '@/components/records/useRecord'
import { ROLE_LABELS } from '@/config/roles'
import { worksOnOneProject } from '@/utils/permissions'
import { useOrbit } from '@/store/useOrbitStore'
import { useShell } from '@/store/shell'
import { useUI } from '@/store/ui'
import { cn } from '@/utils/format'
import { useScope } from '@/utils/scope'
import { FormHost } from '@/features/forms/FormHost'
import { RecordDrawer } from '@/features/records/RecordDrawer'
import { BuildOverlays } from '@/features/build/UnitDrawer'
import { useBuildUI } from '@/features/build/model'
import { useStoresUI } from '@/features/stores/ui'
import { useLiveSync } from '@/services/useLiveSync'
import { NotificationsPanel } from './NotificationsPanel'
import { SearchPalette } from './SearchPalette'
import { AccountMenu } from './AccountMenu'
import { ProjectSelector } from './ProjectSelector'
import { Sidebar } from './Sidebar'
import { navTour, useRoleNav } from './nav'
import { BellButton, DesktopTopBar } from './TopBar'
import { useCreateActions } from './create'
import { ShortcutsSheet, useShortcuts } from './shortcuts'

/** Shows when the phone loses signal. Work is kept on the device in the meantime. */
function OfflineBanner() {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine))
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)

    let removeNet: (() => void) | undefined
    if (isNativePlatform()) {
      void Network.getStatus().then((s) => setOnline(s.connected)).catch(() => {})
      const handle = Network.addListener('networkStatusChange', (s) => setOnline(s.connected))
      removeNet = () => {
        void handle.then((h) => h.remove()).catch(() => {})
      }
    }

    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
      removeNet?.()
    }
  }, [])
  if (online) return null
  return (
    <div role="status" className="pt-safe flex items-center justify-center gap-2 bg-warn-soft px-4 py-2 text-meta font-semibold text-warn">
      <WifiOff size={14} /> No internet. Your work is saved on this device.
    </div>
  )
}

function CreateFab() {
  const [open, setOpen] = useState(false)
  const { title, actions } = useCreateActions()
  const iconSpec = getPlatformIconSpec()
  if (!actions.length) return null
  return (
    <>
      <button
        onClick={() => {
          hapticMedium()
          setOpen(true)
        }}
        data-tour="new"
        aria-label="Add"
        className={cn(
          'mobile-bottom-chrome fixed bottom-[calc(82px+var(--safe-bottom))] right-4 z-30 flex size-12 items-center justify-center bg-tint text-on-tint shadow-fab transition-all active:scale-95 md:hidden',
          iconSpec.platform === 'ios' ? 'rounded-full' : 'rounded-[14px]',
        )}
      >
        <Plus size={22} strokeWidth={iconSpec.fabStroke} />
      </button>
      {open && <ActionSheet title={title} onClose={() => setOpen(false)} actions={actions} />}
    </>
  )
}

/** Keeps the last few items and villas a person opened, for the sidebar's Recent list */
function useRememberOpened() {
  const persona = useOrbit((s) => s.persona)
  const remember = useShell((s) => s.remember)
  const [params] = useSearchParams()
  const record = parseRecordParam(params.get('record'))
  const unitRoute = useMatch('/projects/:projectId/units/:unitId')?.params
  const drawerUnit = useBuildUI((s) => s.unitId)
  const units = useOrbit((s) => s.db.units)
  const recordKey = record ? `${record.kind}:${record.id}` : ''

  useEffect(() => {
    if (record) remember(persona, { type: 'record', ref: record, at: Date.now() })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recordKey, persona, remember])

  useEffect(() => {
    const id = unitRoute?.unitId ?? drawerUnit
    const unit = id ? units.find((u) => u.id === id) : undefined
    if (unit) remember(persona, { type: 'unit', id: unit.id, projectId: unit.projectId, at: Date.now() })
  }, [unitRoute?.unitId, drawerUnit, units, persona, remember])
}

/** Project picker under the phone header; project pages carry their own title */
function MobileProjectBar() {
  const { pathname } = useLocation()
  const { user } = useScope()
  if (worksOnOneProject(user) || /^\/projects\/./.test(pathname) || pathname === '/ask' || pathname === '/admin' || pathname === '/super-admin') return null
  return (
    <div className="px-4 pt-3 md:hidden">
      <ProjectSelector fullWidth />
    </div>
  )
}

/** Dismisses any open transient overlays/drawers so nav bar clicks ALWAYS switch screens immediately */
export function dismissTransientOverlays() {
  useBuildUI.getState().close()
  useStoresUI.getState().close()
  const ui = useUI.getState()
  if (ui.form) ui.closeForm()
  if (ui.searchOpen) ui.setSearchOpen(false)
  if (ui.notificationsOpen) ui.setNotificationsOpen(false)
}

function MobileHeader() {
  const setSearch = useUI((s) => s.setSearchOpen)
  const navigate = useNavigate()
  const { user, selected } = useScope()
  const iconSpec = getPlatformIconSpec()
  const isAndroid = iconSpec.platform === 'android'
  const tower = user.role === 'site_engineer' ? selected?.towers.find((t) => user.towerIds?.includes(t.id)) : undefined
  const scopePill = tower
    ? `${tower.name} · ${selected?.shortName}`
    : worksOnOneProject(user) && selected
      ? selected.shortName
      : ROLE_LABELS[user.role] ?? user.title

  return (
    <header
      className={cn(
        'pt-safe sticky top-0 z-20 flex items-center gap-1 border-b border-line/80 pl-3.5 pr-2 md:hidden',
        isAndroid ? 'min-h-14 bg-canvas' : 'min-h-12 bg-canvas/90 backdrop-blur-xl',
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2 py-1.5">
        <OrbitLogo size={22} />
        <span className="shrink-0 text-[16px] font-semibold tracking-[-0.02em] text-ink">Orbit</span>
        <span className="min-w-0 truncate rounded-full bg-surface px-2.5 py-0.5 text-micro font-medium text-ink-2 shadow-[inset_0_0_0_1px_var(--color-line-strong)]">
          {scopePill}
        </span>
      </div>
      <div className="flex shrink-0 items-center">
        <IconButton
          label="Ask Orbit AI"
          onClick={() => {
            hapticLight()
            dismissTransientOverlays()
            navigate('/ask')
          }}
        >
          <OrbitMark size={18} className="text-tint" />
        </IconButton>
        <IconButton data-tour="search" label="Search site records" onClick={() => setSearch(true)}>
          <Search size={iconSpec.headerSize} strokeWidth={iconSpec.headerStroke} />
        </IconButton>
        <BellButton />
        <AccountMenu
          trigger={(p) => (
            <button {...p} className="flex size-10 items-center justify-center rounded-full" aria-label="Profile and settings">
              <Avatar user={user} size={28} />
            </button>
          )}
        />
      </div>
    </header>
  )
}

function BottomNav() {
  const { phone } = useRoleNav()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const iconSpec = getPlatformIconSpec()
  const isAndroid = iconSpec.platform === 'android'

  // Determine exact active item without `/projects/:id` colliding with `/projects/:id/stores` or `/projects/:id/passes`
  const matchTab = (to: string) => {
    const clean = to.split('?')[0]
    if (pathname === clean) return true
    if (clean === '/projects') return pathname === '/projects' || pathname.startsWith('/projects/')
    // If another tab is a deeper path under `clean`, only match `clean` exactly
    const hasDeeperSibling = phone.some((p) => {
      const other = p.to.split('?')[0]
      return other !== clean && other.startsWith(`${clean}/`)
    })
    if (hasDeeperSibling) return pathname === clean
    return pathname.startsWith(`${clean}/`)
  }

  return (
    <nav
      className={cn(
        'mobile-bottom-chrome pb-safe pointer-events-auto fixed inset-x-0 bottom-0 z-40 grid border-t border-line md:hidden',
        isAndroid ? 'bg-surface' : 'bg-canvas/95 backdrop-blur-xl',
      )}
      style={{ gridTemplateColumns: `repeat(${Math.max(1, phone.length)}, minmax(0, 1fr))` }}
      aria-label="Primary"
    >
      {phone.map(({ to, label, short, icon: Icon, count }) => {
        const isActive = matchTab(to)
        return (
          <Link
            key={to}
            to={to}
            onClick={(e) => {
              e.preventDefault()
              hapticLight()
              dismissTransientOverlays()
              navigate(to)
            }}
            data-tour={navTour(to)}
            aria-current={isActive ? 'page' : undefined}
            className={cn(
              'relative flex touch-manipulation select-none flex-col items-center justify-center gap-0.5 text-[11px] font-medium leading-tight active:opacity-75',
              isAndroid ? 'min-h-[62px] py-1' : 'min-h-[54px] py-1',
              isActive ? 'text-ink' : 'text-ink-3',
            )}
          >
            <span
              className={cn(
                'relative flex items-center justify-center rounded-full transition-colors',
                isAndroid ? 'h-7 w-13' : 'h-7 w-12',
                isActive && 'bg-subtle',
              )}
            >
              <Icon size={iconSpec.navSize} strokeWidth={isActive ? iconSpec.navActiveStroke : iconSpec.navStroke} />
              {!!count && (
                <span className="absolute -right-0.5 -top-1 min-w-4 rounded-full bg-bad px-1 text-center text-[10px] font-semibold leading-4 tnum text-on-tint ring-2 ring-canvas">
                  {count > 99 ? '99+' : count}
                </span>
              )}
            </span>
            <span className="max-w-full truncate px-0.5">{short ?? label}</span>
          </Link>
        )
      })}
    </nav>
  )
}

export function AppShell() {
  const { pathname } = useLocation()
  const inConversation = useMatch('/chat/:id')
  const isAskRoute = pathname === '/ask'
  const collapsed = useShell((s) => s.collapsed)
  useShortcuts()
  useRememberOpened()
  useLiveSync()

  useEffect(() => {
    dismissTransientOverlays()
    window.scrollTo(0, 0)
  }, [pathname])

  const hideMobileChrome = !!inConversation
  const isFullViewportRoute = !!inConversation || isAskRoute
  const showFab = !hideMobileChrome && !isAskRoute && !pathname.startsWith('/chat')

  return (
    <div
      className={cn(
        'overflow-x-clip transition-[padding] duration-200',
        isFullViewportRoute ? 'h-[var(--vv-height,100dvh)]' : 'min-h-[var(--vv-height,100dvh)]',
        collapsed ? 'md:pl-[60px]' : 'md:pl-64',
      )}
    >
      <Sidebar />
      <div className={cn('flex min-w-0 flex-col', isFullViewportRoute ? 'h-full min-h-0' : 'min-h-[var(--vv-height,100dvh)]')}>
        <OfflineBanner />
        {!hideMobileChrome && <MobileHeader />}
        <DesktopTopBar />
        {!hideMobileChrome && <MobileProjectBar />}
        <main
          className={cn(
            'min-w-0 flex-1',
            isFullViewportRoute
              ? 'flex min-h-0 flex-col overflow-hidden pb-0'
              : !hideMobileChrome && 'app-main-padded pb-[calc(var(--mobile-nav-h)+18px)] md:pb-0',
          )}
        >
          <Outlet />
        </main>
      </div>
      {!hideMobileChrome && <BottomNav />}
      {showFab && <CreateFab />}
      <RecordDrawer />
      <BuildOverlays />
      <FormHost />
      <NotificationsPanel />
      <SearchPalette />
      <ShortcutsSheet />
      <Toaster />
    </div>
  )
}
