import type { Project } from '@/types'
import { cn } from '@/utils/format'
import { projectImage, projectImagePosition } from '@/data/stock'

/**
 * A small line elevation drawn from the project's real form. It identifies the
 * project at a glance: Treasor reads as two tall towers, Oakshir as low villas.
 */
export function ArchMark({ project, size = 36, className }: { project?: Project; size?: number; className?: string }) {
  if (project) return (
    <img
      src={projectImage(project.id)}
      alt=""
      loading="lazy"
      className={cn('shrink-0 rounded-control object-cover shadow-[inset_0_0_0_1px_var(--color-line)]', className)}
      style={{ width: size, height: size, objectPosition: projectImagePosition(project.id) }}
    />
  )
  return (
    <span
      className={cn('inline-flex shrink-0 items-center justify-center rounded-control bg-subtle shadow-[inset_0_0_0_1px_var(--color-line)]', className)}
      style={{ width: size, height: size }}
      aria-hidden
    >
      <svg viewBox="0 0 32 32" width={size * 0.78} height={size * 0.78} fill="none" stroke="currentColor" strokeWidth="1.1" className="text-ink">
        {project ? <Elevation project={project} /> : <Portfolio />}
      </svg>
    </span>
  )
}

function floors(x: number, y: number, w: number, h: number, step: number) {
  const lines = []
  for (let ly = y + step; ly < y + h - 0.5; ly += step) {
    lines.push(<path key={ly} d={`M${x} ${ly}H${x + w}`} strokeWidth="0.55" opacity="0.55" />)
  }
  return lines
}

function Block({ x, top, w, step }: { x: number; top: number; w: number; step: number }) {
  const h = 28 - top
  return (
    <g>
      <rect x={x} y={top} width={w} height={h} />
      {floors(x, top, w, h, step)}
    </g>
  )
}

function Villa({ x, w, h }: { x: number; w: number; h: number }) {
  const top = 28 - h
  return (
    <g>
      <path d={`M${x} 28V${top + 3}L${x + w / 2} ${top}L${x + w} ${top + 3}V28`} />
      <path d={`M${x} ${top + 3 + (h - 3) / 2}H${x + w}`} strokeWidth="0.55" opacity="0.55" />
    </g>
  )
}

function Elevation({ project }: { project: Project }) {
  const ground = <path d="M3 28H29" />
  switch (project.id) {
    case 'p-treasor':
      return <>{ground}<Block x={7} top={4} w={8} step={2.4} /><Block x={17} top={8} w={8} step={2.4} /></>
    case 'p-skyrena':
      return <>{ground}<Block x={6} top={13} w={9} step={2.6} /><Block x={17} top={13} w={9} step={2.6} /></>
    case 'p-sunnyside':
      return <>{ground}<Block x={8} top={16} w={16} step={2.4} /></>
    case 'p-altus':
      return <>{ground}<Block x={11} top={6} w={10} step={2.2} /><path d="M16 6V3" /></>
    case 'p-oakshir':
      return <>{ground}<Villa x={4} w={7} h={11} /><Villa x={12.5} w={7} h={11} /><Villa x={21} w={7} h={11} /></>
    case 'p-nature':
      return <>{ground}<Villa x={6} w={9} h={13} /><Villa x={17} w={9} h={13} /></>
    default:
      return <>{ground}<Block x={10} top={10} w={12} step={3} /></>
  }
}

function Portfolio() {
  return (
    <>
      <path d="M3 28H29" />
      <Block x={5} top={8} w={6} step={2.8} />
      <Block x={13} top={15} w={6} step={2.8} />
      <Villa x={21} w={6} h={10} />
    </>
  )
}

export function OrbitLogo({ size = 22 }: { size?: number }) {
  return (
    <img
      src="/brand/orbit-icon.png"
      alt=""
      width={size}
      height={size}
      draggable={false}
      className="shrink-0 select-none object-contain"
      aria-hidden
    />
  )
}
