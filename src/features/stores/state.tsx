import { GRNSheet, ImportSheet, IndentSheet, IssueSheet, MaterialRequestSheet, POSheet, ReturnMaterialSheet } from './sheets'
import { useStoresUI } from './ui'
import { TakeBackSheet, UseSheet } from './MaterialUse'

export { openMaterialRequest, openStoreForm } from './ui'

export function StoresOverlays() {
  const { form, close } = useStoresUI()
  if (!form) return null
  switch (form.kind) {
    case 'request': return <MaterialRequestSheet {...form} onClose={close} />
    case 'issue': return <IssueSheet requestId={form.requestId} onClose={close} />
    case 'indent': return <IndentSheet projectId={form.projectId} itemId={form.itemId} onClose={close} />
    case 'po': return <POSheet projectId={form.projectId} indentIds={form.indentIds} onClose={close} />
    case 'grn': return <GRNSheet poId={form.poId} onClose={close} />
    case 'import': return <ImportSheet projectId={form.projectId} onClose={close} />
    case 'use': return <UseSheet unitId={form.unitId} itemId={form.itemId} onClose={close} />
    case 'takeback': return <TakeBackSheet returnId={form.returnId} onClose={close} />
    case 'return': return <ReturnMaterialSheet {...form} onClose={close} />
  }
}
