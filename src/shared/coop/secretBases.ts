// Bases secrètes en coop (Émeraude) : chaque joueur envoie la sienne aux autres, qui peuvent y entrer par le même emplacement
// et voir ses décorations. Logique pure : message réseau vérifié, à qui est la base où l'on se trouve.
import type { DynamicWarp } from '../dynamicWarp'
import type { PlacedDeco, SecretBaseSave } from '../secretBase'
import { cleanOwner, type SbOwner } from '../secretBaseBattle'

export const MAX_BASE_DECO = 64

export interface SbNetMsg {
  type: 'sbase'
  base: SecretBaseSave | null // null = pas (ou plus) de base
  owner?: SbOwner // mon équipe, pour le combat dans ma base (absent : ancien message)
  reply?: boolean // réponds-moi avec la tienne
}

const int = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi

// Message reçu d'un autre joueur (non fiable) ; null si illisible.
export function cleanSbMsg(raw: unknown): SbNetMsg | null {
  if (!raw || typeof raw !== 'object' || (raw as { type?: unknown }).type !== 'sbase') return null
  const r = raw as { base?: unknown; owner?: unknown; reply?: unknown }
  const reply = r.reply === true ? { reply: true } : {}
  if (r.base === null) return { type: 'sbase', base: null, ...reply }
  const b = r.base as Partial<SecretBaseSave> | undefined
  if (!b || typeof b !== 'object') return null
  if (!int(b.id, 1, 239) || !int(b.group, 0, 255) || !int(b.index, 0, 255) || !int(b.x, 0, 1023) || !int(b.y, 0, 1023)) return null
  const deco: PlacedDeco[] = (Array.isArray(b.deco) ? (b.deco as unknown[]) : [])
    .slice(0, MAX_BASE_DECO)
    .flatMap((d) => {
      const p = d as Partial<PlacedDeco> | null
      return p && int(p.id, 1, 255) && int(p.x, 0, 63) && int(p.y, 0, 63) ? [{ id: p.id, x: p.x, y: p.y }] : []
    })
  const owner = cleanOwner(r.owner)
  return { type: 'sbase', base: { id: b.id, group: b.group, index: b.index, x: b.x, y: b.y, deco }, ...(owner ? { owner } : {}), ...reply }
}

export type FriendBases = Record<string, SecretBaseSave> // nom du joueur -> sa base

// Base d'un ami à cet emplacement de cette carte.
export function friendBaseAt(f: FriendBases, group: number, index: number, id: number): { name: string; base: SecretBaseSave } | null {
  const e = Object.entries(f).find(([, b]) => b.group === group && b.index === index && b.id === id)
  return e ? { name: e[0], base: e[1] } : null
}

// À qui est la base où je suis ? La sortie retenue en entrant (porte dynamique) est la case devant l'emplacement.
// '' = la mienne ; null = inconnue (l'ami n'est plus là).
export function baseOwner(dyn: DynamicWarp | null, mine: SecretBaseSave | null, f: FriendBases): string | null {
  if (!dyn) return mine ? '' : null
  const at = (b: SecretBaseSave): boolean => b.group === dyn.group && b.index === dyn.map && b.x === dyn.x && b.y + 1 === dyn.y
  if (mine && at(mine)) return ''
  return Object.entries(f).find(([, b]) => at(b))?.[0] ?? null
}
