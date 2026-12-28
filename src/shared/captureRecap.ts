import type { TeamMonView } from './team'

// Bilan montré après une capture : fiche du monstre.
export interface CaptureRecap {
  mon: TeamMonView
  toPc: boolean // équipe pleine : parti au PC
}
