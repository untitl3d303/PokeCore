// Bases secrètes (Émeraude), combat contre le propriétaire : mon équipe à envoyer, propriétaire visité (équipe reçue
// revérifiée), équipe adverse créée comme le jeu (IV 15, EV moyens), une fois par jour et par base (sauvegarde).
import { readFile, writeFile } from 'fs/promises'
import { join } from 'path'
import { todayNumber } from '@shared/dailyFlags'
import type { StoredMon } from '@shared/mon'
import {
  cleanOwner, ownerType, SB_IV, SB_PARTY_MAX, SB_PRIZE_PER_LEVEL, type SbMon, type SbOwner, type SbOwnerRom, type SbVisit
} from '@shared/secretBaseBattle'
import { computeStats, createMon } from './dex'
import { gameDex } from './gameData'
import { extractSbOwners } from './gbaSbOwner'
import { cacheDirFor } from './mapCache'
import { monImageRom } from './nds/dsFallback'
import { gen7Path } from './n3ds/gen7Data'
import { isGen7Num } from './n3ds/stills'
import { activeReader } from './romSpecials'
import { activeRom } from './romStore'
import { loadSave, writeSave } from './saveStore'
import { BALLS, itemKey } from './storyOps'
import { moveId, speciesId, type TrainerSetup } from './trainerBattle'

let cache: { sha1: string; data: SbOwnerRom } | null = null
export async function loadSbOwners(): Promise<SbOwnerRom | null> {
  const rom = await activeRom()
  if (!rom) return null
  if (cache?.sha1 === rom.sha1) return cache.data
  const file = join(cacheDirFor(rom.sha1), 'sb-owners.json')
  let data = await readFile(file, 'utf-8').then((t) => JSON.parse(t) as SbOwnerRom).catch(() => null)
  if (!data?.defeat) {
    const r = await activeReader()
    data = r ? extractSbOwners(r) : null
    if (data) await writeFile(file, JSON.stringify(data)).catch(() => undefined)
  }
  if (data) cache = { sha1: rom.sha1, data }
  return data
}

const itemNumber = (key: string | undefined): number => {
  if (!key) return 0
  const ball = BALLS.indexOf(key)
  return ball >= 0 ? ball + 1 : key.startsWith('item:') ? Number(key.slice(5)) || 0 : 0
}

// Mon équipe telle qu'elle voyage avec ma base (sans les oeufs, comme le jeu).
export async function myOwner(): Promise<SbOwner> {
  const save = await loadSave()
  if (save.trainerId === undefined) {
    save.trainerId = Math.floor(Math.random() * 65536)
    await writeSave(save)
  }
  const party: SbMon[] = save.party
    .filter((m) => m.egg === undefined)
    .slice(0, SB_PARTY_MAX)
    .map((m) => ({
      species: gameDex.species.get(m.species).num,
      level: m.level,
      moves: m.moves.map((x) => gameDex.moves.get(x).num),
      item: itemNumber(m.heldItem),
      ev: Math.floor(Object.values(m.evs).reduce((n, v) => n + v, 0) / 6)
    }))
  return { gender: save.intro?.gender === 1 ? 1 : 0, trainerId: save.trainerId, party }
}

// Équipe adverse : espèces et attaques que ce joueur n'a pas retirées ; liste vide = pas de combat.
export async function ownerParty(owner: SbOwner): Promise<StoredMon[]> {
  const out: StoredMon[] = []
  for (const m of owner.party) {
    const sid = speciesId(m.species)
    if (!sid || (m.species > 386 && !(isGen7Num(m.species) ? gen7Path() : await monImageRom(m.species)))) continue
    const moves = m.moves.map(moveId).filter((x): x is string => x !== null)
    if (moves.length === 0) continue
    const mon = createMon(sid, m.level, { moves })
    if (!mon) continue
    for (const k of Object.keys(mon.ivs) as (keyof typeof mon.ivs)[]) {
      mon.ivs[k] = SB_IV
      mon.evs[k] = m.ev
    }
    mon.nature = 'hardy'
    mon.shiny = false
    mon.uid = `foe-${out.length}`
    mon.heldItem = m.item > 0 ? itemKey(m.item) : undefined
    mon.currentHp = computeStats(mon)?.hp ?? mon.currentHp
    out.push(mon)
  }
  return out
}

let foe: { name: string; key: string; owner: SbOwner | null; party: StoredMon[]; type: number } | null = null

export async function sbVisit(name: string, baseId: number, raw: unknown): Promise<SbVisit | null> {
  const rom = await loadSbOwners()
  if (!rom) return null
  const owner = cleanOwner(raw) ?? null
  const party = owner ? await ownerParty(owner) : []
  const type = owner ? ownerType(owner) : 0
  foe = { name: String(name).slice(0, 24), key: `${name}:${baseId}`, owner, party, type }
  const save = await loadSave()
  const fought = save.sbFought?.day === todayNumber() && save.sbFought.keys.includes(foe.key)
  return { type, gfx: rom.gfx[type], ready: party.length > 0, fought: !!fought, defeat: rom.defeat[type] }
}

export async function sbSetFought(on: boolean): Promise<void> {
  if (!foe) return
  const save = await loadSave()
  const day = todayNumber()
  const keys = new Set(save.sbFought?.day === day ? save.sbFought.keys : [])
  if (on) keys.add(foe.key)
  else keys.delete(foe.key)
  save.sbFought = { day, keys: [...keys].slice(-64) }
  await writeSave(save)
}

// Dresseur du combat : argent = 20 x niveau du 1er monstre, IA « mauvais coup, K.O., viabilité » (7), comme le jeu.
export async function sbFoeSetup(): Promise<TrainerSetup | null> {
  const rom = await loadSbOwners()
  if (!rom || !foe || foe.party.length === 0) return null
  return { name: foe.name, foes: foe.party.map((m) => ({ ...m })), prize: SB_PRIZE_PER_LEVEL * foe.party[0].level, ai: 7, cls: rom.cls[foe.type], items: [], double: false }
}
export async function sbFoeLook(): Promise<{ cls: number; pic: number } | null> {
  const rom = await loadSbOwners()
  return rom && foe ? { cls: rom.cls[foe.type], pic: rom.pic[foe.type] } : null
}

export async function sbCall(op: string, args: unknown[]): Promise<unknown> {
  if (op === 'mine') return myOwner()
  if (op === 'visit') return sbVisit(String(args[0]), Number(args[1]) || 0, args[2])
  if (op === 'fought') return sbSetFought(args[0] === true)
  return null
}
