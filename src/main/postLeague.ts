// Émeraude, après la Ligue (processus principal) : monstre errant, dex de Hoenn complet, noms de lieux.
import { readFile } from 'fs/promises'
import { join } from 'path'
import type { SpecialResult } from '@shared/daycare'
import { EM_HAS_ALL_HOENN, INIT_ROAMER, newRoamer, ROAMER_API, ROAMER_GROUP, ROAMER_LEVEL, roamerHere, roamerMove, roamerNoteMap, roamerOtherSet, type RoamerSets } from '@shared/postLeague'
import { cacheDirFor } from './mapCache'
import { activeRom } from './romStore'
import { loadSave, writeSave } from './saveStore'
import { activeReader } from './romSpecials'
import { engineOf } from './gbaMaps'
import { findRoamerSets } from './gbaRoamer'
import { loadRegionalDex } from './regionalDex'
import { EM_RELICANTH_WAILORD, wailordFirstRelicanthLast } from '@shared/regiPuzzles'
import { gameDex } from './gameData'
import { CELIO_QUEST_DONE, newKantoRoamer, VAR_CELIO_QUEST, VAR_STARTER } from '@shared/roamerKanto'
import { announceRoamer } from './roamerKanto'
import { isJohto, isSinnoh } from './sinnohPlay'
import { sinnohRoamSpecial } from './sinnohRoam'
import { johtoRoamSpecial } from './johtoRoam'

let setsMemo: { sha1: string; sets: RoamerSets | null } | null = null
async function roamerSets(): Promise<RoamerSets | null> {
  const rom = await activeRom()
  const reader = await activeReader()
  if (!rom || !reader) return null
  if (setsMemo?.sha1 !== rom.sha1) setsMemo = { sha1: rom.sha1, sets: findRoamerSets(reader) }
  return setsMemo.sets
}

async function readJson<T>(name: string): Promise<T | null> {
  const rom = await activeRom()
  if (!rom) return null
  try {
    return JSON.parse(await readFile(join(cacheDirFor(rom.sha1), name), 'utf-8')) as T
  } catch {
    return null
  }
}

// Nom du lieu d'une carte (section de la carte, noms lus dans la ROM)
async function mapName(group: number, index: number): Promise<string> {
  const idx = await readJson<{ maps: { group: number; index: number; mapsec: number }[] }>('index.json')
  const names = (await readJson<Record<string, string>>('mapnames.json')) ?? {}
  const sec = idx?.maps.find((m) => m.group === group && m.index === index)?.mapsec
  return sec === undefined ? '' : (names[String(sec)] ?? '')
}

// HasAllHoennMons : les 200 premiers du dex de Hoenn (hors Jirachi et Deoxys) sont capturés
async function hasAllHoenn(): Promise<number> {
  const regional = await loadRegionalDex()
  if (regional.length < 100) return 0
  const caught = new Set((await loadSave()).dex.caught)
  return regional.slice(0, regional.length - 2).every((n) => caught.has(n)) ? 1 : 0
}

export async function postLeagueSpecial(id: number, v8004: number, v8005: number): Promise<SpecialResult | null> {
  if (isSinnoh() && !isJohto() && (id === ROAMER_API.encounter || id === ROAMER_API.move || id === ROAMER_API.result)) return sinnohRoamSpecial(id, v8004, v8005)
  if (isJohto() && (id === ROAMER_API.encounter || id === ROAMER_API.move || id === ROAMER_API.result)) return johtoRoamSpecial(id, v8004, v8005)
  if (id === EM_HAS_ALL_HOENN) return { result: await hasAllHoenn() }
  if (id === EM_RELICANTH_WAILORD) {
    // CheckRelicanthWailord : Wailord en tête d'équipe, Relicanth en queue
    const party = (await loadSave()).party
    return { result: wailordFirstRelicanthLast(party.map((p) => ({ species: gameDex.species.get(p.species).num, egg: p.egg !== undefined }))) ? 1 : 0 }
  }
  if (id === ROAMER_API.mapName) return { result: 0, str: { 0: await mapName(v8004, v8005) } }
  if (id === INIT_ROAMER) {
    // InitRoamer : le monstre errant naît. Émeraude : VAR_0x8004 = 1 Latios, 0 Latias ; Kanto : v8005 = starter choisi
    const reader = await activeReader()
    const sets = reader ? await roamerSets() : null
    if (!reader || !sets) return { result: 0 }
    const save = await loadSave()
    save.roamer = engineOf(reader) === 'emerald' ? newRoamer(v8004 === 1, sets) : newKantoRoamer(v8005, sets)
    await writeSave(save)
    return { result: 0 }
  }
  if (id === ROAMER_API.encounter) {
    // TryStartRoamerEncounter : sur sa carte, une fois sur 4 ; v8004 = groupe, v8005 = carte. Résultat = numéro national, 0 = pas de rencontre ; str 0 = niveau
    announceRoamer(0)
    const save = await loadSave()
    if (!save.roamer || !roamerHere(save.roamer, v8004, v8005) || Math.floor(Math.random() * 4) !== 0) return { result: 0 }
    const lead = save.party.find((p) => p.currentHp > 0 && p.egg === undefined)
    if (!lead || ((save.repelSteps ?? 0) > 0 && lead.level > (save.roamer.level ?? ROAMER_LEVEL))) return { result: 0 } // le Repousse le tient à distance
    if (save.roamer.group !== undefined) announceRoamer(save.roamer.species)
    return { result: save.roamer.species, str: { 0: String(save.roamer.level ?? ROAMER_LEVEL) } }
  }
  if (id === ROAMER_API.move) {
    // le joueur change de carte : l'errant bouge (v8004 = groupe, v8005 = carte, +0x100 = arrivée par une porte ou un vol)
    const sets = await roamerSets()
    const save = await loadSave()
    const reader = await activeReader()
    const kanto = !!reader && engineOf(reader) !== 'emerald'
    // partie de Kanto qui a fini la quête avant l'arrivée de l'errant : il est lâché maintenant
    if (sets && kanto && !save.roamer && (save.story.vars[VAR_CELIO_QUEST] ?? 0) >= CELIO_QUEST_DONE) save.roamer = newKantoRoamer(save.story.vars[VAR_STARTER] ?? 0, sets)
    if (!sets || !save.roamer?.active) return { result: 0 }
    const map = v8005 & 0xff
    if (v8004 === (save.roamer.group ?? ROAMER_GROUP)) roamerNoteMap(save.roamer, map)
    // Kanto : par un bord de carte il passe chez un voisin, sinon il change de zone (comme le jeu)
    if (kanto && v8005 > 0xff) roamerOtherSet(save.roamer, sets)
    else roamerMove(save.roamer, sets)
    await writeSave(save)
    return { result: 0 }
  }
  if (id === ROAMER_API.result) {
    // fin du combat (v8004 : 1 gagné, 4 fuite, 7 capturé) : vaincu ou capturé = il ne court plus, sinon il change de zone
    const sets = await roamerSets()
    const save = await loadSave()
    if (!sets || !save.roamer) return { result: 0 }
    if (v8004 === 1 || v8004 === 7) save.roamer.active = false
    else roamerOtherSet(save.roamer, sets)
    await writeSave(save)
    return { result: 0 }
  }
  return null
}
