// Couleur du pseudo au-dessus des joueurs en coop : 8 couleurs fluo. Logique pure.
import { trObj } from '../trLazy'
export const NAME_COLORS: { name: string; hex: string }[] = [
  trObj({ hex: '#ff4fd8' }, { name: ['Rose', 'Pink'] }),
  trObj({ hex: '#39ff6a' }, { name: ['Vert', 'Green'] }),
  trObj({ hex: '#b26bff' }, { name: ['Violet', 'Purple'] }),
  trObj({ hex: '#3fa9ff' }, { name: ['Bleu', 'Blue'] }),
  trObj({ hex: '#f5ff3b' }, { name: ['Jaune', 'Yellow'] }),
  trObj({ hex: '#ff9a2e' }, { name: ['Orange', 'Orange'] }),
  trObj({ hex: '#2ef5ff' }, { name: ['Cyan', 'Cyan'] }),
  trObj({ hex: '#ff4545' }, { name: ['Rouge', 'Red'] })
]
export const NAME_COLOR_AUTO = -1 // pas de choix : couleur au hasard (stable pour un même joueur)

export function cleanNameColor(raw: unknown): number {
  return typeof raw === 'number' && Number.isInteger(raw) && raw >= 0 && raw < NAME_COLORS.length ? raw : NAME_COLOR_AUTO
}

function hash(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

// Couleurs des joueurs visibles : ceux qui ont choisi gardent leur couleur ; les autres prennent une couleur
// libre en partant d'un point tiré de leur nom. Au-delà de 8 joueurs, les couleurs reviennent en double.
export function assignNameColors(players: { id: string; pref: number }[]): Map<string, string> {
  const out = new Map<string, string>()
  const used = new Set<number>()
  for (const p of players) {
    const c = cleanNameColor(p.pref)
    if (c !== NAME_COLOR_AUTO) {
      out.set(p.id, NAME_COLORS[c].hex)
      used.add(c)
    }
  }
  const n = NAME_COLORS.length
  for (const p of [...players].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (out.has(p.id)) continue
    const start = hash(p.id) % n
    let c = start
    for (let i = 0; i < n; i++) {
      if (!used.has((start + i) % n)) {
        c = (start + i) % n
        break
      }
    }
    used.add(c)
    out.set(p.id, NAME_COLORS[c].hex)
  }
  return out
}
