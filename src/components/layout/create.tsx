import type { ReactNode } from 'react'
import { CalendarDays, ClipboardList, FileText, HelpCircle, ListPlus, Package, ShieldAlert, Truck } from 'lucide-react'
import { useMatch, useNavigate } from 'react-router-dom'
import { hasUnits } from '@/features/build/model'
import { hasStore } from '@/features/projects/sections'
import { openMaterialRequest, openStoreForm } from '@/features/stores/ui'
import { openForm } from '@/store/ui'
import { can } from '@/utils/permissions'
import { useScope } from '@/utils/scope'

export interface CreateAction {
  label: string
  hint?: string
  icon: ReactNode
  onClick: () => void
}

/**
 * One place to start anything, from anywhere. The list follows the person and
 * the place: the project in view is filled in, and on a villa page so is the
 * villa. Villa sites ask their store for material; tower sites raise a request.
 */
export function useCreateActions(): { title: string; actions: CreateAction[] } {
  const scope = useScope()
  const nav = useNavigate()
  const { user, selected, db, allowed } = scope
  const unitMatch = useMatch('/projects/:projectId/units/:unitId')
  const projectMatch = useMatch('/projects/:projectId/*')
  const project = allowed.projects.find((p) => p.id === (projectMatch?.params.projectId ?? '')) ?? selected
  const unit = unitMatch ? db.units.find((u) => u.id === unitMatch.params.unitId) : undefined
  const projectId = project?.id
  const towerId = user.towerIds?.[0]
  const prefill = { projectId, towerId }
  const villas = !!project && hasUnits(db, project.id)
  const store = !!project && hasStore(db, project.id)
  const isSite = user.role === 'site_engineer'
  const keeper = user.role === 'stores'

  const all: (CreateAction & { show: boolean })[] = [
    { label: 'Daily report', hint: 'Work, workers and photos for today', icon: <FileText size={16} />, show: isSite && !villas, onClick: () => openForm({ kind: 'dpr', prefill }) },
    { label: 'Week plan', hint: "This week's villas and stages", icon: <CalendarDays size={16} />, show: villas && can(user, 'build.plan'), onClick: () => nav(`/projects/${projectId}/plan`) },
    {
      label: unit ? `Material for ${unit.name}` : 'Ask store for material',
      hint: 'From the site store, against the BOQ',
      icon: <Package size={16} />,
      // Engineers ask the store for their villas; managers and the store keeper do not draw material
      show: store && isSite,
      onClick: () => openMaterialRequest({ projectId: projectId!, unitId: unit?.id }),
    },
    { label: 'Ask for material', hint: 'Goes to the purchase team', icon: <Package size={16} />, show: !store && can(user, 'mr.create'), onClick: () => openForm({ kind: 'material_request', prefill }) },
    { label: 'New task', hint: 'Give work to someone', icon: <ListPlus size={16} />, show: can(user, 'task.create'), onClick: () => openForm({ kind: 'task', prefill }) },
    { label: 'Report problem', hint: 'Safety, quality or a stop on site', icon: <ShieldAlert size={16} />, show: can(user, 'issue.create'), onClick: () => openForm({ kind: 'issue', prefill }) },
    { label: 'Ask a question', hint: 'To the design team', icon: <HelpCircle size={16} />, show: can(user, 'rfi.create'), onClick: () => openForm({ kind: 'rfi', prefill }) },
    { label: 'Indent to head office', hint: 'When the store runs short', icon: <Truck size={16} />, show: store && keeper, onClick: () => openStoreForm({ kind: 'indent', projectId: projectId! }) },
    { label: 'New order', hint: 'To a supplier', icon: <ClipboardList size={16} />, show: !store && can(user, 'po.create'), onClick: () => openForm({ kind: 'purchase_order', prefill }) },
  ]

  return {
    title: unit ? `Add to ${unit.name}` : project ? `Add to ${project.shortName}` : 'Add',
    actions: all.filter((a) => a.show),
  }
}
