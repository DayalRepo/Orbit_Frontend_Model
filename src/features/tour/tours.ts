import type { PersonaId } from '@/types'
import { engineerTour } from './roles/engineer'
import { executiveTour } from './roles/executive'
import { managerTour } from './roles/manager'
import { qcTour } from './roles/qc'
import { storesTour } from './roles/stores'
import type { Tour } from './types'

/** Every role's walkthrough, written for the work that role does */
export const TOURS: Partial<Record<PersonaId, Tour>> = {
  site_engineer: engineerTour,
  qc: qcTour,
  stores: storesTour,
  project_manager: managerTour,
  executive: executiveTour,
}
