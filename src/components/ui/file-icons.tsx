import type { ReactNode } from 'react'
import { ClipboardList, DraftingCompass, Files, Image, MessageCircleQuestionMark, PackageCheck, ReceiptIndianRupee, Signature, type LucideIcon } from 'lucide-react'
import type { DocumentCategory } from '@/types'

export const CATEGORY_GLYPH: Record<DocumentCategory, LucideIcon> = {
  Drawing: DraftingCompass,
  'Cost list': ReceiptIndianRupee,
  'Site report': ClipboardList,
  Order: PackageCheck,
  Contract: Signature,
  'Question attachment': MessageCircleQuestionMark,
  Photo: Image,
  Other: Files,
}

/** A two-tone folder. At larger sizes the folder's contents are pressed into its front. */
export function FolderIcon({ category, size = 20 }: { category?: DocumentCategory; size?: number }) {
  const Glyph = category && size >= 32 ? CATEGORY_GLYPH[category] : null
  return (
    <span className="relative inline-flex shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden>
        <path d="M4 12a4.5 4.5 0 0 1 4.5-4.5h10.3a4.5 4.5 0 0 1 3.1 1.3l2.9 2.7h14.7A4.5 4.5 0 0 1 44 16v21a4.5 4.5 0 0 1-4.5 4.5h-31A4.5 4.5 0 0 1 4 37V12z" fill="var(--color-folder-back)" />
        <path d="M4 20a4.5 4.5 0 0 1 4.5-4.5h31A4.5 4.5 0 0 1 44 20v17a4.5 4.5 0 0 1-4.5 4.5h-31A4.5 4.5 0 0 1 4 37V20z" fill="var(--color-folder-front)" />
      </svg>
      {Glyph && (
        <Glyph
          size={Math.round(size * 0.32)}
          strokeWidth={1.8}
          className="absolute left-1/2 top-[59%] -translate-x-1/2 -translate-y-1/2 text-folder-glyph"
        />
      )}
    </span>
  )
}

const line = (d: string, stroke: string, width = 1.6) => (
  <path d={d} fill="none" stroke={stroke} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
)

/** What is printed on each kind of sheet. The hue tells file kinds apart at a glance. */
const SHEET: Record<DocumentCategory, ReactNode> = {
  Drawing: (
    <>
      <rect x="14" y="18" width="21" height="22" rx="1.5" fill="var(--av-0-bg)" />
      {line('M17.5 21.5h14v15h-14zM17.5 29h7M24.5 21.5v4M24.5 32.5v4', 'var(--av-0-fg)', 1.4)}
    </>
  ),
  'Cost list': (
    <>
      <rect x="14" y="18" width="21" height="22" rx="1.5" fill="var(--av-1-bg)" />
      {line('M14 24h21M14 30h21M14 36h21M22 18v22', 'var(--av-1-fg)', 1.3)}
    </>
  ),
  'Site report': (
    <>
      {line('M15 20h19M15 25h12', 'var(--color-ink-3)')}
      <rect x="15" y="33" width="4.5" height="7" rx="1" fill="var(--av-2-fg)" />
      <rect x="22.2" y="30" width="4.5" height="10" rx="1" fill="var(--av-2-fg)" />
      <rect x="29.5" y="26" width="4.5" height="14" rx="1" fill="var(--av-2-fg)" />
    </>
  ),
  Order: (
    <>
      {line('M15 20h19M15 25h19M15 30h12', 'var(--color-ink-3)')}
      <rect x="23" y="34.5" width="11" height="5.5" rx="1.5" fill="var(--av-5-fg)" />
    </>
  ),
  Contract: (
    <>
      {line('M15 20h19M15 25h19M15 30h11', 'var(--color-ink-3)')}
      {line('M15 38c2.2-5.6 4.2-5.4 5-1.4.6 3 2.6 3 3.8.2 1-2.4 2.6-2.6 3.6-.8.8 1.4 3 1.6 6.6.6', 'var(--av-0-fg)')}
    </>
  ),
  'Question attachment': (
    <>
      <circle cx="24.5" cy="29" r="10" fill="var(--av-5-bg)" />
      {line('M21.3 26.4a3.3 3.3 0 1 1 5 2.9c-1.1.7-1.8 1.3-1.8 2.6', 'var(--av-5-fg)', 1.8)}
      <circle cx="24.5" cy="35.2" r="1.2" fill="var(--av-5-fg)" />
    </>
  ),
  Photo: (
    <>
      <rect x="14" y="18" width="21" height="22" rx="2" fill="var(--av-5-bg)" />
      <circle cx="20.5" cy="24.5" r="2.6" fill="var(--av-2-fg)" />
      <path d="M14 38l7.5-9 5 5.5 3-3 5.5 6.5v.5a1.5 1.5 0 0 1-1.5 1.5H15.5A1.5 1.5 0 0 1 14 38.5z" fill="var(--av-5-fg)" />
    </>
  ),
  Other: line('M15 20h19M15 25h19M15 30h19M15 35h11', 'var(--color-ink-3)'),
}

const isImageName = (name?: string) => !!name && /\.(jpe?g|png|webp|heic)$/i.test(name)

/** A sheet of paper with a folded corner. Files named as images draw as photos. */
export function FileIcon({ category, name, size = 20 }: { category: DocumentCategory; name?: string; size?: number }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden className="shrink-0">
      <path d="M13 3.5h16.5l10 10V41a3.5 3.5 0 0 1-3.5 3.5H13A3.5 3.5 0 0 1 9.5 41V7A3.5 3.5 0 0 1 13 3.5z" fill="var(--color-paper)" stroke="var(--color-paper-edge)" />
      <path d="M29.5 3.5V10a3.5 3.5 0 0 0 3.5 3.5h6.5z" fill="var(--color-paper-fold)" stroke="var(--color-paper-edge)" strokeLinejoin="round" />
      {SHEET[isImageName(name) ? 'Photo' : category]}
    </svg>
  )
}
