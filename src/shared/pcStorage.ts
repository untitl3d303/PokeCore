import { tr } from './lang/tr'
import { compareMons, type PcSortKey, type SortInfo } from './pcSort'
import type { SaveData, StoredMon } from './mon'
import type { TeamMonView } from './team'
import { WALLPAPER_VAR } from './johtoPrimo'

// Stockage PC : 14 boîtes de 30 places, comme dans le jeu (Gen 3).
export const BOX_COUNT = 14
export const BOX_SIZE = 30
export const PARTY_MAX = 6

export type PcSlot = StoredMon | null

export interface PcData {
  boxes: PcSlot[][] // BOX_COUNT boîtes de BOX_SIZE places (null = vide)
  names: string[]
  current: number // boîte affichée / où se rangent les captures en premier
  wallpapers?: (number | null)[] // HeartGold : fond offert choisi pour chaque boîte
}

/** Fonds offerts par M. Primo déjà débloqués (un bit chacun dans la partie). */
export const unlockedWallpapers = (save: SaveData, count: number): number[] =>
  Array.from({ length: count }, (_, i) => i).filter((i) => (save.story.vars[WALLPAPER_VAR] ?? 0) & (1 << i))

export function emptyPc(): PcData {
  return {
    boxes: Array.from({ length: BOX_COUNT }, () => Array.from({ length: BOX_SIZE }, () => null)),
    names: Array.from({ length: BOX_COUNT }, (_, i) => `BOITE ${i + 1}`),
    current: 0
  }
}

// Remet en forme un PC lu dans une sauvegarde (tailles, noms) et y range l'ancienne liste plate `box`.
export function normalizePc(raw: Partial<PcData> | undefined, legacyBox: StoredMon[] = []): PcData {
  const pc = emptyPc()
  if (raw && Array.isArray(raw.boxes)) {
    for (let b = 0; b < BOX_COUNT; b++) {
      for (let s = 0; s < BOX_SIZE; s++) pc.boxes[b][s] = raw.boxes[b]?.[s] ?? null
      const name = raw.names?.[b]
      if (typeof name === 'string' && name) pc.names[b] = name
    }
    if (typeof raw.current === 'number' && raw.current >= 0 && raw.current < BOX_COUNT) pc.current = raw.current
  }
  if (raw && Array.isArray(raw.wallpapers)) pc.wallpapers = raw.wallpapers.slice(0, BOX_COUNT)
  for (const mon of legacyBox) addToPc(pc, mon)
  return pc
}

// Premier emplacement libre, en commençant par la boîte courante.
export function findFreeSlot(pc: PcData): { box: number; slot: number } | null {
  for (let i = 0; i < BOX_COUNT; i++) {
    const box = (pc.current + i) % BOX_COUNT
    const slot = pc.boxes[box].indexOf(null)
    if (slot >= 0) return { box, slot }
  }
  return null
}

export function addToPc(pc: PcData, mon: StoredMon): boolean {
  const free = findFreeSlot(pc)
  if (!free) return false
  pc.boxes[free.box][free.slot] = mon
  return true
}

export function pcCount(pc: PcData): number {
  return pc.boxes.reduce((n, box) => n + box.filter((m) => m !== null).length, 0)
}

type Result = { ok: true } | { ok: false; reason: string }
const fail = (reason: string): Result => ({ ok: false, reason })
const OK: Result = { ok: true }

function validSlot(box: number, slot: number): boolean {
  return Number.isInteger(box) && Number.isInteger(slot) && box >= 0 && box < BOX_COUNT && slot >= 0 && slot < BOX_SIZE
}

// Équipe -> PC. Si la place visée est occupée, le monstre du PC prend la place dans l'équipe (échange).
// Règle du jeu : on ne peut pas déposer le dernier monstre de l'équipe.
export function deposit(save: SaveData, partyIndex: number, box: number, slot?: number): Result {
  const mon = save.party[partyIndex]
  if (!mon) return fail(tr("Ce {#Mon} n'existe pas.", "That {#Mon} doesn't exist."))
  if (!Number.isInteger(box) || box < 0 || box >= BOX_COUNT) return fail(tr('Boîte inconnue.', 'Unknown Box.'))
  const target = slot ?? save.pc.boxes[box].indexOf(null)
  if (!validSlot(box, target)) return fail(tr('Cette boîte est pleine.', 'This Box is full.'))
  const other = save.pc.boxes[box][target]
  if (other?.dead) return fail(tr('Ce {#Mon} est mort : il reste au cimetière du PC.', 'This {#Mon} is dead: it stays in the PC graveyard.'))
  if (other) {
    save.party[partyIndex] = other
  } else {
    if (save.party.length <= 1) return fail(tr('Tu ne peux pas déposer ton dernier {#Mon}.', "You can't deposit your last {#Mon}."))
    save.party.splice(partyIndex, 1)
  }
  save.pc.boxes[box][target] = mon
  return OK
}

// PC -> équipe (il faut de la place, 6 au maximum).
export function withdraw(save: SaveData, box: number, slot: number): Result {
  if (!validSlot(box, slot)) return fail(tr('Emplacement inconnu.', 'Unknown slot.'))
  const mon = save.pc.boxes[box][slot]
  if (!mon) return fail(tr('Cet emplacement est vide.', 'This slot is empty.'))
  if (mon.dead) return fail(tr('Ce {#Mon} est mort : il reste au cimetière du PC.', 'This {#Mon} is dead: it stays in the PC graveyard.'))
  if (save.party.length >= PARTY_MAX) return fail(tr('Ton équipe est pleine.', 'Your party is full.'))
  save.party.push(mon)
  save.pc.boxes[box][slot] = null
  return OK
}

// Déplace un monstre du PC vers une autre place (échange si elle est occupée).
export function moveInPc(pc: PcData, from: { box: number; slot: number }, to: { box: number; slot: number }): Result {
  if (!validSlot(from.box, from.slot) || !validSlot(to.box, to.slot)) return fail(tr('Emplacement inconnu.', 'Unknown slot.'))
  const mon = pc.boxes[from.box][from.slot]
  if (!mon) return fail(tr('Cet emplacement est vide.', 'This slot is empty.'))
  pc.boxes[from.box][from.slot] = pc.boxes[to.box][to.slot]
  pc.boxes[to.box][to.slot] = mon
  return OK
}

// Relâche un monstre du PC (définitif).
export function releaseFromPc(pc: PcData, box: number, slot: number): Result {
  if (!validSlot(box, slot)) return fail(tr('Emplacement inconnu.', 'Unknown slot.'))
  if (!pc.boxes[box][slot]) return fail(tr('Cet emplacement est vide.', 'This slot is empty.'))
  pc.boxes[box][slot] = null
  return OK
}

// Seconde chance (Nuzlocke) : un monstre mort du PC revient à la vie (PV remis par le processus principal).
export function reviveInPc(save: SaveData, box: number, slot: number): Result {
  if (!validSlot(box, slot)) return fail(tr('Emplacement inconnu.', 'Unknown slot.'))
  const mon = save.pc.boxes[box][slot]
  if (!mon?.dead) return fail(tr("Ce {#Mon} n'est pas mort.", "This {#Mon} isn't dead."))
  if (!save.nuzlocke || save.nuzlocke.revivesLeft <= 0) return fail(tr('Plus aucune seconde chance.', 'No second chances left.'))
  save.nuzlocke.revivesLeft -= 1
  delete mon.dead
  mon.currentHp = 1
  return OK
}

// Range les monstres des boîtes données (dans l'ordre voulu), sans trou.
export function sortPc(pc: PcData, boxes: number[], key: PcSortKey, info: (mon: StoredMon) => SortInfo): Result {
  if (boxes.some((b) => !Number.isInteger(b) || b < 0 || b >= BOX_COUNT)) return fail(tr('Boîte inconnue.', 'Unknown Box.'))
  const compare = compareMons(key)
  const mons = boxes
    .flatMap((b) => pc.boxes[b])
    .filter((m): m is StoredMon => m !== null)
    .map((mon) => ({ mon, i: info(mon) }))
    .sort((a, b) => compare(a.i, b.i))
  let next = 0
  for (const b of boxes) {
    for (let s = 0; s < BOX_SIZE; s++) pc.boxes[b][s] = mons[next++]?.mon ?? null
  }
  return OK
}

export function renameBox(pc: PcData, box: number, name: string): Result {
  if (!Number.isInteger(box) || box < 0 || box >= BOX_COUNT) return fail(tr('Boîte inconnue.', 'Unknown Box.'))
  const clean = name.trim().slice(0, 8)
  if (!clean) return fail(tr('Le nom est vide.', 'The name is empty.'))
  pc.names[box] = clean
  return OK
}

export type PcAction =
  | { type: 'deposit'; partyIndex: number; box: number; slot?: number }
  | { type: 'withdraw'; box: number; slot: number }
  | { type: 'move'; from: { box: number; slot: number }; to: { box: number; slot: number } }
  | { type: 'release'; box: number; slot: number }
  | { type: 'rename'; box: number; name: string }
  | { type: 'show'; box: number }
  | { type: 'wallpaper'; box: number; id: number | null }
  | { type: 'revive'; box: number; slot: number }
  | { type: 'sort'; key: PcSortKey; box: number; all?: boolean }

export function applyPcAction(save: SaveData, action: PcAction, info?: (mon: StoredMon) => SortInfo): Result {
  switch (action.type) {
    case 'deposit':
      return deposit(save, action.partyIndex, action.box, action.slot)
    case 'withdraw':
      return withdraw(save, action.box, action.slot)
    case 'move':
      return moveInPc(save.pc, action.from, action.to)
    case 'release':
      return releaseFromPc(save.pc, action.box, action.slot)
    case 'rename':
      return renameBox(save.pc, action.box, action.name)
    case 'revive':
      return reviveInPc(save, action.box, action.slot)
    case 'sort': {
      if (!info) return fail(tr('Tri impossible.', 'Cannot sort.'))
      const boxes = action.all ? save.pc.boxes.map((_, i) => i) : [action.box]
      return sortPc(save.pc, boxes, action.key, info)
    }
    case 'show':
      if (!Number.isInteger(action.box) || action.box < 0 || action.box >= BOX_COUNT) return fail(tr('Boîte inconnue.', 'Unknown Box.'))
      save.pc.current = action.box
      return OK
    case 'wallpaper': {
      const { box, id } = action
      if (!Number.isInteger(box) || box < 0 || box >= BOX_COUNT) return fail(tr('Boîte inconnue.', 'Unknown Box.'))
      if (id !== null && !unlockedWallpapers(save, 8).includes(id)) return fail(tr('Fond pas encore débloqué.', 'Wallpaper not unlocked yet.'))
      const list = Array.from({ length: BOX_COUNT }, (_, i) => save.pc.wallpapers?.[i] ?? null)
      list[box] = id
      save.pc.wallpapers = list
      return OK
    }
  }
}

// Ce que voit l'écran du PC (noms déjà traduits côté principal).
export interface PcMonView {
  uid: string
  name: string
  level: number
  shiny: boolean
  dex: number
  form?: number // Zarbi : lettre
  egg?: boolean // oeuf : image d'oeuf, nom caché
  hp: number
  status?: string
  dead?: boolean // mort (cimetière du Nuzlocke / Mode K.O.)
  detail?: TeamMonView // fiche complète (équipe et boîte affichée seulement)
}

export interface PcView {
  party: PcMonView[]
  boxes: (PcMonView | null)[][]
  names: string[]
  current: number
  revivesLeft?: number // secondes chances restantes (Nuzlocke)
  message?: string
  walls?: { list: { id: number; url: string }[]; current: number | null } // HeartGold : fonds offerts débloqués
}
