// Sinnoh, côté partie : créatures errantes (libérées, déplacées, rencontrées, gardées d'une fois à l'autre) et cadeaux
// d'après la Ligue pour les légendaires d'évènement.
import { Dex } from '@pkmn/dex'
import type { SaveData, StoredMon } from '@shared/mon'
import { itemFromDs } from '@shared/sinnohItems'
import { sinnohZone } from '@shared/sinnoh'
import { emptyRoam, findRoamTables, roamEnter, roamFar, SINNOH_ROAMERS, type RoamTables } from '@shared/sinnohRoam'
import { ROAMER_API } from '@shared/postLeague'
import { platinumRom } from './sinnohData'
import { readZoneHeaders } from './nds/gen4/gen4Maps'
import { isHgss } from './nds/hgss/hgssRom'
import type { NdsRom } from './nds/ndsRom'
import { itemKey } from './storyOps'
import { loadSave, writeSave } from './saveStore'
import { isJohto } from './sinnohPlay'
import { johtoRoamFree } from './johtoRoam'
import { letterOf, UNOWN_NUM } from '@shared/unown'

const memo = new WeakMap<NdsRom, RoamTables | null>()

export function roamTables(rom: NdsRom): RoamTables | null {
  let t = memo.get(rom)
  if (t === undefined) {
    const h = rom.read(0x20, 0x10)
    t = isHgss(rom) ? null : findRoamTables(rom.read(h.readUInt32LE(0), h.readUInt32LE(12)), readZoneHeaders(rom).length)
    memo.set(rom, t)
  }
  return t
}

const tables = async (): Promise<RoamTables | null> => {
  const rom = await platinumRom()
  return rom ? roamTables(rom) : null
}

let announced = -1 // numéro de la créature tirée par la dernière rencontre

/** Demandes du déplacement et de la rencontre (mêmes numéros que Kanto et Hoenn). */
export async function sinnohRoamSpecial(id: number, group: number, index: number): Promise<{ result: number; str?: Record<number, string> }> {
  const t = await tables()
  const save = await loadSave()
  const r = save.sinnohRoam
  if (id === ROAMER_API.encounter) announced = -1
  if (!t) return { result: 0 }
  if (id === ROAMER_API.move) {
    const roam = (save.sinnohRoam ??= emptyRoam())
    roamEnter(t, roam, sinnohZone(group, index & 0xff))
    await writeSave(save)
    return { result: 0 }
  }
  if (!r) return { result: 0 }
  if (id === ROAMER_API.encounter) {
    const zone = sinnohZone(group, index)
    const slot = Object.keys(r.mons).map(Number).find((s) => t.zones[r.mons[s].at] === zone)
    if (slot === undefined || Math.random() < 0.5) return { result: 0 }
    const [species, level] = SINNOH_ROAMERS[slot]
    const lead = save.party.find((p) => p.currentHp > 0 && p.egg === undefined)
    if (!lead || ((save.repelSteps ?? 0) > 0 && lead.level > level)) return { result: 0 } // le Repousse la tient à distance
    announced = slot
    return { result: species, str: { 0: String(level) } }
  }
  if (id === ROAMER_API.result) {
    // v8004 = issue : 1 K.O., 7 capture ; sinon elle repart ailleurs
    const m = r.mons[announced]
    if (!m) return { result: 0 }
    if (group === 1 || group === 7) delete r.mons[announced]
    else m.at = roamFar(t, m.at, r.prev)
    announced = -1
    await writeSave(save)
  }
  return { result: 0 }
}

/** Créature du combat qui commence : toujours la même d'une rencontre à l'autre ; null = combat ordinaire. */
export function takeSinnohRoamer(save: SaveData, species: number, built: StoredMon): StoredMon | null {
  const m = save.sinnohRoam?.mons[announced]
  if (!m || SINNOH_ROAMERS[announced][0] !== species) return null
  m.mon ??= { ...built }
  return { ...m.mon }
}

/** PV et statut laissés à la fin du combat. */
export function keepSinnohRoamer(save: SaveData, state: { hp: number; status?: string }): boolean {
  const mon = save.sinnohRoam?.mons[announced]?.mon
  if (!mon) return false
  mon.currentHp = state.hp
  mon.status = state.status
  return true
}

// Objets d'évènement (numéros DS) : lettre du Prof., carte de membre, flûte, clé secrète
export const SINNOH_EVENT_ITEMS = [452, 454, 455, 467]

// Formes de la créature électrique : suffixe et attaque propre
const FORMS = ['', 'heat', 'wash', 'frost', 'fan', 'mow']
const FORM_MOVES = ['thundershock', 'overheat', 'hydropump', 'blizzard', 'airslash', 'leafstorm']
const formOf = (mon: StoredMon): number => {
  const s = Dex.species.get(mon.species)
  return s.num === 479 ? Math.max(0, FORMS.indexOf(s.id.slice(5))) : 0
}

/** Forme demandée par un script pour une case de l'équipe ; Zarbi : sa lettre. */
export function scriptForm(mon: StoredMon | undefined): number {
  if (!mon) return 0
  return Dex.species.get(mon.species).num === UNOWN_NUM ? letterOf(mon) : formOf(mon)
}

export async function sinnohLegendService(op: string, a: number[], save: SaveData): Promise<number | undefined> {
  switch (op) {
    case 'sinnohroamfree': {
      if (isJohto()) return johtoRoamFree(save, a[0])
      const t = await tables()
      if (!t || !SINNOH_ROAMERS[a[0]]) return 0
      const roam = (save.sinnohRoam ??= emptyRoam())
      roam.mons[a[0]] = { at: roamFar(t, -1, roam.here) }
      await writeSave(save)
      return 1
    }
    case 'sinnohgifts': { // une seule fois ; rend le nombre d'objets donnés
      if (save.sinnohEventGifts || isJohto()) return 0
      save.sinnohEventGifts = true
      for (const ds of SINNOH_EVENT_ITEMS) {
        const k = itemKey(itemFromDs(ds))
        save.items[k] = Math.max(1, save.items[k] ?? 0)
      }
      await writeSave(save)
      return SINNOH_EVENT_ITEMS.length
    }
    case 'sinnohmarkseen': {
      if (a[0] > 0 && !save.dex.seen.includes(a[0])) {
        save.dex.seen.push(a[0])
        await writeSave(save)
      }
      return 0
    }
    case 'sinnohcount': return save.party.filter((p) => p.egg === undefined && Dex.species.get(p.species).num === a[0]).length
    case 'sinnohfind': { // case de l'équipe, 255 = absente
      const i = save.party.findIndex((p) => p.egg === undefined && Dex.species.get(p.species).num === a[0])
      return i < 0 ? 255 : i
    }
    case 'sinnohhasseen': return save.dex.seen.includes(a[0]) ? 1 : 0
    case 'sinnohholds': {
      const want = itemKey(itemFromDs(a[0]))
      return save.party.some((p) => p.egg === undefined && p.heldItem === want) ? 1 : 0
    }
    case 'sinnohformcount': // nombre << 8 | case de la première
    case 'sinnohformsowned': {
      const all = save.party.map((p, i) => [p.egg === undefined ? formOf(p) : 0, i])
      const changed = all.filter(([f]) => f > 0)
      if (op === 'sinnohformsowned') return changed.reduce((bits, [f]) => bits | (1 << f), 0)
      return (changed.length << 8) | (changed[0]?.[1] ?? 255)
    }
    case 'sinnohform': return scriptForm(save.party[a[0]])
    case 'sinnohgiratina': { // toute l'équipe : 1 forme Originelle, 0 d'après l'objet tenu
      for (const mon of save.party) {
        if (mon.egg !== undefined || Dex.species.get(mon.species).num !== 487) continue
        const origin = !!a[0] || mon.heldItem === itemKey(itemFromDs(112)) // 112 : Orbe Platiné
        mon.species = origin ? 'Giratina-Origin' : 'Giratina'
        mon.ability = origin ? 'Levitate' : 'Pressure'
      }
      await writeSave(save)
      return 0
    }
    case 'sinnohsetform': { // case, attaque remplacée, forme
      const mon = save.party[a[0]]
      if (!mon || Dex.species.get(mon.species).num !== 479 || !(a[2] >= 0 && a[2] < FORMS.length)) return 0
      const old = FORM_MOVES[formOf(mon)]
      mon.species = a[2] ? `Rotom-${FORMS[a[2]][0].toUpperCase()}${FORMS[a[2]].slice(1)}` : 'Rotom'
      const move = FORM_MOVES[a[2]]
      let at = old === FORM_MOVES[0] ? -1 : mon.moves.indexOf(old)
      if (at < 0) at = mon.moves.length < 4 ? mon.moves.length : a[1]
      if (!mon.moves.includes(move)) {
        mon.moves[at] = move
        if (mon.pp) mon.pp[at] = Dex.moves.get(move).pp
      }
      await writeSave(save)
      return 1
    }
  }
  return undefined
}
