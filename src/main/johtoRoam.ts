// HeartGold, côté partie : créatures errantes (libérées par les scènes, déplacées, rencontrées, gardées).
import { emptyJohtoRoam, findJohtoRoamTables, JOHTO_ROAM_VAR, JOHTO_ROAMERS, johtoRoamEnter, johtoRoamFar, type JohtoRoam, type JohtoRoamTables } from '@shared/johtoRoam'
import type { SaveData, StoredMon } from '@shared/mon'
import { ROAMER_API } from '@shared/postLeague'
import { sinnohZone } from '@shared/sinnoh'
import { sinnohFlag } from '@shared/sinnohFlags'
import { JOHTO_ROAMER } from '@shared/sinnohRun/johtoPeople'
import { readZoneHeaders } from './nds/gen4/gen4Maps'
import { readArm9 } from './nds/ndsIcons'
import type { NdsRom } from './nds/ndsRom'
import { loadSave, writeSave } from './saveStore'
import { platinumRom } from './sinnohData'

// drapeaux de la ROM qui cachent les deux bêtes de la Tour Cendrée après la scène (lus dans son script) :
// ils rattrapent les parties où la scène est passée avant que le jeu ne les libère
const TOWER_HIDDEN = [0x1c9, 0x1ca]

const memo = new WeakMap<NdsRom, JohtoRoamTables | null>()

export function johtoRoamTables(rom: NdsRom): JohtoRoamTables | null {
  let t = memo.get(rom)
  if (t === undefined) {
    try {
      t = findJohtoRoamTables(readArm9(rom), readZoneHeaders(rom).length)
    } catch {
      t = null // ROM illisible : pas de créature errante
    }
    memo.set(rom, t)
  }
  return t
}

const tables = async (): Promise<JohtoRoamTables | null> => {
  const rom = await platinumRom()
  return rom ? johtoRoamTables(rom) : null
}

function release(t: JohtoRoamTables, save: SaveData, num: number): void {
  const roam = (save.johtoRoam ??= emptyJohtoRoam())
  roam.mons[num] = { at: johtoRoamFar(t, num, -1, roam.last[0]) }
}

/** Scène passée mais créature jamais posée dans la partie : elle apparaît maintenant. Rend vrai si la partie a changé. */
function catchUp(t: JohtoRoamTables, save: SaveData): boolean {
  const flags = new Set(save.story?.flags ?? [])
  let changed = false
  JOHTO_ROAMERS.forEach(([species], num) => {
    if (save.johtoRoam?.mons[num] || save.dex.caught.includes(species)) return
    if (!flags.has(JOHTO_ROAMER + num) && !(num < 2 && flags.has(sinnohFlag(TOWER_HIDDEN[num])))) return
    release(t, save, num)
    changed = true
  })
  return changed
}

/** Script qui libère (ou relâche après la Ligue) la créature `num`. */
export async function johtoRoamFree(save: SaveData, num: number): Promise<number> {
  const t = await tables()
  if (!t || !JOHTO_ROAMERS[num]) return 0
  release(t, save, num)
  await writeSave(save)
  return 1
}

let announced = -1 // numéro de la créature tirée par la dernière rencontre

export async function johtoRoamSpecial(id: number, group: number, index: number): Promise<{ result: number; str?: Record<number, string> }> {
  if (id === ROAMER_API.encounter) announced = -1
  const t = await tables()
  if (!t) return { result: 0 }
  const save = await loadSave()
  const zone = sinnohZone(group, index & 0xff)
  if (id === ROAMER_API.move) {
    const changed = catchUp(t, save)
    const roam = save.johtoRoam
    if (!roam) return { result: 0 } // personne n'erre encore
    // +0x200 = Vol, +0x100 = porte
    johtoRoamEnter(t, roam, zone, index >= 0x200 ? 'fly' : index >= 0x100 ? 'warp' : 'walk')
    if (changed || Object.values(roam.mons).some((m) => !m.gone)) await writeSave(save)
    return { result: 0 }
  }
  const roam = save.johtoRoam
  if (!roam) return { result: 0 }
  if (id === ROAMER_API.encounter) {
    const here = Object.keys(roam.mons).map(Number).filter((n) => !roam.mons[n].gone && t.zones[roam.mons[n].at] === zone)
    if (!here.length || Math.random() < 0.5) return { result: 0 }
    const num = here[Math.floor(Math.random() * here.length)]
    const [species, level] = JOHTO_ROAMERS[num]
    const lead = save.party.find((p) => p.currentHp > 0 && p.egg === undefined)
    if (!lead || ((save.repelSteps ?? 0) > 0 && lead.level > level)) return { result: 0 } // le Repousse la tient à distance
    announced = num
    return { result: species, str: { 0: String(level) } }
  }
  if (id === ROAMER_API.result) {
    // v8004 = issue : 1 K.O., 7 capture ; sinon elle repart ailleurs
    const num = announced
    const m = roam.mons[num]
    announced = -1
    if (!m) return { result: 0 }
    const gone = group === 7 ? 1 : group === 1 ? 2 : 0
    if (gone) {
      m.gone = gone
      delete m.mon
    } else m.at = johtoRoamFar(t, num, m.at, roam.last[1])
    await writeSave(save)
    // la variable du script est écrite par la fenêtre, qui tient l'histoire
    return gone ? { result: JOHTO_ROAM_VAR + num, str: { 0: String(gone) } } : { result: 0 }
  }
  return { result: 0 }
}

/** Créature du combat qui commence : toujours la même ; null = combat ordinaire. */
export function takeJohtoRoamer(save: SaveData, species: number, built: StoredMon): StoredMon | null {
  const m = save.johtoRoam?.mons[announced]
  if (!m || m.gone || JOHTO_ROAMERS[announced][0] !== species) return null
  m.mon ??= { ...built }
  return { ...m.mon }
}

/** PV et statut laissés à la fin du combat. */
export function keepJohtoRoamer(save: SaveData, state: { hp: number; status?: string }): boolean {
  const mon = save.johtoRoam?.mons[announced]?.mon
  if (!mon) return false
  mon.currentHp = state.hp
  mon.status = state.status
  return true
}

/** Routes où errent les créatures, pour la carte : zone et numéro national. */
export async function johtoRoamZones(): Promise<{ zone: number; species: number }[]> {
  const roam: JohtoRoam | undefined = (await loadSave()).johtoRoam
  const t = roam ? await tables() : null
  if (!roam || !t) return []
  return Object.entries(roam.mons).flatMap(([n, m]) => (m.gone ? [] : [{ zone: t.zones[m.at], species: JOHTO_ROAMERS[Number(n)][0] }]))
}
