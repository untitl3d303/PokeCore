// Parc de l'Amitié : ce que l'écran de choix demande et reçoit (fenêtre <-> moteur).
export type SinnohParkAsk = { op: 'list' } | { op: 'deposit'; from: string; uids: string[] } | { op: 'return'; uid: string }

export interface SinnohParkMon { uid: string; label: string; why?: string }
export interface SinnohParkView {
  waiting: (SinnohParkMon & { home: boolean })[] // home : sa partie d'origine existe encore
  sources: { id: string; label: string; why?: string; mons: SinnohParkMon[] }[]
  free: number // places restantes au parc
  error?: string
}
