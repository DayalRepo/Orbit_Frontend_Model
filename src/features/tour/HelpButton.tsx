import { CircleHelp, Map as MapIcon, MousePointerClick } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import { IconButton } from '@/components/ui/controls'
import { MenuItem, Popover } from '@/components/ui/overlays'
import { useOrbit } from '@/store/useOrbitStore'
import { startTour } from './store'
import { TOURS } from './tours'

/** The ? at the top of every page: how this page works, or how the whole week runs */
export function HelpButton() {
  const persona = useOrbit((s) => s.persona)
  const { pathname, search } = useLocation()
  const tour = TOURS[persona]
  if (!tour) return null
  const here = tour.chapters.findIndex((c) => c.match(pathname, search))
  return (
    <Popover
      align="right"
      width={260}
      trigger={(p) => (
        <IconButton {...p} data-tour="help" label="How Orbit works">
          <CircleHelp size={18} strokeWidth={1.75} />
        </IconButton>
      )}
    >
      {(close) => (
        <>
          {here >= 0 && (
            <MenuItem onClick={() => { close(); startTour(persona, { chapter: here, single: true }) }}>
              <MousePointerClick size={15} className="shrink-0 text-ink-2" />
              <span className="min-w-0 flex-1">
                <span className="block">How this page works</span>
                <span className="block text-meta font-normal text-ink-3">{tour.chapters[here].title}, {tour.chapters[here].steps.length} steps</span>
              </span>
            </MenuItem>
          )}
          <MenuItem onClick={() => { close(); startTour(persona) }}>
            <MapIcon size={15} className="shrink-0 text-ink-2" />
            <span className="min-w-0 flex-1">
              <span className="block">How my work runs</span>
              <span className="block text-meta font-normal text-ink-3">Full tour, about {tour.minutes} minutes</span>
            </span>
          </MenuItem>
        </>
      )}
    </Popover>
  )
}
