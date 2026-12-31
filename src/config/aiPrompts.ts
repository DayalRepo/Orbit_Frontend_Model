import type { PersonaId } from '@/types'

/**
 * Pure prompt starter labels shown on Ask Orbit and Search Palette.
 * Zero mock answers or tenant-specific names — every answer is computed live by Cloudflare Workers + D1 + Gemini.
 */
export const AI_PROMPT_SUGGESTIONS: Record<PersonaId, string[]> = {
  executive: [
    'Which projects need my attention today?',
    'What is stopped across my active sites?',
    'Which approvals are waiting for me?',
    'Summarize open NCRs and delayed deliveries.',
  ],
  project_lead: [
    'Which projects need attention today?',
    'What is holding up work across projects?',
    'Which approvals and store indents are waiting?',
    'Show rework past the fix date.',
  ],
  project_manager: [
    'What is holding up villas right now?',
    "How is each engineer's week going?",
    'Which materials are short in the store?',
    'Show open NCRs and overdue rework.',
  ],
  site_engineer: [
    'How is my week plan going?',
    'Which faults or NCRs do I need to fix?',
    'Show my open warehouse requests.',
  ],
  stores: [
    'Show site material requests to issue first.',
    'Which materials are running low in stock?',
    'What extra materials are coming back from site?',
  ],
  qc: [
    'Show inspections waiting in my queue.',
    'Which units have rework past the fix date?',
    'Summarize open NCRs.',
  ],
  safety: [
    'Show open safety hazards across my sites.',
    'Which Permits-to-Work are active today?',
    'Summarize open safety NCRs.',
  ],
}
