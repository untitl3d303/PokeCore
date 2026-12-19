// Records de vitesse du mixeur à baies (Émeraude) : le meilleur nombre de tours par minute pour 2, 3 et 4 joueurs.
// Un record est gardé en centièmes (12345 = 123,45), comme dans la partie du jeu ; ici le mixeur se joue seul contre des adversaires menés par l'ordinateur.
import { tr } from './lang/tr'

export const RECORD_KINDS = 3 // 2, 3 et 4 joueurs

// Case du record selon le nombre de joueurs (le joueur + ses adversaires), ou -1 hors de 2 à 4
export const recordSlot = (players: number): number => (players >= 2 && players <= 4 ? players - 2 : -1)

// Garde le meilleur : renvoie la nouvelle liste si un record est battu, sinon null
export function improveRecords(old: readonly number[] | undefined, players: number, rpm: number): number[] | null {
  const k = recordSlot(players)
  const cur = Array.from({ length: RECORD_KINDS }, (_, i) => old?.[i] ?? 0)
  if (k < 0 || !(rpm > cur[k])) return null
  cur[k] = Math.trunc(rpm)
  return cur
}

const fmt = (v: number): string => `${Math.trunc(v / 100)}.${String(v % 100).padStart(2, '0')} RPM`

export function recordsText(records: readonly number[]): string {
  const rows = [2, 3, 4].map((n, i) => `${n} ${tr('joueurs', 'players')} : ${fmt(records[i] ?? 0)}`)
  return `${tr('Records de vitesse maximale du mixeur !', 'Berry blender maximum speed records!')}\n${rows.join('\n')}`
}
