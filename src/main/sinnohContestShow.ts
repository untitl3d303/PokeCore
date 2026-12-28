// Concours de Platine à l'écran, côté jeu : l'état du concours en cours fait autorité et ne vit qu'en mémoire.
// Rien n'est écrit dans la partie : abandonner ou fermer la fenêtre ne donne ni ne perd rien.
import { pickJudges, pickOpponents, pickTheme, type ContestLooks, type ContestRank, type ContestType, type Rng } from '@shared/sinnohContest'
import { itemToDs } from '@shared/sinnohItems'
import type { VisualEnd, VisualOpen } from '@shared/sinnohContestVisualShow'
import { ACTING_TURNS, canUse, newActing, playTurn, type ActingChoice, type ActingMove, type ActingState } from '@shared/sinnohContestActing'
import { aiChoice } from '@shared/sinnohContestAi'
import { firstActingOrder, type ContestResult } from '@shared/sinnohContestResults'
import type { ContestReply, ResultsOpen } from '@shared/sinnohContestGame'
import { contestScript, contestResults } from './sinnohContestGame'
import { dsRibbonNames } from './sinnohGifts'
import type { ContestAsk, ShowMon, ShowOpen, ShowSetup, ShowTurn, ShowView } from '@shared/sinnohContestShow'
import type { JudgedStep } from '@shared/sinnohContestDance'
import type { DanceEnd, DanceOpen, DanceTurnView } from '@shared/sinnohContestDanceShow'
import type { SaveData, StoredMon } from '@shared/mon'
import { gameDex } from './gameData'
import { loadGameNames, speciesName } from './frNames'
import { loadSave } from './saveStore'
import { platinumRom } from './sinnohData'
import { sinnohBattleSprites } from './sinnohMonImage'
import { isJohto, isSinnoh, sinnohGirl } from './sinnohPlay'
import { spearDemoData } from './nds/gen4/gen4SpearDemo'
import type { NdsRom } from './nds/ndsRom'
import type { SpearData } from '@shared/spearDemo'
import { spearFlightArt } from './nds/gen4/gen4SpearFlight'
import type { SpearFxData } from '@shared/spearFlight'
import { legendFilmData } from './nds/hgss/johtoLegendFilmRom'
import type { LegendFilmData } from '@shared/johtoLegendFilm'
import { danceArt, danceSounds } from './nds/gen4/gen4ContestDanceGfx'
import { contestArt } from './nds/gen4/gen4ContestGfx'
import { readGen4Contest, type Gen4Contest } from './nds/gen4/gen4ContestData'
import { contestTexts, fillPages, type ContestTexts } from './nds/gen4/gen4ContestTexts'
import { visualEnd, visualOpen } from './sinnohContestVisual'
import { danceHalf, danceNotes, danceStep, danceTurn, newDance, type DanceRun } from './sinnohContestDance'
import { INTRO_LINE, say, turnSteps } from './sinnohContestSteps'

export interface ShowNames { species: (id: string) => string; move: (num: number) => string }

export interface Entrant {
  dex: number
  shiny: boolean
  name: string
  trainer: string
  moves: ActingMove[]
  skill: number
  cond: ContestLooks
  held: number // numéro DS de l'objet tenu (foulard), 0 sinon
  outfits: number[] // habillages de la ROM, un par thème ; vide pour le joueur
  gfx: number // apparence du dresseur sur la carte (0 pour le joueur)
  fame: number
}

export interface Show {
  type: ContestType
  rank: ContestRank
  entrants: Entrant[] // le joueur en premier
  judges: string[]
  theme: number // thème de l'habillage, le même pour les trois épreuves
  acting: ActingState
}

const rand: Rng = () => Math.floor(Math.random() * 0x10000)

const movesOf = (d: Gen4Contest, ids: number[]): ActingMove[] => ids.filter(Boolean).map((id) => ({ id, ...d.move(id), points: d.effects[d.move(id).effect]?.points ?? 0 }))

/** Nouveau concours à l'épreuve des capacités ; null si le {#Mon} ou les adversaires manquent. */
export function newShow(d: Gen4Contest, party: StoredMon[], setup: ShowSetup, names: ShowNames, rng: Rng = rand): Show | null {
  const mon = party.find((m) => m.egg === undefined && (!setup.uid || m.uid === setup.uid))
  const { type, rank } = setup
  const rivals = pickOpponents(d.opponents, type, rank, !!setup.postgame, rng, setup.only ?? null).map((i) => d.opponents[i])
  if (!mon || rivals.length < 3) return null
  const dex = gameDex.species.get(mon.species).num
  const entrants: Entrant[] = [
    {
      dex, shiny: !!mon.shiny, name: mon.nickname ?? names.species(mon.species), trainer: '', moves: movesOf(d, mon.moves.map((m) => gameDex.moves.get(m).num)), skill: 0,
      cond: { cool: 0, beauty: 0, cute: 0, smart: 0, tough: 0, sheen: 0, ...mon.cond },
      held: mon.heldItem?.startsWith('item:') ? itemToDs(Number(mon.heldItem.slice(5))) : 0, outfits: [], gfx: 0, fame: 1 + (mon.sinnohRibbons?.[type] ?? 0)
    },
    ...rivals.map((o) => ({ dex: o.species, shiny: false, name: d.names.opponents[o.nickname] ?? '', trainer: d.names.opponents[o.trainer] ?? '', moves: movesOf(d, o.moves), skill: o.skill, cond: o.cond, held: 0, outfits: o.outfits, gfx: o.gfx, fame: o.fame }))
  ]
  if (entrants.some((e) => !e.moves.length)) return null
  const judges = pickJudges(d.judges, type, rank, rng).map((i) => d.names.judges[d.judges[i]?.name] ?? '')
  return { type, rank, entrants, judges, theme: pickTheme(rank, rng), acting: startActing(setup) }
}

const startActing = (setup: ShowSetup): ActingState => newActing(firstActingOrder(setup.visual ?? [0, 0, 0, 0], setup.dance ?? [0, 0, 0, 0]))

const usable = (s: Show): boolean[] => {
  const can = s.entrants[0].moves.map((m) => canUse(s.acting, 0, m.id))
  return can.some(Boolean) ? can : can.map(() => true)
}

export const showView = (s: Show): ShowView => ({
  turn: s.acting.turn,
  done: s.acting.turn >= ACTING_TURNS,
  order: s.acting.order,
  voltage: s.acting.voltage.map((v) => v / 10),
  totals: s.acting.totals.map((v) => v / 10),
  usable: usable(s)
})

/** Joue un tour ; null si le choix n'est pas permis ou si l'épreuve est finie. */
export function showTurn(s: Show, d: Gen4Contest, texts: ContestTexts, move: number, judge: number, names: ShowNames, rng: Rng = rand): ShowTurn | null {
  const mine = s.entrants[0].moves[move]
  if (s.acting.turn >= ACTING_TURNS || !mine || !usable(s)[move] || ![0, 1, 2].includes(judge)) return null
  const choices: ActingChoice[] = [
    { move: mine, judge },
    ...s.entrants.slice(1).map((e, i) => aiChoice(d.ai, s.acting, i + 1, e.moves, s.type, s.rank, e.skill, judge, rng))
  ]
  const before = s.acting
  const out = playTurn(before, choices, s.type, rng)
  s.acting = out.state
  const steps = turnSteps(texts, { mons: s.entrants.map((e) => e.name), judges: s.judges, moves: choices.map((c) => names.move(c.move.id)) }, before, choices, out.events, out.state)
  const view = showView(s)
  return { steps, view, notes: view.done ? out.state.totals : undefined }
}

/** Concours inscrit par le script du hall : ses notes restent ici, jamais reçues de la fenêtre. */
export interface Official {
  comp: number // 2 : concours officiel ; 3, 5, 7 : entraînement (visuelle, danse, capacités)
  slot: number
  setup: ShowSetup
  notes: { visual?: number[]; dance?: number[]; acting?: number[] }
  result?: ContestResult
}

// Le concours ouvert : ses adversaires et ses juges servent aux trois épreuves, jusqu'à sa fermeture.
export interface OpenContest { show: Show; rom: NdsRom; names: ShowNames; key: string; dance?: DanceRun; game?: Official }
let current: OpenContest | null = null

const keyOf = (s: ShowSetup): string => [s.type, s.rank, s.uid ?? '', !!s.postgame].join()

export const officialContest = (): (OpenContest & { game: Official }) | null => (current?.game ? (current as OpenContest & { game: Official }) : null)
export const endContest = (): void => void (current = null)

/** Inscription : tire les adversaires et garde le concours jusqu'à la fin du script ; false si impossible. */
export function beginContest(rom: NdsRom, save: SaveData, names: ShowNames, game: Omit<Official, 'notes' | 'result'>): boolean {
  const show = newShow(readGen4Contest(rom), save.party, game.setup, names)
  current = show && { show, rom, names, key: keyOf(game.setup), game: { ...game, notes: {} } }
  return !!show
}

/** Reprend le concours ouvert pour la même inscription, sinon en tire un nouveau. */
function contestFor(rom: NdsRom, save: SaveData, setup: ShowSetup, names: ShowNames): OpenContest | null {
  // concours inscrit : la demande de la fenêtre ne change rien
  if (current?.game && current.rom === rom) {
    const { notes } = current.game
    current.show = { ...current.show, acting: startActing({ ...current.game.setup, visual: notes.visual, dance: notes.dance }) }
    current.dance = undefined
    return current
  }
  const key = keyOf(setup)
  if (current && current.rom === rom && current.key === key) {
    current.show = { ...current.show, acting: startActing(setup) }
    current.dance = undefined
    return current
  }
  const show = newShow(readGen4Contest(rom), save.party, setup, names)
  current = show && { show, rom, names, key }
  return current
}

const showMons = (show: Show): Promise<ShowMon[]> =>
  Promise.all(show.entrants.map(async (e) => ({ dex: e.dex, shiny: e.shiny, name: e.name, front: (await sinnohBattleSprites(e.dex, e.shiny).catch(() => null))?.front ?? '' })))

export async function danceShowOpen(rom: NdsRom, save: SaveData, setup: ShowSetup, names: ShowNames): Promise<DanceOpen | null> {
  const open = contestFor(rom, save, setup, names)
  if (!open) return null
  const d = readGen4Contest(rom)
  const texts = contestTexts(rom)
  const { show } = open
  const choice = d.songOf(show.rank, show.type)
  const song = d.songs[choice.song]
  open.dance = newDance(song, choice.layout)
  const line = (i: number): string => fillPages(texts.dance[i], { num: [song.steps] })[0] ?? ''
  const mons = await showMons(show)
  return {
    setup: { type: show.type, rank: show.rank },
    art: danceArt(rom, choice.layout),
    sounds: danceSounds(rom, song.seq),
    mons,
    bpm: song.bpm,
    layout: choice.layout,
    steps: song.steps,
    labels: {
      // les deux Taupiqueurs ne sautent pas : leur premier bouton dit « Haut »
      buttons: [show.entrants[0].dex === 50 || show.entrants[0].dex === 51 ? 1 : 0, 2, 3, 4].map(line),
      marks: [5, 6, 7].map(line),
      lead: line(9),
      copy: line(10),
      quit: texts.acting[53] ?? '',
      contest: texts.acting[41 + show.type] ?? ''
    },
    intro: fillPages(texts.dance[8])
  }
}

export async function contestNames(): Promise<ShowNames> {
  const n = await loadGameNames().catch(() => null)
  return { species: (id) => speciesName(n, id) ?? id, move: (num) => n?.moves[num] || gameDex.moves.all().find((m) => m.num === num)?.name || '' }
}

export async function showOpen(rom: NdsRom, save: SaveData, setup: ShowSetup, names: ShowNames): Promise<ShowOpen | null> {
  const open = contestFor(rom, save, setup, names)
  if (!open) return null
  const d = readGen4Contest(rom)
  const texts = contestTexts(rom)
  const { show } = open
  const mons = await showMons(show)
  const line = (i: number): string => texts.acting[i] ?? ''
  const one = (text: string, n?: number): string => fillPages(text, { num: [n ?? ''] })[0] ?? ''
  return {
    setup: { type: show.type, rank: show.rank },
    art: contestArt(rom),
    mons,
    judges: show.judges,
    moves: show.entrants[0].moves.map((m) => ({ name: names.move(m.id), type: m.type, hearts: m.points / 10, text: d.effects[m.effect]?.text ?? '' })),
    labels: {
      contest: line(41 + show.type),
      rank: line(46 + show.rank),
      choose: Array.from({ length: ACTING_TURNS }, (_, t) => one(line(t === ACTING_TURNS - 1 ? 2 : 1), t + 1)),
      judge: one(line(0)),
      quit: line(53)
    },
    intro: say(line(INTRO_LINE[show.type]), {}),
    view: showView(show)
  }
}

type Answer = ShowOpen | ShowTurn | DanceOpen | DanceTurnView | JudgedStep | DanceEnd | VisualOpen | VisualEnd | ContestReply | ResultsOpen | SpearData | SpearFxData | LegendFilmData | string[][] | boolean | null

export async function contestScreen(ask: ContestAsk): Promise<Answer> {
  try {
    if (!ask) return null
    if (ask.kind === 'close') {
      if (!current?.game) current = null // un concours inscrit se ferme par son script
      return true
    }
    if (ask.kind === 'legend') { // Johto seulement : avant le refus qui suit
      const rom = isJohto() ? await platinumRom() : null
      return rom ? legendFilmData(rom, ask.scene, new Date()) : null
    }
    if (ask.kind === 'ribbons') return isSinnoh() ? await dsRibbonNames() : null // Johto aussi : fiche
    if (!isSinnoh() || isJohto()) return null
    if (ask.kind === 'script') return await contestScript(ask.op, ask.args, ask.trainer)
    if (ask.kind === 'results') return await contestResults()
    if (ask.kind === 'spear') {
      const rom = await platinumRom()
      return rom ? spearDemoData(rom, sinnohGirl()) : null
    }
    if (ask.kind === 'spearFx') {
      const rom = await platinumRom()
      return rom ? spearFlightArt(rom, ask.fx) : null
    }
    if (ask.kind === 'open' || ask.kind === 'danceOpen') {
      const rom = await platinumRom()
      if (!rom) return null
      const open = ask.kind === 'open' ? showOpen : danceShowOpen
      return await open(rom, await loadSave(), ask.setup, await contestNames())
    }
    if (ask.kind === 'visualOpen') {
      const rom = await platinumRom()
      const save = await loadSave()
      const open = rom && contestFor(rom, save, ask.setup, await contestNames())
      return open ? await visualOpen(open.rom, save, open.show, await showMons(open.show)) : null
    }
    if (!current) return null
    const notes = current.game?.notes
    if (ask.kind === 'visualEnd') {
      const end = visualEnd(current.rom, await loadSave(), current.show, ask.items)
      if (end && notes) notes.visual ??= end.notes
      return end
    }
    if (ask.kind === 'turn') {
      const turn = showTurn(current.show, readGen4Contest(current.rom), contestTexts(current.rom), ask.move, ask.judge, current.names)
      if (turn?.notes && notes) notes.acting ??= turn.notes
      return turn
    }
    const got = danceAsk(ask, current.show, current.dance, current.rom)
    if (ask.kind === 'danceEnd' && got && notes) notes.dance ??= (got as DanceEnd).notes
    return got
  } catch (e) {
    console.error('[concours]', e)
    return null
  }
}

function danceAsk(ask: ContestAsk, show: Show, run: DanceRun | undefined, rom: NdsRom): Answer {
  if (!run) return null
  if (ask.kind === 'danceTurn') return danceTurn(show, run, ask.turn, rand)
  if (ask.kind === 'danceStep') return danceStep(run, ask.turn, ask.at, ask.dir)
  if (ask.kind === 'danceHalf') return danceHalf(show, run, ask.turn, rand)
  if (ask.kind !== 'danceEnd') return null
  const notes = danceNotes(show, run, rand)
  if (!notes) return null
  const first = notes.indexOf(Math.max(...notes))
  return { notes, text: fillPages(contestTexts(rom).dance[18], { judge: [show.entrants[first].name] }) }
}
