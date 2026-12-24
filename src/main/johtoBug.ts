// Concours d'insectes, côté partie : équipe confiée puis rendue, rencontres, Balls, chronomètre, jugement.
import { BUG_BALLS, BUG_GATES, BUG_MINUTES, BUG_PLAYER, BUG_ZONE, bugEncounter, bugLead, bugPrize, bugRanking, bugRivals, bugScore, joinParty, splitParty, type BugRun } from '@shared/johtoBug'
import { SPORT } from '@shared/johtoBalls'
import { tr } from '@shared/lang/tr'
import { ROM_BASE, type IrInstr, type ScriptIR } from '@shared/scriptIr'
import type { SafariData } from '@shared/safariData'
import type { SaveData, StoredMon } from '@shared/mon'
import { sinnohMapId, sinnohZone } from '@shared/sinnoh'
import { sinnohFlag, sinnohVar } from '@shared/sinnohFlags'
import { todayNumber } from '@shared/dailyFlags'
import { SINNOH_CLEAR } from '@shared/sinnohRun/story'
import type { BattleSession } from './battle'
import { stampNew } from '@shared/trust'
import { computeStats } from './dex'
import { gameDex } from './gameData'
import { addToPc } from '@shared/pcStorage'
import { trainerCard, writeSave } from './saveStore'
import { platinumRom } from './sinnohData'
import { isJohto } from './sinnohPlay'
import { bugClasses, bugEntries, bugTable } from './johtoBugRom'
import { sinnohScripts } from './nds/gen4/sinnohScripts'
import type { SafariStatus } from '@shared/api'

const CLEAN = 1 // script fabriqué : drapeaux effacés quand l'équipe a été rendue hors des scripts
const CLEAN_TEXT = 2
const VARS = [sinnohVar(0x4118), sinnohVar(0x40f7)] // « au concours », « à juger »
const FLAGS = [0x993, 0x15f, 0x24e, 0x996].map(sinnohFlag)

const playSeconds = async (): Promise<number> => (await trainerCard()).playSeconds
const elapsed = async (run: BugRun): Promise<number> => Math.floor(((await playSeconds()) - run.start) / 60)
const left = async (run: BugRun): Promise<number> => Math.max(1, BUG_MINUTES - (await elapsed(run)))
const speciesNum = (mon: StoredMon): number => gameDex.species.get(mon.species).num

/** Rend l'équipe (et l'insecte gardé) ; à six, le surplus va au PC ; PC plein, il reste dans l'équipe plutôt que d'être perdu. */
function restore(save: SaveData): void {
  const run = save.johtoBug?.run
  if (!run) return
  const { party, over } = joinParty(run, save.party)
  save.party = party
  for (const mon of over) {
    if (addToPc(save.pc, mon)) save.lastToPc = mon.uid
    else save.party.push(mon)
  }
  delete save.johtoBug!.run
}

/** Concours coupé hors de ses scripts (défaite, départ du Parc, partie relue) : tout est rendu et remis à zéro. */
export function johtoBugAbort(save: SaveData): boolean {
  if (!save.johtoBug?.run) return false
  restore(save)
  for (const v of VARS) save.story.vars[v] = 0
  save.story.flags = save.story.flags.filter((f) => !FLAGS.includes(f))
  save.johtoBug.done = todayNumber()
  save.johtoBug.clean = true
  return true
}

const inContest = (mapIndex: number): boolean => [BUG_ZONE, ...BUG_GATES].some((z) => sinnohMapId(z).index === mapIndex)

/** Un pas : vrai = un script de fin est à jouer (temps écoulé, ou remise à zéro après un départ). */
export async function johtoBugStep(save: SaveData, pos?: { map: number }): Promise<boolean> {
  const run = save.johtoBug?.run
  if (!run) return !!save.johtoBug?.clean
  if (pos && !inContest(pos.map)) {
    johtoBugAbort(save)
    await writeSave(save)
    return true
  }
  return pos?.map === sinnohMapId(BUG_ZONE).index && (await elapsed(run)) >= BUG_MINUTES
}

/** Partie relue : le concours ne continue que si elle a été enregistrée dans le Parc ou à une porte. */
export async function johtoBugResume(save: SaveData): Promise<void> {
  const at = save.location
  if (!save.johtoBug?.run) return
  if (at && [BUG_ZONE, ...BUG_GATES].some((z) => ((m) => m.group === at.group && m.index === at.index)(sinnohMapId(z)))) return
  johtoBugAbort(save)
  await writeSave(save)
}

/** Affichage en haut de l'écran ; `swap` = question à poser après une deuxième capture. */
export async function johtoBugStatus(save: SaveData): Promise<SafariStatus | undefined> {
  const run = save.johtoBug?.run
  if (!run || !isJohto()) return undefined
  const minutes = await left(run)
  const name = (m: StoredMon): string => `${m.nickname ?? gameDex.species.get(m.species).name} (${tr('N.', 'Lv.')} ${m.level})`
  const swap = run.next && run.kept ? tr(`Tu gardes déjà ${name(run.kept)}. Garder plutôt ${name(run.next)} ?`, `You already have ${name(run.kept)}. Keep ${name(run.next)} instead?`) : undefined
  return { balls: run.balls, steps: -1, swap, label: tr(`Concours : ${run.balls} {#Ball}s · ${minutes} min`, `Contest: ${run.balls} {#Ball}s · ${minutes} min`), quit: tr('Quitter le concours', 'Leave the contest') }
}

/** Scripts de fin de la ROM : temps écoulé, abandon, plus de Balls ; après un départ, la remise à zéro. */
export async function johtoBugData(save: SaveData): Promise<SafariData | null> {
  const rom = await platinumRom()
  if (!rom) return null
  const zs = sinnohScripts(rom, BUG_ZONE, [10400, 10401, 10404])
  const at = (id: number): number => zs.entry(id) - ROM_BASE
  const clean: IrInstr[] = [...VARS.map((v): IrInstr => ['setvar', v, 0]), ...FLAGS.map((f): IrInstr => ['clearflag', f]), ['jobugclean'], ['message', ROM_BASE + CLEAN_TEXT], ['waitbuttonpress'], ['closemessage'], ['releaseall'], ['end']]
  const text = tr('Le concours est terminé.\nTon équipe t’a été rendue.', 'The contest is over.\nYour team has been returned.')
  const ir: ScriptIR = { ...zs.ir, scripts: { ...zs.ir.scripts, [CLEAN]: clean }, texts: { ...zs.ir.texts, [CLEAN_TEXT]: text } }
  const timeUp = save.johtoBug?.clean ? CLEAN : at(10400)
  return { ir, texts: {}, scripts: { timeUp, retire: at(10404), outInBattle: at(10401), outAfterCatch: at(10401) } }
}

/** Rencontre du concours ; undefined = pas pendant le concours. */
export function johtoBugRoll(save: SaveData, group: number, index: number, kind: string): { species: number; level: number } | undefined {
  const run = save.johtoBug?.run
  if (!run || !isJohto() || sinnohZone(group, index) !== BUG_ZONE || (kind !== 'land' && kind !== 'water')) return undefined
  return bugEncounter(run.table)
}

/** Balls du combat : seules celles du concours, aucun objet du Sac. */
export function johtoBugBalls(save: SaveData): Record<string, number> | undefined {
  const run = save.johtoBug?.run
  return run ? { [SPORT]: run.balls } : undefined
}

export function johtoBugThrow(save: SaveData, session: BattleSession): boolean {
  const run = save.johtoBug?.run
  if (!run || run.balls <= 0) return false
  run.balls--
  session.setBalls({ [SPORT]: run.balls })
  return true
}

/** Capture : l'insecte n'entre pas dans l'équipe ; faux = pas de concours. */
export function johtoBugCatch(save: SaveData, mon: StoredMon): boolean {
  const run = save.johtoBug?.run
  if (!run) return false
  stampNew(mon, save, 'caught', `niveau ${mon.level}`)
  const num = speciesNum(mon)
  for (const list of [save.dex.seen, save.dex.caught]) if (!list.includes(num)) list.push(num)
  if (run.kept) run.next = mon
  else run.kept = mon
  return true
}

/** Demandes des scripts (et de la fenêtre pour l'échange). */
export async function johtoBugService(op: string, a: number[], save: SaveData): Promise<number> {
  const rom = await platinumRom()
  const state = (save.johtoBug ??= {})
  const run = state.run
  const national = save.story.flags.includes(SINNOH_CLEAR)
  let out = 0
  switch (op) {
    case 'johtobugstart': { // a = [jour de la semaine]
      const lead = bugLead(save.party)
      if (!rom || run || lead < 0) return run ? 1 : 0
      const table = bugTable(rom, a[0], national)
      const rivals = bugRivals(bugEntries(rom), a[0], national)
      const split = splitParty(save.party, lead)
      state.run = { held: split.held, lead, balls: BUG_BALLS, start: await playSeconds(), table, rivals }
      save.party = split.party
      delete state.clean
      out = 1
      break
    }
    case 'johtobugend':
      restore(save)
      state.done = todayNumber()
      break
    case 'johtobugdone': return state.done === todayNumber() ? 1 : 0
    case 'johtobugclean': delete state.clean; break
    case 'johtobugswap': // a = [1 : garder la nouvelle]
      if (!run?.next) return 0
      if (a[0]) run.kept = run.next
      delete run.next
      break
    case 'johtobuglead': return Math.max(0, bugLead(save.party))
    case 'johtobugleft': return run ? left(run) : 1
    case 'johtobugrival': return run?.rivals.some((r) => r.id === a[0]) ? 1 : 0
    case 'johtobugfull': return run && run.held.length + 1 >= 6 ? 1 : 0
    case 'johtobugtaken': return run?.taken ? 1 : 0
    case 'johtobugkept': return run?.kept ? speciesNum(run.kept) : 0
    case 'johtobugtake': // le temps du surnom, l'insecte rejoint le monstre emmené
      if (!run?.kept || run.taken) return -1
      save.party.push(run.kept)
      run.taken = true
      out = save.party.length - 1
      break
    case 'johtobugjudge': {
      if (!run) return 3
      delete run.next // question restée sans réponse : la première prise est gardée
      const mon = run.kept
      const score = mon ? bugScore(mon, speciesNum(mon), computeStats(mon)?.hp ?? mon.currentHp, run.table) : 0
      const { ranking, placement } = bugRanking([...run.rivals.map((r) => r.score), score])
      run.result = { ranking, placement, prize: bugPrize(placement, national), score }
      out = placement
      break
    }
    case 'johtobugprize': return run?.result?.prize ?? 0
    case 'johtobugwinner': { // a = [place, champ : 0 numéro, 1 espèce, 2 classe, 3 note]
      const at = run?.result?.ranking[a[0]]
      if (!run?.result || at === undefined || !rom) return 0
      const rival = run.rivals[at]
      if (!rival) return [BUG_PLAYER, run.kept ? speciesNum(run.kept) : 0, 0, run.result.score][a[1]]
      return [rival.id, rival.species, a[1] === 2 ? bugClasses(rom)[rival.id] : 0, rival.score][a[1]]
    }
    default: return 0
  }
  await writeSave(save)
  return out
}
