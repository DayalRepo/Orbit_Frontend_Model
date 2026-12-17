import { useOrbit } from '@/store/useOrbitStore'
import { toast, useUI } from '@/store/ui'
import { storageStatus } from '@/store/useOrbitStore'
import type { RecordRef } from '@/types'
import { DeliveryForm, AssignVendorForm, MaterialRequestForm, PurchaseOrderForm } from './ProcurementForms'
import { DPRForm, ProgressForm, ReassignWorkersForm } from './SiteForms'
import { IssueForm, RFIForm, TaskForm } from './WorkForms'

export interface FormProps {
  prefill: Record<string, unknown>
  onClose: () => void
  /** Report success; finishes any task or insight waiting on this form */
  onDone: (message: string, ref?: RecordRef) => void
}

export function FormHost() {
  const request = useUI((s) => s.form)
  const close = useUI((s) => s.closeForm)
  const completeTask = useOrbit((s) => s.completeTask)
  const markHandled = useOrbit((s) => s.markInsightHandled)

  if (!request) return null

  const props: FormProps = {
    prefill: request.prefill ?? {},
    onClose: close,
    onDone: (message, ref) => {
      if (request.completesTaskId) completeTask(request.completesTaskId)
      if (request.handlesInsightId) markHandled(request.handlesInsightId)
      close()
      toast(message, { ref })
      if (storageStatus.failed) toast("Couldn't save to this browser. Changes last until refresh.", { tone: 'error' })
    },
  }

  switch (request.kind) {
    case 'task': return <TaskForm {...props} />
    case 'issue': return <IssueForm {...props} />
    case 'rfi': return <RFIForm {...props} />
    case 'material_request': return <MaterialRequestForm {...props} />
    case 'purchase_order': return <PurchaseOrderForm {...props} />
    case 'delivery': return <DeliveryForm {...props} />
    case 'assign_vendor': return <AssignVendorForm {...props} />
    case 'dpr': return <DPRForm {...props} />
    case 'progress': return <ProgressForm {...props} />
    case 'reassign_workers': return <ReassignWorkersForm {...props} />
  }
}
