import type { TeamMonView } from './team'

// Bilan montré après une capture : page du {#Dex} (espèce nouvelle), puis fiche du monstre.
export interface CaptureRecap {
  mon: TeamMonView
  newSpecies: boolean // jamais capturé avant, et {#Dex} déjà reçu
  toPc: boolean // équipe pleine : parti au PC
}
