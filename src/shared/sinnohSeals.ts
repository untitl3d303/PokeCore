// Sceaux des Balls (Platine et HeartGold) : ce que la partie garde et les règles de la Boîte à Sceaux. Code pur.
import type { Img } from './dsImg'

export const SEAL_MAX = 99 // par sorte, sceaux posés compris
export const CAPSULES = 12
export const CAPSULE_SEALS = 8
export const SEAL_COUNT = 80 // numéros 1 à 80 (rang dans la banque des noms de la ROM)
export const SEAL_RADIUS = 56 // un sceau reste dans ce rayon autour du centre de la capsule

/** Sceau posé : `x`, `y` en points de la console autour du centre de la capsule (y vers le bas). */
export interface PlacedSeal {
  seal: number
  x: number
  y: number
}

/** Champ facultatif `seals` de la partie. */
export interface SealSave {
  owned: Record<number, number> // sceaux libres (ceux des capsules n'y sont pas)
  capsules: PlacedSeal[][] // 12 capsules, 8 sceaux au plus
  worn: Record<string, number> // uid d'une créature de l'équipe -> rang de sa capsule (0 à 11)
}

export const emptySeals = (): SealSave => ({ owned: {}, capsules: Array.from({ length: CAPSULES }, () => []), worn: {} })

/** Sceaux de la partie (copie complète ; une vieille partie n'en a pas). */
export function sealsOf(save: { seals?: SealSave }): SealSave {
  const s = structuredClone(save.seals ?? emptySeals())
  while (s.capsules.length < CAPSULES) s.capsules.push([])
  return s
}

export const placedCount = (s: SealSave, seal: number): number => s.capsules.reduce((n, c) => n + c.filter((p) => p.seal === seal).length, 0)
export const sealTotal = (s: SealSave, seal: number): number => (s.owned[seal] ?? 0) + placedCount(s, seal)
export const uniqueSeals = (s: SealSave): number => Array.from({ length: SEAL_COUNT }, (_, i) => i + 1).filter((n) => sealTotal(s, n) > 0).length

/** Donne (qty > 0) ou reprend (qty < 0, sceaux libres seulement). Faux et rien de changé si impossible. */
export function giveSeal(s: SealSave, seal: number, qty: number): boolean {
  if (seal < 1 || seal > SEAL_COUNT) return false
  const free = s.owned[seal] ?? 0
  if (qty < 0 ? free + qty < 0 : sealTotal(s, seal) + qty > SEAL_MAX) return false
  s.owned[seal] = free + qty
  return true
}

/** Ramène un point dans le disque de la capsule. */
export function inCapsule(x: number, y: number): { x: number; y: number } {
  const d = Math.hypot(x, y)
  const k = d > SEAL_RADIUS ? SEAL_RADIUS / d : 1
  return { x: Math.round(x * k), y: Math.round(y * k) }
}

/** Pose un sceau libre sur une capsule. */
export function placeSeal(s: SealSave, capsule: number, seal: number, x: number, y: number): boolean {
  const c = s.capsules[capsule]
  if (!c || c.length >= CAPSULE_SEALS || !(s.owned[seal] > 0)) return false
  s.owned[seal]--
  c.push({ seal, ...inCapsule(x, y) })
  return true
}

/** Retire le sceau de rang `at` : il retourne dans la boîte. Une capsule vidée n'est plus portée. */
export function removeSeal(s: SealSave, capsule: number, at: number): PlacedSeal | null {
  const [p] = s.capsules[capsule]?.splice(at, 1) ?? []
  if (!p) return null
  s.owned[p.seal] = (s.owned[p.seal] ?? 0) + 1
  if (!s.capsules[capsule].length) detach(s, capsule)
  return p
}

export const wearer = (s: SealSave, capsule: number): string | null => Object.keys(s.worn).find((uid) => s.worn[uid] === capsule) ?? null

export function detach(s: SealSave, capsule: number): void {
  const uid = wearer(s, capsule)
  if (uid) delete s.worn[uid]
}

/** Une capsule n'a qu'un porteur, une créature qu'une capsule. */
export function attach(s: SealSave, capsule: number, uid: string): void {
  detach(s, capsule)
  s.worn[uid] = capsule
}

/** Comme le jeu : la créature qui quitte l'équipe (PC, échange, relâcher, pension) perd sa capsule. */
export function pruneSeals(save: { seals?: SealSave; party: { uid: string }[]; johtoBug?: { run?: { held?: { uid: string }[] } | null } }): void {
  if (!save.seals) return
  const here = new Set([...save.party, ...(save.johtoBug?.run?.held ?? [])].map((m) => m.uid))
  for (const uid of Object.keys(save.seals.worn)) if (!here.has(uid)) delete save.seals.worn[uid]
}

/** Pour l'effet en combat : les sceaux de la capsule portée ([] = aucun). */
export function wornSeals(save: { seals?: SealSave }, uid: string): PlacedSeal[] {
  const at = save.seals?.worn[uid]
  return at === undefined ? [] : save.seals?.capsules[at] ?? []
}

// ---------------------------------------------------------------- fenêtres (éditeur au PC, étal)

export interface SealArt {
  edit: string // fond de pose : huit cases, grande capsule, deux boutons
  plain: string // fond des listes
  capsule: string // petite capsule
  seals: string[] // 81 images 24x24, la 0 vide
  names: string[]
  texts: { choose: string; put: string; full: string } // « choisissez une capsule », achat rangé, boîte pleine
}

export interface SealMon { uid: string; name: string; icon: string }

export type SealAsk =
  | { kind: 'edit' }
  | { kind: 'save'; seals: SealSave }
  | { kind: 'stall'; day: number }
  | { kind: 'buy'; day: number; seal: number; qty: number }
  | { kind: 'effect'; seals: PlacedSeal[] } // particules d'une capsule (combat, bouton « essayer »)

export interface SealEdit { art: SealArt; seals: SealSave; team: SealMon[] }
export interface SealStall { art: SealArt; items: { seal: number; price: number; have: number }[]; money: number }
export type SealBought = { ok: true; money: number; have: number } | { ok: false; why: 'money' | 'full' }
export type SealAnswer<A extends SealAsk> = A extends { kind: 'edit' } ? SealEdit : A extends { kind: 'stall' } ? SealStall : A extends { kind: 'buy' } ? SealBought : A extends { kind: 'effect' } ? import('./sinnohSealPuffs').SealPuff[] : boolean
