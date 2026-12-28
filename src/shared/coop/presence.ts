// Présence des joueurs en jeu : qui est où. Logique pure (le réseau et l'horloge sont fournis par l'appelant).
import type { PlayerPos } from './proximity'
import { cleanPacked } from '../skin/skins'
import { cleanNameColor } from './nameColor'
import { cleanForm } from '../unown'

export const LOCAL_PLAYER = 'local' // identifiant du joueur de cet ordinateur dans la liste de positions
export const PRESENCE_TIMEOUT_MS = 8000

export type Dir = 'up' | 'down' | 'left' | 'right'

// Ce qui circule sur le réseau : jamais de ROM ni de sauvegarde, seulement ça.
export interface PlayerState {
  group: number
  map: number
  x: number
  y: number
  dir: Dir
  badges: number // nombre de badges (plafond de niveau d'équipe)
  surf?: boolean // sur l'eau (SURF) : l'ami est dessiné avec la planche de Surf
  dive?: boolean // sous l'eau (PLONGEE) : planche du plongeur de la ROM
  bike?: boolean // à vélo : planche vélo de la ROM
  run?: boolean // dernier pas en courant (Chaussures de course) : allure et images de course
  look?: number[] // skin du jeu en cours (5 entiers, voir skin/skins.ts)
  nameColor?: number // couleur choisie pour le pseudo (0-7), absente = au hasard
  spectator?: boolean // run finie (Mode K.O.) : spectateur invisible, ne compte plus pour le PvP ni les bonus
  base?: string // Émeraude : dans la base secrète de ce joueur (deux bases de même forme = la même carte)
  girl?: boolean // héroïne (vrai) ou héros (faux) : montrée si l'ami n'a pas de skin
  pet?: number // espèce du monstre qui le suit sur la carte (absente = rangé)
  petForm?: number // sa forme (lettre de Zarbi)
  petFemale?: boolean // facultatifs (absents d'un ami en ancienne version) : dessin femelle, chromatique
  petShiny?: boolean
}

export interface Seen {
  state: PlayerState
  at: number // horloge locale de la dernière réception
}
export type PresenceTable = Record<string, Seen>

const DIRS = new Set(['up', 'down', 'left', 'right'])

// Vérifie un état reçu du réseau (non fiable) ; null si invalide.
export function cleanState(raw: unknown): PlayerState | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const int = (v: unknown, lo: number, hi: number): number | null =>
    typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi ? v : null
  const group = int(r.group, 0, 255)
  const map = int(r.map, 0, 255)
  const x = int(r.x, 0, 4096)
  const y = int(r.y, 0, 4096)
  const badges = int(r.badges, 0, 16)
  if (group === null || map === null || x === null || y === null || badges === null) return null
  if (typeof r.dir !== 'string' || !DIRS.has(r.dir)) return null
  const out: PlayerState = { group, map, x, y, dir: r.dir as Dir, badges }
  if (r.surf === true) out.surf = true
  if (r.spectator === true) out.spectator = true
  if (r.bike === true) out.bike = true
  if (r.dive === true) out.dive = true
  if (r.run === true) out.run = true
  if (typeof r.girl === 'boolean') out.girl = r.girl
  const look = cleanPacked(r.look)
  if (look) out.look = look
  const nc = cleanNameColor(r.nameColor)
  if (nc >= 0) out.nameColor = nc
  if (typeof r.base === 'string' && /^[\w-]{1,32}$/.test(r.base)) out.base = r.base
  const pet = int(r.pet, 1, 999)
  if (pet !== null) out.pet = pet
  const petForm = cleanForm(r.petForm)
  if (pet !== null && petForm) out.petForm = petForm
  if (pet !== null && r.petFemale === true) out.petFemale = true
  if (pet !== null && r.petShiny === true) out.petShiny = true
  return out
}

export function applyState(t: PresenceTable, from: string, state: PlayerState, now: number): PresenceTable {
  return { ...t, [from]: { state, at: now } }
}

export function removePlayer(t: PresenceTable, name: string): PresenceTable {
  if (!(name in t)) return t
  const { [name]: _gone, ...rest } = t
  return rest
}

// Retire ceux qu'on n'a pas entendus depuis trop longtemps (coupure sans fermeture propre).
export function prune(t: PresenceTable, now: number, timeout = PRESENCE_TIMEOUT_MS): PresenceTable {
  const out: PresenceTable = {}
  for (const [k, v] of Object.entries(t)) if (now - v.at <= timeout) out[k] = v
  return out
}

// Liste pour le calcul des bonus de proximité (moi = LOCAL_PLAYER).
export function toPlayerPos(t: PresenceTable, me: PlayerState | null): PlayerPos[] {
  const list: PlayerPos[] = Object.entries(t).filter(([, v]) => !v.state.spectator).map(([id, v]) => ({ id, group: v.state.group, map: v.state.map }))
  if (me) list.push({ id: LOCAL_PLAYER, group: me.group, map: me.map })
  return list
}

export function friendBadgeCounts(t: PresenceTable): number[] {
  return Object.values(t).filter((v) => !v.state.spectator).map((v) => v.state.badges) // un spectateur (partie perdue) ne bloque personne
}

// Les amis présents sur une carte donnée (pour les fantômes).
export function onMap(t: PresenceTable, group: number, map: number): [string, PlayerState][] {
  return Object.entries(t)
    .filter(([, v]) => !v.state.spectator && v.state.group === group && v.state.map === map)
    .map(([k, v]) => [k, v.state])
}

// Origine d'une carte voisine (reliée par un bord) dans le repère de la carte actuelle.
export interface NbOrigin { group: number; index: number; ox: number; oy: number }

// Les amis de cette carte ET des cartes voisines visibles, ramenés dans le repère de la carte actuelle :
// un ami sur la Route 1 se voit depuis Bourg Palette, et franchir le bord n'est qu'un pas (pas de saut).
export function onMapAround(t: PresenceTable, group: number, map: number, nbs: NbOrigin[]): [string, PlayerState][] {
  const out = onMap(t, group, map)
  for (const [k, v] of Object.entries(t)) {
    if (v.state.spectator) continue // spectateur : invisible
    const nb = nbs.find((n) => n.group === v.state.group && n.index === v.state.map)
    if (nb) out.push([k, { ...v.state, group, map, x: v.state.x + nb.ox, y: v.state.y + nb.oy }])
  }
  return out
}
