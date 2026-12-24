// Concours officiel de Platine dans le jeu : demandes des scripts du hall (inscription, noms, résultat, ruban),
// classement d'après les notes gardées par le jeu, et endroit où reprendre si la partie est quittée en route.
import { finalResult, phaseBars, victoryAccessory, withRibbon, type ContestResult } from '@shared/sinnohContestResults'
import { CONTEST_MASTER_FLAGS, entryOf, type ContestReply, type PickRow, type ResultsOpen } from '@shared/sinnohContestGame'
import { entryRefusal, type ContestRank, type ContestType } from '@shared/sinnohContest'
import type { SaveData } from '@shared/mon'
import { canFitAccessory } from '@shared/sinnohFashion'
import { tr } from '@shared/lang/tr'
import { loadSave, writeSave } from './saveStore'
import { platinumRom } from './sinnohData'
import { sinnohBattleSprites } from './sinnohMonImage'
import { contestPlaces } from './nds/gen4/gen4ContestPlace'
import { guardContest } from './sinnohContestSafe'
import { hallTexts, resultsArt } from './nds/gen4/gen4ContestResultsGfx'
import { contestTexts } from './nds/gen4/gen4ContestTexts'
import { readGen4Contest } from './nds/gen4/gen4ContestData'
import { beginContest, contestNames, endContest, officialContest, type Official, type OpenContest } from './sinnohContestShow'

const PRACTICE: Record<number, 'visual' | 'dance' | 'acting'> = { 3: 'visual', 5: 'dance', 7: 'acting' }
const OFFICIAL = 2
const NONE = 0xffff

/** Classement, une fois toutes les épreuves du mode jouées ; null avant. */
export function gameResult(game: Official, rng: () => number = () => Math.floor(Math.random() * 0x10000)): ContestResult | null {
  if (game.result) return game.result
  const only = PRACTICE[game.comp]
  const { visual, dance, acting } = game.notes
  if (only) {
    const notes = game.notes[only]
    if (!notes) return null
    const bars = [phaseBars(notes, 10000)]
    const ranking = [0, 1, 2, 3].sort((a, b) => notes[b] - notes[a] || a - b)
    return (game.result = { bars, totals: bars[0], ranking, place: [0, 1, 2, 3].map((i) => ranking.indexOf(i)) })
  }
  if (!visual || !dance || !acting) return null
  return (game.result = finalResult(visual, dance, acting, rng))
}

async function pickRows(type: ContestType, rank: ContestRank): Promise<PickRow[]> {
  const rom = await platinumRom()
  const save = await loadSave()
  if (!rom) return []
  const texts = hallTexts(rom)
  const names = await contestNames()
  return save.party.map((m, slot) => {
    const name = m.egg !== undefined ? tr('Œuf', 'Egg') : m.nickname ?? names.species(m.species)
    const ok = !entryRefusal({ egg: m.egg !== undefined, fainted: m.currentHp <= 0, ribbons: m.sinnohRibbons, moves: m.moves.length }, type, rank)
    return { slot, label: `${name} : ${ok ? texts.able : texts.unable}`, ok, refusal: `${name}\n${texts.unable}` }
  })
}

async function register(args: number[], trainer?: string): Promise<boolean> {
  const [rank, type, comp, slot, postgame] = args
  const rom = await platinumRom()
  const save = await loadSave()
  const mon = save.party[slot]
  if (!rom || !mon || mon.egg !== undefined || rank > 3 || type > 4 || (comp !== OFFICIAL && !PRACTICE[comp])) return false
  const practice = comp !== OFFICIAL
  if (!practice && entryRefusal({ fainted: mon.currentHp <= 0, ribbons: mon.sinnohRibbons, moves: mon.moves.length }, type as ContestType, rank as ContestRank)) return false
  guardContest(contestPlaces(rom))
  const setup = { type: type as ContestType, rank: rank as ContestRank, uid: mon.uid, postgame: !!postgame, ...(practice ? { only: 'visual-dance-acting' as const } : {}) }
  const ok = beginContest(rom, save, await contestNames(), { comp, slot, setup })
  if (ok) trainerName = trainer || save.trainerName
  return ok
}

let trainerName = ''

/** Fin d'un concours officiel : adversaires vus, ruban (une seule fois) et drapeau de maître à poser. */
async function award(open: OpenContest & { game: Official }): Promise<number | undefined> {
  const { game, show } = open
  const result = gameResult(game)
  if (game.comp !== OFFICIAL || !result) return
  const save: SaveData = await loadSave()
  for (const e of show.entrants.slice(1)) if (!save.dex.seen.includes(e.dex)) save.dex.seen.push(e.dex)
  const mon = save.party.find((m) => m.uid === game.setup.uid)
  let flag: number | undefined
  if (result.place[0] === 0 && mon && mon.egg === undefined) {
    mon.sinnohRibbons = withRibbon(mon.sinnohRibbons, show.type, show.rank).ribbons
    if (show.rank === 3) {
      flag = CONTEST_MASTER_FLAGS[show.type]
      if (save.story && !save.story.flags.includes(flag)) save.story.flags.push(flag)
    }
  }
  await writeSave(save)
  return flag
}

async function answer(op: string, args: number[]): Promise<ContestReply> {
  const open = officialContest()
  if (!open) return {}
  const { show, game, rom } = open
  const texts = contestTexts(rom)
  const flat = (s: string | undefined): string => (s ?? '').replace(/\n/g, ' ')
  const entrant = (who: number) => show.entrants[who]
  const owner = (who: number): string => entrant(who)?.trainer || trainerName
  const winner = (): number => gameResult(game)?.ranking[0] ?? 1
  const one = (v: number): ContestReply => ({ values: [v] })
  switch (op) {
    case 'mode': return one(PRACTICE[game.comp] ? 2 : 0)
    case 'judge': return { text: show.judges[args[0]] }
    case 'trainer': return { text: owner(entryOf(args[0])) }
    case 'mon': return { text: entrant(entryOf(args[0]))?.name }
    case 'rank': return { text: flat(texts.acting[46 + show.rank]) }
    case 'type': return { text: flat(texts.acting[41 + show.type]) }
    case 'winnertrainer': return { text: owner(winner()) }
    case 'winnermon': return { text: entrant(winner()).name }
    case 'ribbonname': return { text: hallTexts(rom).ribbons[show.type * 4 + show.rank]?.[0] }
    case 'placement': return one(gameResult(game)?.place[0] ?? 3)
    case 'winner': return one(entryOf(winner()))
    case 'entry': return one(entryOf(0))
    case 'gfx': {
      const who = entryOf(args[0])
      const girl = args[1] ? 1 : 0
      // le joueur : tenue de concours, ou son apparence habituelle à l'entraînement
      return one(who === 0 ? (PRACTICE[game.comp] ? (girl ? 97 : 0) : 186 + girl) : entrant(who)?.gfx ?? 0)
    }
    case 'fame': return one(entrant(entryOf(args[0]))?.fame ?? 1)
    case 'info': return { values: [show.rank, show.type, game.comp, game.slot] }
    case 'hasribbon': {
      const mon = (await loadSave()).party.find((m) => m.uid === game.setup.uid)
      return one((mon?.sinnohRibbons?.[show.type] ?? 0) > show.rank ? 1 : 0)
    }
    case 'skip': return one(PRACTICE[game.comp] ? 1 : 0)
    case 'accessory': {
      const id = victoryAccessory(show.type, show.rank)
      return one(game.comp === OFFICIAL && gameResult(game)?.place[0] === 0 && canFitAccessory((await loadSave()).sinnohFashion, id, 1) ? id : NONE)
    }
  }
  return {}
}

export async function contestScript(op: string, args: number[], trainer?: string): Promise<ContestReply | null> {
  if (op === 'list') return { text: JSON.stringify(await pickRows(args[1] as ContestType, args[0] as ContestRank)) }
  if (op === 'new') return { values: [(await register(args, trainer)) ? 1 : 0] }
  if (op === 'lobby') {
    const rom = await platinumRom()
    const at = rom && contestPlaces(rom)?.lobby
    return at ? { values: [at.group, at.index, at.x, at.y] } : {}
  }
  if (op === 'setup') return { values: officialContest() ? [officialContest()!.game.comp] : [] }
  if (op === 'done') return { values: [officialContest() && gameResult(officialContest()!.game) ? 1 : 0] }
  if (op === 'abort') {
    endContest()
    guardContest(null)
    return {}
  }
  if (op === 'end') {
    const open = officialContest()
    const flag = open ? await award(open) : undefined
    endContest()
    guardContest(null)
    return { values: flag ? [flag] : [] }
  }
  return answer(op, args)
}

export async function contestResults(): Promise<ResultsOpen | null> {
  const open = officialContest()
  const result = open && gameResult(open.game)
  if (!open || !result) return null
  const { show, rom } = open
  const texts = contestTexts(rom)
  const mons = await Promise.all(show.entrants.map(async (e) => ({ name: e.name, trainer: e.trainer || trainerName, front: (await sinnohBattleSprites(e.dex, e.shiny).catch(() => null))?.front ?? '' })))
  return {
    art: resultsArt(rom),
    mons,
    bars: result.bars,
    totals: result.totals,
    winner: result.ranking[0],
    labels: { contest: (texts.acting[41 + show.type] ?? '').replace(/\n/g, ' '), rank: (texts.acting[46 + show.rank] ?? '').replace(/\n/g, ' '), winner: mons[result.ranking[0]].name }
  }
}

/** Nom et description des vingt rubans de concours (catégorie * 4 + rang). */
export async function ribbonTexts(): Promise<string[][]> {
  const rom = await platinumRom()
  return rom ? hallTexts(rom).ribbons : []
}
