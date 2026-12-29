import { tr } from '@shared/lang/tr'
import type { SaveData } from '@shared/mon'
import { BRACELET_KEY } from '@shared/mega'
import { rulesOf } from './nuzlocke'

// Actions sur l'équipe (logique pure sur la sauvegarde) : échanger deux places, donner / reprendre un objet.
export interface ActResult {
  ok: boolean
  message: string
}

export function swapParty(save: SaveData, a: number, b: number): ActResult {
  const n = save.party.length
  if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0 || a >= n || b >= n || a === b) return { ok: false, message: tr('Impossible.', 'Not possible.') }
  ;[save.party[a], save.party[b]] = [save.party[b], save.party[a]]
  return { ok: true, message: tr('Places échangées.', 'Positions swapped.') }
}

// Donne l'objet du sac à l'équipier ; l'objet qu'il tenait retourne dans le sac.
export function giveHeldItem(save: SaveData, slot: number, key: string, label: string): ActResult {
  const mon = save.party[slot]
  if (mon?.egg !== undefined) return { ok: false, message: tr('Un OEUF ne peut pas tenir d\'objet.', 'An EGG can\'t hold an item.') }
  if (!mon || key === BRACELET_KEY || (save.items[key] ?? 0) < 1) return { ok: false, message: tr('Impossible.', 'Not possible.') }
  if (rulesOf(save).nz?.noHeldItems) return { ok: false, message: tr('Objets tenus interdits par le Nuzlocke.', 'Held items are banned by the Nuzlocke.') }
  const old = mon.heldItem
  save.items[key] -= 1
  if (save.items[key] <= 0) delete save.items[key]
  if (old) save.items[old] = (save.items[old] ?? 0) + 1
  mon.heldItem = key
  return { ok: true, message: tr(`${mon.nickname ?? mon.species} tient maintenant ${label}.`, `${mon.nickname ?? mon.species} is now holding ${label}.`) }
}

export function takeHeldItem(save: SaveData, slot: number): ActResult {
  const mon = save.party[slot]
  if (mon?.egg !== undefined) return { ok: false, message: tr('Un OEUF ne tient aucun objet.', 'An EGG isn\'t holding anything.') }
  if (!mon || !mon.heldItem) return { ok: false, message: tr('Il ne tient aucun objet.', 'It is not holding anything.') }
  save.items[mon.heldItem] = (save.items[mon.heldItem] ?? 0) + 1
  mon.heldItem = undefined
  return { ok: true, message: tr('Objet repris dans le sac.', 'Item returned to the Bag.') }
}

// Échange deux attaques d'un équipier (ordre affiché en combat) ; les PP et PP Plus suivent leur attaque.
export function swapMoves(save: SaveData, slot: number, a: number, b: number): ActResult {
  const mon = save.party[slot]
  const n = mon?.moves.length ?? 0
  if (!mon || mon.egg !== undefined || !Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0 || a >= n || b >= n || a === b) return { ok: false, message: tr('Impossible.', 'Not possible.') }
  for (const arr of [mon.moves, mon.pp, mon.ppUps]) {
    if (arr && arr.length > Math.max(a, b)) [arr[a], arr[b]] = [arr[b], arr[a]]
  }
  return { ok: true, message: tr('Attaques échangées.', 'Moves swapped.') }
}
