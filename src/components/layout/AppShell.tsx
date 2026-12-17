import { useEffect, useState } from 'react'
import { Network } from '@capacitor/network'
import { Plus, Search, WifiOff } from 'lucide-react'
import { Link, Outlet, useLocation, useMatch, useSearchParams } from 'react-router-dom'
import { IconButton } from '@/components/ui/controls'
import { getPlatformIconSpec } from '@/components/ui/Icon'
import { OrbitLogo } from '@/components/ui/ArchMark'
import { hapticLight, hapticMedium } from '@/platform/haptics'
import { isNativePlatform } from '@/platform/runtime'
import { Avatar } from '@/components/ui/display'
import { ActionSheet, Toaster } from '@/components/ui/overlays'
import { parseRecordParam } from '@/components/records/useRecord'
import { PERSONA_LABEL } from '@/data/users'
import { worksOnOneProject } from '@/utils/permissions'
import { useOrbit } from '@/store/useOrbitStore'
import { useShell } from '@/store/shell'
import { useUI } from '@/store/ui'
import { cn } from '@/utils/format'
import { useScope } from '@/utils/scope'
import { FormHost } from '@/features/forms/FormHost'
import { RecordDrawer } from '@/features/records/RecordDrawer'
import { BuildOverlays } from '@/features/build/UnitDrawer'
import { HelpButton } from '@/features/tour/HelpButton'
import { TourOverlay } from '@/features/tour/TourOverlay'
import { EmbedBridge } from '@/features/dev-video/EmbedBridge'
import { EMBED } from '@/app/embed'
import { useBuildUI } from '@/features/build/model'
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
      <WifiOff size={14} /> No internet. Your work is saved on this phone.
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
          'mobile-bottom-chrome fixed bottom-[calc(76px+var(--safe-bottom))] right-4 z-30 flex size-14 items-center justify-center bg-tint text-on-tint shadow-fab transition-all active:scale-95 md:hidden',
          iconSpec.platform === 'ios' ? 'rounded-full' : 'rounded-[16px]',
        )}
      >
        <Plus size={iconSpec.fabSize} strokeWidth={iconSpec.fabStroke} />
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
  // People on one project have nothing to pick; the header already names it
  if (worksOnOneProject(user) || /^\/projects\/./.test(pathname) || pathname === '/ask') return null
  return (
    <div className="px-4 pt-3 md:hidden">
      <ProjectSelector fullWidth />
    </div>
  )
}

function MobileHeader() {
  const setSearch = useUI((s) => s.setSearchOpen)
  const persona = useOrbit((s) => s.persona)
  const { user, selected } = useScope()
  const iconSpec = getPlatformIconSpec()
  const isAndroid = iconSpec.platform === 'android'
  const tower = user.role === 'site_engineer' ? selected?.towers.find((t) => user.towerIds?.includes(t.id)) : undefined
  return (
    <header
      className={cn(
        'pt-safe sticky top-0 z-20 flex items-center gap-0.5 border-b border-line/70 pl-4 pr-2 md:hidden',
        isAndroid ? 'min-h-14 bg-canvas/98' : 'min-h-12 bg-canvas/80 backdrop-blur-xl',
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2 py-1">
        <OrbitLogo size={20} />
        <span className="text-[16px] font-semibold tracking-[-0.02em]">Orbit</span>
        <span className="ml-1 truncate rounded-full px-2 py-0.5 text-micro font-medium text-ink-2 shadow-[inset_0_0_0_1px_var(--color-line-strong)]">{tower ? `${tower.name} · ${selected?.shortName}` : worksOnOneProject(user) && selected ? selected.shortName : PERSONA_LABEL[persona]}</span>
      </div>
      <IconButton data-tour="search" label="Ask Orbit or search" onClick={() => setSearch(true)}>
        <Search size={iconSpec.headerSize} strokeWidth={iconSpec.headerStroke} />
      </IconButton>
      <HelpButton />
      <BellButton />
      <AccountMenu
        trigger={(p) => (
          <button {...p} className="flex size-11 items-center justify-center" aria-label="Profile and role">
            <Avatar user={user} size={28} />
          </button>
        )}
      />
    </header>
  )
}

function BottomNav() {
  const { phone } = useRoleNav()
  const { pathname } = useLocation()
  const iconSpec = getPlatformIconSpec()
  const isAndroid = iconSpec.platform === 'android'
  return (
    <nav
      className={cn(
        'mobile-bottom-chrome pb-safe fixed inset-x-0 bottom-0 z-30 grid border-t border-line md:hidden',
        isAndroid ? 'bg-surface/98' : 'bg-canvas/85 backdrop-blur-xl',
      )}
      style={{ gridTemplateColumns: `repeat(${phone.length}, minmax(0, 1fr))` }}
      aria-label="Primary"
    >
      {phone.map(({ to, label, short, icon: Icon, count }) => {
        const isActive = pathname === to || pathname.startsWith(`${to}/`)
        return (
          <Link
            key={to}
            to={to}
            onClick={() => hapticLight()}
            data-tour={navTour(to)}
            aria-current={isActive ? 'page' : undefined}
            className={cn(
              'relative flex flex-col items-center justify-center gap-1 text-micro font-medium',
              isAndroid ? 'h-[64px]' : 'h-[54px]',
              isActive ? 'text-ink' : 'text-ink-3',
            )}
          >
            <span
              className={cn(
                'relative flex items-center justify-center rounded-full transition-colors',
                isAndroid ? 'h-8 w-14' : 'h-7 w-12',
                isActive && 'bg-subtle',
              )}
            >
              <Icon size={iconSpec.navSize} strokeWidth={isActive ? iconSpec.navActiveStroke : iconSpec.navStroke} />
              {!!count && (
                <span className="absolute -right-0.5 -top-1 min-w-4 rounded-full bg-bad px-1 text-center text-[10px] font-semibold leading-4 tnum text-on-tint ring-2 ring-canvas">{count > 99 ? '99+' : count}</span>
              )}
            </span>
            <span className="max-w-full truncate px-1">{short ?? label}</span>
          </Link>
        )
      })}
    </nav>
  )
}

export function AppShell() {
  const { pathname } = useLocation()
  const inConversation = useMatch('/chat/:id')
  const collapsed = useShell((s) => s.collapsed)
  useShortcuts()
  useRememberOpened()

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  const hideMobileChrome = !!inConversation

  return (
    <div className={cn('min-h-dvh transition-[padding] duration-200', collapsed ? 'md:pl-[60px]' : 'md:pl-64')}>
      <Sidebar />
      <div className="flex min-h-dvh min-w-0 flex-col">
        <OfflineBanner />
        {!hideMobileChrome && <MobileHeader />}
        <DesktopTopBar />
        {!hideMobileChrome && <MobileProjectBar />}
        <main className={cn('min-w-0 flex-1', !hideMobileChrome && 'pb-[calc(72px+var(--safe-bottom))] md:pb-0')}>
          <Outlet />
        </main>
      </div>
      {!hideMobileChrome && <BottomNav />}
      {!hideMobileChrome && <CreateFab />}
      <RecordDrawer />
      <BuildOverlays />
      <FormHost />
      <NotificationsPanel />
      <SearchPalette />
      <ShortcutsSheet />
      <Toaster />
      <TourOverlay />
      {EMBED && <EmbedBridge />}
    </div>
  )
}
