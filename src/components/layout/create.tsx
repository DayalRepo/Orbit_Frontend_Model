import type { ReactNode } from 'react'
import { CalendarDays, ClipboardList, FileText, HardHat, HelpCircle, ListPlus, Package, PackageCheck, ShieldAlert, Truck, Undo2, UserPlus } from 'lucide-react'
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
  const project = allowed.projects.find((p) => p.id === (projectMatch?.params.projectId ?? '')) ?? selected ?? allowed.projects[0]
  const unit = unitMatch ? db.units.find((u) => u.id === unitMatch.params.unitId) : undefined
  const projectId = project?.id
  const towerId = user.towerIds?.[0]
  const prefill = { projectId, towerId }
  const villas = !!project && hasUnits(db, project.id)
  const store = !!project && hasStore(db, project.id)
  const isSite = user.role === 'site_engineer'
  const keeper = user.role === 'stores'
  const nextReceivablePO = projectId
    ? db.storePOs.find((p) => p.projectId === projectId && (p.status === 'approved' || p.status === 'part_received'))
    : undefined

  // Safety Officer gets a focused HSE action sheet
  if (user.role === 'safety' && projectId) {
    const safetyActions: CreateAction[] = [
      { label: 'Log safety inspection', hint: 'PPE, scaffold, electrical & housekeeping walk', icon: <HardHat size={16} />, onClick: () => nav(`/projects/${projectId}/safety`) },
      { label: 'Report safety hazard', hint: 'Log unsafe condition or stop-work alert', icon: <ShieldAlert size={16} />, onClick: () => openForm({ kind: 'issue', prefill: { ...prefill, category: 'Safety' } }) },
      { label: 'Raise safety NCR', hint: 'Non-conformance report with CAPA & fix date', icon: <ShieldAlert size={16} />, onClick: () => nav(`/projects/${projectId}/ncrs`) },
      { label: 'Assign safety task', hint: 'Give a corrective action to a site engineer', icon: <ListPlus size={16} />, onClick: () => openForm({ kind: 'task', prefill }) },
    ]
    return { title: `${project.shortName} Safety`, actions: safetyActions }
  }

  // Store In-charge gets a focused warehouse action sheet
  if (keeper && projectId) {
    const storeActions: CreateAction[] = [
      { label: 'Raise indent', hint: 'Request replenishment from PM & head office', icon: <Truck size={16} />, onClick: () => openStoreForm({ kind: 'indent', projectId }) },
      { label: 'Material / Gate Pass', hint: 'Issue Need Pass, Gate Out/In or transfer', icon: <ClipboardList size={16} />, onClick: () => nav(`/projects/${projectId}/passes`) },
      {
        label: 'Log Goods Receipt (GRN)',
        hint: nextReceivablePO ? `Receive against ${nextReceivablePO.code}` : 'Open incoming procurement orders',
        icon: <PackageCheck size={16} />,
        onClick: () => (nextReceivablePO ? openStoreForm({ kind: 'grn', poId: nextReceivablePO.id }) : nav(`/projects/${projectId}/stores?view=orders`)),
      },
      { label: 'Log Site Return', hint: 'Check in extra materials from tasks or villas', icon: <Undo2 size={16} />, onClick: () => openStoreForm({ kind: 'return', projectId }) },
      { label: 'Report warehouse issue', hint: 'Shortage, damaged stock or delivery delay', icon: <ShieldAlert size={16} />, onClick: () => openForm({ kind: 'issue', prefill }) },
    ]
    return { title: `${project.shortName} Warehouse`, actions: storeActions }
  }

  const all: (CreateAction & { show: boolean })[] = [
    { label: 'New task', hint: 'Assign work with due date and owner', icon: <ListPlus size={16} />, show: can(user, 'task.create'), onClick: () => openForm({ kind: 'task', prefill }) },
    { label: 'Report problem', hint: 'Safety, quality, rework or delay on site', icon: <ShieldAlert size={16} />, show: can(user, 'issue.create'), onClick: () => openForm({ kind: 'issue', prefill }) },
    { label: 'Ask a question', hint: 'Raise an RFI to the design team', icon: <HelpCircle size={16} />, show: can(user, 'rfi.create'), onClick: () => openForm({ kind: 'rfi', prefill }) },
    { label: 'Daily report', hint: 'Work, workers and photos for today', icon: <FileText size={16} />, show: isSite && !villas, onClick: () => openForm({ kind: 'dpr', prefill }) },
    { label: 'Week plan', hint: "This week's villas and stages", icon: <CalendarDays size={16} />, show: villas && can(user, 'build.plan'), onClick: () => nav(`/projects/${projectId}/plan`) },
    {
      label: unit ? `Material for ${unit.name}` : 'Ask store for material',
      hint: 'From the site store, against the BOQ',
      icon: <Package size={16} />,
      show: store && isSite,
      onClick: () => openMaterialRequest({ projectId: projectId!, unitId: unit?.id }),
    },
    { label: 'Return extra material', hint: 'Send unused material back to warehouse', icon: <Undo2 size={16} />, show: store && isSite && !!projectId, onClick: () => openStoreForm({ kind: 'return', projectId: projectId!, unitId: unit?.id }) },
    { label: 'Ask for material', hint: 'Goes to the purchase team', icon: <Package size={16} />, show: !store && can(user, 'mr.create'), onClick: () => openForm({ kind: 'material_request', prefill }) },
    { label: 'Material / Need Pass', hint: 'Urgent pass or gate release', icon: <ClipboardList size={16} />, show: !!projectId && can(user, 'pass.create'), onClick: () => nav(`/projects/${projectId}/passes`) },
    { label: 'Raise NCR', hint: 'Non-conformance report & CAPA', icon: <ShieldAlert size={16} />, show: !!projectId && can(user, 'ncr.create'), onClick: () => nav(`/projects/${projectId}/ncrs`) },
    { label: 'Safety & PTW Hub', hint: 'Safety walks, permits-to-work & toolbox talks', icon: <HardHat size={16} />, show: !!projectId && can(user, 'safety.inspect') && user.role !== 'site_engineer', onClick: () => nav(`/projects/${projectId}/safety`) },
    { label: 'New PO / Order', hint: 'Order material from a supplier', icon: <Truck size={16} />, show: !store && can(user, 'po.create'), onClick: () => openForm({ kind: 'purchase_order', prefill }) },
    { label: 'Onboard team / org', hint: 'Add mobile number for instant OTP login', icon: <UserPlus size={16} />, show: user.role === 'executive' || user.role === 'project_manager', onClick: () => nav('/admin') },
  ]

  return {
    title: unit ? `Add to ${unit.name}` : project ? `Add to ${project.shortName}` : 'Add',
    actions: all.filter((a) => a.show),
  }
}
