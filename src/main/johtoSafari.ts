// Parc Safari de Johto, côté partie : entrée et sortie, défis de Baoba, zones, rencontres, scripts de fin.
import { AREA_DESERT, areaSlot, CHALLENGE_SPECIES, JOHTO_BALLS, replaceArea, SAFARI_ZONE, swapAreas, type JohtoSafariSave } from '@shared/johtoSafari'
import { ROM_BASE, type IrInstr, type ScriptIR } from '@shared/scriptIr'
import type { SafariData } from '@shared/safariData'
import type { SaveData } from '@shared/mon'
import type { SafariStatus } from '@shared/api'
import { sinnohMapId, sinnohZone } from '@shared/sinnoh'
import { dayPart } from './nds/gen4/gen4Wild'
import { sinnohScripts } from './nds/gen4/sinnohScripts'
import { type SafariKind } from './nds/hgss/hgssContests'
import { findDefaultSets } from './nds/hgss/johtoSafariLayout'
import type { NdsRom } from './nds/ndsRom'
import { loadSave, trainerCard, writeSave } from './saveStore'
import { platinumRom } from './sinnohData'
import { gameDex } from './gameData'
import { isJohto } from './sinnohPlay'
import { johtoBugData, johtoBugResume, johtoBugRoll, johtoBugService, johtoBugStatus, johtoBugStep } from './johtoBug'
import { newTrainerId } from '@shared/johtoBlocks'
import { allBlocks, callTexts, parkCall, parkDays, parkEncounters, parkView, placeBlock, removeBlock } from './johtoBlocks'
import type { JohtoPark } from '@shared/johtoDecor'

const VAR_BAOBA = 0x5057 // étape des défis (3 : première prise montrée)
const CALL_ENTRY = 1
const CALL_TEXT = 2 // et 3 : la réplique de la fille

let sets: number[][] | undefined

/** Les dix dispositions de départ de la ROM. */
export function johtoDefaultSets(rom: NdsRom): number[][] {
  if (sets) return sets
  const header = rom.read(0, 0x200)
  return (sets = findDefaultSets(rom.read(header.readUInt32LE(0x20), header.readUInt32LE(0x2c))))
}

async function park(save: SaveData): Promise<JohtoSafariSave | null> {
  if (save.johtoSafari) return save.johtoSafari
  const rom = await platinumRom()
  if (!rom) return null
  // le jeu tire la disposition à la création de la partie ; ici à la première visite
  return (save.johtoSafari = { areas: [...johtoDefaultSets(rom)[Math.floor(Math.random() * 10)]] })
}

/** Demandes des scripts ; undefined = pas de ce module. */
export async function johtoSafariService(op: string, a: number[], save: SaveData): Promise<number | undefined> {
  if (op.startsWith('johtobug')) return johtoBugService(op, a, save) // concours d'insectes (johtoBug)
  if (!op.startsWith('johtosafari')) return undefined
  const state = await park(save)
  if (!state) return 0
  let out = 1
  const rom = await platinumRom()
  switch (op) {
    case 'johtosafari': // a = [0 : entrée, 1 : sortie]
      if (a[0] === 0) {
        if (rom) parkDays(rom, state) // les jours d'avant la visite
        save.trainerId ??= newTrainerId()
        state.balls = JOHTO_BALLS
      } else delete state.balls
      break
    case 'johtosafarichallenge': { // prise au Parc, de l'équipe, à son nom
      const num = CHALLENGE_SPECIES[a[0]]
      return save.party.some((m) => m.egg === undefined && state.caught?.includes(m.uid) && m.originTrainer === save.trainerName && gameDex.species.get(m.species).num === num) ? 1 : 0
    }
    case 'johtosafarimark': state.mark = (await trainerCard()).playSeconds; break
    case 'johtosafariarea': return state.areas[a[0]] ?? 0
    case 'johtosafariblocks': return state.blocks?.[a[0]]?.length ?? 0
    case 'johtosafarireplace': { // une zone remplacée perd ses Blocs
      out = a[1] >= 0 && a[1] <= AREA_DESERT && state.areas[a[0]] !== a[1] ? 1 : 0
      if (out && state.blocks) state.blocks = allBlocks(state).map((b, i) => (i === a[0] ? [] : b))
      state.areas = replaceArea(state.areas, a[0], a[1])
      break
    }
    case 'johtosafariswap': { // les Blocs suivent leur zone
      out = a[0] !== a[1] ? 1 : 0
      if (state.blocks) {
        const blocks = allBlocks(state)
        if (a[0] >= 0 && a[0] < 6 && a[1] >= 0 && a[1] < 6) [blocks[a[0]], blocks[a[1]]] = [blocks[a[1]], blocks[a[0]]]
        state.blocks = blocks
      }
      state.areas = swapAreas(state.areas, a[0], a[1])
      break
    }
    case 'johtosafariplace': out = rom && placeBlock(rom, save, a[0], a[1], a[2], a[3]) ? 1 : 0; break
    case 'johtosafariremove': out = removeBlock(save, a[0], a[1]) ? 1 : 0; break
    default: return undefined
  }
  await writeSave(save)
  return out
}

/** Affichage « Safari Balls » ; pas de limite de pas dans HeartGold (steps < 0). */
export const johtoSafariStatus = (save: SaveData): { balls: number; steps: number } | undefined =>
  isJohto() && save.johtoSafari?.balls !== undefined ? { balls: save.johtoSafari.balls, steps: -1 } : undefined

/** Ce qui s'affiche en haut : le concours d'insectes, sinon le Parc Safari. */
export const johtoHudStatus = async (save: SaveData): Promise<SafariStatus | undefined> => (await johtoBugStatus(save)) ?? johtoSafariStatus(save)

/** Jours passés et appel de Baoba à dire : vrai une seule fois (la partie est écrite ici). */
export async function johtoSafariTakeCall(save: SaveData, pos?: { map: number }): Promise<boolean> {
  if (!isJohto()) return false
  if (await johtoBugStep(save, pos)) return true
  if (save.johtoBug?.run || !save.johtoSafari || save.johtoSafari.balls !== undefined) return false
  const rom = await platinumRom()
  if (!rom) return false
  const { call, changed } = parkCall(rom, save, (await trainerCard()).playSeconds)
  if (changed) await writeSave(save)
  return call
}

/** Blocs du Parc pour la fenêtre ; undefined hors du Parc. */
export async function johtoSafariPark(): Promise<JohtoPark | undefined> {
  const rom = await platinumRom()
  return rom && isJohto() ? parkView(rom, await loadSave()) : undefined
}

/** Partie relue hors du Parc (dernière sauvegarde manuelle) : les Safari Balls ne sont plus comptées. */
export async function johtoSafariResume(): Promise<void> {
  const save = await loadSave()
  await johtoBugResume(save)
  const at = save.location
  const park = sinnohMapId(SAFARI_ZONE)
  if (save.johtoSafari?.balls === undefined || !at || (at.group === park.group && at.index === park.index)) return
  delete save.johtoSafari.balls
  await writeSave(save)
}

/** Scripts de fin (ROM : retrait volontaire et « plus de Balls ») et appel de Baoba. */
export async function johtoSafariData(): Promise<SafariData | null> {
  const rom = await platinumRom()
  if (!rom) return null
  const save = await loadSave()
  if (save.johtoBug?.run || save.johtoBug?.clean) return johtoBugData(save)
  const zs = sinnohScripts(rom, SAFARI_ZONE, [8803, 8806])
  const pending = save.johtoSafari?.call
  const after: IrInstr[] = !pending || pending.line === 4 ? [['setvar', VAR_BAOBA, 4]] : pending.level ? [['setvar', VAR_BAOBA, 7]] : []
  const call: IrInstr[] = [['setvar', 0x8004, 24], ['setvar', 0x8005, 2], ['josafaricall', ROM_BASE + CALL_TEXT], ...after, ['end']]
  const [boy, girl] = callTexts(rom, save)
  const ir: ScriptIR = { ...zs.ir, scripts: { ...zs.ir.scripts, [CALL_ENTRY]: call }, texts: { ...zs.ir.texts, [CALL_TEXT]: boy, [CALL_TEXT + 1]: girl } }
  const out = zs.entry(8803) - ROM_BASE
  return { ir, texts: {}, scripts: { timeUp: CALL_ENTRY, retire: zs.entry(8806) - ROM_BASE, outInBattle: out, outAfterCatch: out } }
}

/** Rencontre au Parc (zone sous le joueur) : undefined = pas au Parc, la table de la carte vaut. */
export async function johtoSafariRoll(group: number, index: number, kind: string, rod: number, pos: { map: number; x: number; y: number } | null): Promise<{ species: number; level: number } | undefined> {
  if (!isJohto()) return undefined
  const save = await loadSave()
  const bug = johtoBugRoll(save, group, index, kind)
  if (bug) return bug
  if (sinnohZone(group, index) !== SAFARI_ZONE) return undefined
  const state = save.johtoSafari
  const rom = await platinumRom()
  if (!state || !rom) return undefined
  const at = pos && pos.map === sinnohMapId(SAFARI_ZONE).index ? areaSlot(pos.x, pos.y) : 0
  const way: SafariKind = kind === 'water' ? 'surf' : kind === 'fish' ? (['old', 'good', 'super'] as const)[rod] ?? 'old' : 'land'
  const time = ['matin', 'jour', 'nuit'].indexOf(dayPart(new Date().getHours()))
  return parkEncounters(rom, state, at, way, time)[Math.floor(Math.random() * 10)]
}
