import { useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'
import type { RecordKind, RecordRef } from '@/types'

export function parseRecordParam(value: string | null): RecordRef | null {
  if (!value) return null
  const [kind, id] = value.split(':')
  return kind && id ? { kind: kind as RecordKind, id } : null
}

/** The record drawer is driven by the URL, so any record can be opened from anywhere */
export function useRecord() {
  const [params, setParams] = useSearchParams()
  const current = parseRecordParam(params.get('record'))

  const open = useCallback(
    (ref: RecordRef) => {
      setParams((p) => {
        const next = new URLSearchParams(p)
        next.set('record', `${ref.kind}:${ref.id}`)
        return next
      })
    },
    [setParams],
  )

  const close = useCallback(() => {
    setParams((p) => {
      const next = new URLSearchParams(p)
      next.delete('record')
      return next
    })
  }, [setParams])

  return { current, open, close }
}
