import { tr } from '@shared/lang/tr'

// Statuts et couleur de la barre de PV, communs aux cadres modernes (HUD et Z-A).
export const STATUS: Record<string, { label: string; color: string }> = {
  psn: { label: 'PSN', color: '#a040a0' },
  tox: { label: 'PSN', color: '#7a2a7a' },
  par: { label: 'PAR', color: '#d8a010' },
  slp: { get label() { return tr('SOM', 'SLP') }, color: '#707880' },
  frz: { get label() { return tr('GEL', 'FRZ') }, color: '#48a8d8' },
  brn: { get label() { return tr('BRU', 'BRN') }, color: '#e06020' }
}

export function hpColor(ratio: number): string {
  return ratio > 0.5 ? '#2fcf5a' : ratio > 0.2 ? '#e8b820' : '#e03a2a'
}
