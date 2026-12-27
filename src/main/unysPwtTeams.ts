// Équipes du tournoi mondial : adversaires, lots prêtés, règlement, et combat d'un tour. Tout découle de la graine du
// tirage (PWT.seed) : une partie reprise retrouve les mêmes équipes.
import { Dex } from '@pkmn/dex'
import type { SaveData, StoredMon } from '@shared/mon'
import { itemToUnys } from '@shared/unysItems'
import { MIX, PLAYER, PWT, PWT_COUNTS, PWT_DOWNLOADED, PWT_DRIFTVEIL_FIRST, PWT_ENGINE, PWT_EXPERT, pwtOpponentSeat, pwtRandom, RENTAL } from '@shared/unysPwt'
import { UNYS_CUP } from '@shared/unysRunCup'
import { computeStats } from './dex'
import { gameDex } from './gameData'
import type { PwtData, PwtRule } from './nds/gen5/unysPwtData'
import { readUnysPwt } from './nds/gen5/unysPwtData'
import { gen5LineText, readGen5Text } from './nds/gen5/gen5Text'
import type { NdsRom } from './nds/ndsRom'
import { healedCopy } from './palaceTent'
import { fromSet, readSet, type UnysCupBattle } from './unysCup'

// les types de la 5e génération, dans l'ordre du jeu
export const TYPES = ['Normal', 'Fighting', 'Flying', 'Poison', 'Ground', 'Rock', 'Bug', 'Ghost', 'Steel', 'Fire', 'Water', 'Grass', 'Electric', 'Psychic', 'Ice', 'Dragon', 'Dark']
const AI = 0x87 // vérifié dans la ROM : un participant porte les quatre bits 15, traduits en 7 + 0x80
const SKY_DROP = 'skydrop' // interdite dans les tournois limités et d'experts
const SHOWN = 6 // lots prêtés proposés
const RENTAL_IV = 20
const MIXED_STRONG = 3
const DRIFTVEIL = [4, PWT_DRIFTVEIL_FIRST] // niveau 25 quel que soit le règlement

export interface PwtSetup { tournament: number; style: number; type: number; seed: number; rental: number }
export const setupOf = (vars: Record<number, number>): PwtSetup => ({ tournament: vars[UNYS_CUP.tournament] ?? 0, style: vars[UNYS_CUP.style] ?? 0, type: vars[UNYS_CUP.type] ?? 0, seed: vars[PWT.seed] ?? 0, rental: vars[PWT.rental] ?? 0 })

export function ruleIndex(data: PwtData, tournament: number, style: number): number {
  if (tournament === PWT_DRIFTVEIL_FIRST) return 8
  const kind = data.info[tournament - 1]?.kind
  return (kind === 1 || kind === 2 ? 4 : 0) + style
}
export function pwtRule(data: PwtData, tournament: number, style: number): PwtRule {
  const rule = data.rules[ruleIndex(data, tournament, style)]
  return DRIFTVEIL.includes(tournament) ? { ...rule, level: 25 } : rule
}

/** Ce monstre peut-il entrer, à lui seul ? */
export function pwtAllowed(data: PwtData, s: PwtSetup, m: StoredMon): boolean {
  if (m.egg !== undefined) return false
  const rule = pwtRule(data, s.tournament, s.style)
  const species = Dex.forGen(5).species.get(m.species)
  const held = m.heldItem ? (m.heldItem.startsWith('item:') ? itemToUnys(Number(m.heldItem.slice(5))) : gameDex.items.get(m.heldItem).num) : 0
  if (rule.species(species.num) || (held > 0 && rule.item(held))) return false
  const kind = data.info[s.tournament - 1]?.kind
  if ((kind === 1 || kind === 2) && m.moves.includes(SKY_DROP)) return false
  return s.tournament !== PWT_EXPERT || species.types.includes(TYPES[s.type] as never)
}

/** Deux monstres peuvent-ils être dans la même équipe ? */
export function pwtTogether(data: PwtData, s: PwtSetup, a: StoredMon, b: StoredMon): boolean {
  const rule = pwtRule(data, s.tournament, s.style)
  const num = (m: StoredMon): number => Dex.forGen(5).species.get(m.species).num
  return (rule.sameSpecies || num(a) !== num(b)) && (rule.sameItem || !a.heldItem || a.heldItem !== b.heldItem)
}

/** L'équipe (ou la boîte) permet-elle d'aligner assez de monstres autorisés ? */
export function pwtCanEnter(data: PwtData, s: PwtSetup, party: StoredMon[]): boolean {
  const pool = party.filter((m) => pwtAllowed(data, s, m))
  const want = PWT_COUNTS[s.style]
  const fits = (from: number, team: StoredMon[]): boolean =>
    team.length >= want || pool.slice(from).some((m, i) => team.every((o) => pwtTogether(data, s, o, m)) && fits(from + i + 1, [...team, m]))
  return fits(0, [])
}

/** Tire `count` lots parmi `files`, sans reprendre un objet tenu, ni une espèce quand c'est interdit. */
function draw(data: PwtData, arc: number | null, files: number[], count: number, sameSpecies: boolean, random: (n: number) => number, taken: { species: Set<number>; items: Set<number>; files: Set<number> }): number[] {
  const out: number[] = []
  const free = (file: number): boolean => {
    const b = data.set(arc, file)
    const [species, item] = [b.readUInt16LE(0), b.readUInt16LE(12)]
    return !taken.files.has(file) && (sameSpecies || !taken.species.has(species)) && !(item && taken.items.has(item))
  }
  while (out.length < count) {
    const left = files.filter(free)
    if (!left.length) break
    const file = left[random(left.length)]
    const b = data.set(arc, file)
    taken.files.add(file)
    taken.species.add(b.readUInt16LE(0))
    taken.items.add(b.readUInt16LE(12))
    out.push(file)
  }
  return out
}
const nothing = (species: number[] = []): { species: Set<number>; items: Set<number>; files: Set<number> } => ({ species: new Set(species), items: new Set(), files: new Set() })

const range = ([first, last]: number[]): number[] => Array.from({ length: last - first + 1 }, (_, i) => first + i)

function rentalSets(data: PwtData, s: PwtSetup, iv: number, seed: number, exclude: number[], count: number, prefix: string): StoredMon[] {
  const master = s.tournament === 13 ? 1 : 0
  const random = pwtRandom(seed)
  const taken = nothing(exclude)
  const from = (group: number, n: number): number[] => draw(data, null, range(data.rentals[group][master]), n, false, random, taken)
  const files = s.rental === 2 ? [...from(1, Math.min(MIXED_STRONG, count)), ...from(0, Math.max(0, count - MIXED_STRONG))] : from(s.rental, count)
  const level = pwtRule(data, s.tournament, s.style).level
  return files.flatMap((f, i) => fromSet(readSet(data.set(null, f)), level, iv, i, prefix) ?? [])
}

/** Les six lots prêtés au joueur. */
export const pwtRentals = (data: PwtData, s: PwtSetup): StoredMon[] => rentalSets(data, s, RENTAL_IV, s.seed, [], SHOWN, 'rent')

const dexNum = (m: StoredMon): number => Dex.forGen(5).species.get(m.species).num

/** Équipe d'un adversaire pour un tour ; `mine` : espèces du joueur, écartées des prêts. */
export function pwtFoes(data: PwtData, s: PwtSetup, trainer: number, round: number, mine: StoredMon[] = []): StoredMon[] {
  const entry = data.trainers[trainer]
  if (!entry) return []
  const count = PWT_COUNTS[s.style]
  const seed = s.seed + (round + 1) * 7919 + trainer * 131
  if (RENTAL.includes(s.tournament)) return rentalSets(data, s, entry.iv, seed, mine.map(dexNum), count, 'foe')
  const info = data.info[s.tournament - 1]
  const random = pwtRandom(seed)
  const taken = nothing()
  const same = info.kind === 0
  const fixed = entry.special ? draw(data, info.arc, data.special(info.arc, trainer).slice(0, 1), 1, same, random, taken) : []
  const rest = draw(data, info.arc, data.pool(info.arc, trainer), count - fixed.length, same, random, taken)
  const level = pwtRule(data, s.tournament, s.style).level
  const chosen = [...fixed, ...rest]
  // les dresseurs ordinaires n'ont que quatre lots : à six (trio), on en reprend (supposé)
  const spare = data.pool(info.arc, trainer)
  while (spare.length && chosen.length < count) chosen.push(spare[random(spare.length)])
  return chosen.flatMap((f, i) => fromSet(readSet(data.set(info.arc, f)), level, entry.iv, i, 'foe') ?? [])
}

const leveled = (m: StoredMon, level: number, uid: string): StoredMon => healedCopy({ ...m, level }, uid)

/** L'équipe engagée : places choisies (parmi les lots prêtés ou l'équipe), soignée et au niveau du tournoi. */
export function pwtTeam(data: PwtData, vars: Record<number, number>, party: StoredMon[]): StoredMon[] {
  const s = setupOf(vars)
  const from = RENTAL.includes(s.tournament) ? pwtRentals(data, s) : party
  const level = pwtRule(data, s.tournament, s.style).level
  return Array.from({ length: PWT_COUNTS[s.style] }, (_, i) => from[(vars[PWT.picks + i] ?? 0) - 1])
    .filter((m): m is StoredMon => !!m && m.egg === undefined)
    .map((m, i) => leveled(m, level, `cup-${i}`))
}

/** Les deux équipes du tour, échanges du Mix faits. */
export function pwtSides(data: PwtData, vars: Record<number, number>, party: StoredMon[]): { team: StoredMon[]; foes: StoredMon[]; trainer: number } | null {
  const s = setupOf(vars)
  const round = (vars[UNYS_CUP.round] ?? 0) - 2
  const seats = Array.from({ length: 8 }, (_, i) => vars[PWT.seats + i] ?? 0)
  if (round < 0 || round > 2 || !seats.includes(PLAYER)) return null
  const trainer = seats[pwtOpponentSeat(seats, vars[PWT.results] ?? 0, round)]
  const team = pwtTeam(data, vars, party)
  const foes = pwtFoes(data, s, trainer, round, team)
  return { team, foes, trainer }
}

export function pwtSwapped(data: PwtData, vars: Record<number, number>, party: StoredMon[]): { team: StoredMon[]; foes: StoredMon[]; trainer: number } | null {
  const sides = pwtSides(data, vars, party)
  if (!sides || !MIX.includes(setupOf(vars).tournament)) return sides
  for (const k of [0, 1]) {
    const [mine, theirs] = [(vars[PWT.swaps + k] ?? 0) - 1, (vars[PWT.swaps + 2 + k] ?? 0) - 1]
    const [a, b] = [sides.team[mine], sides.foes[theirs]]
    if (a && b) [sides.team[mine], sides.foes[theirs]] = [{ ...b, uid: a.uid }, { ...a, uid: b.uid }]
  }
  return sides
}

/** Nom ou classe d'un participant (une ligne par dresseur). */
export function pwtText(rom: NdsRom, bank: number, line: number): string {
  const l = readGen5Text(rom.narc('a/0/0/2')![bank])[line]
  return l ? gen5LineText(l).trim() : ''
}

let lastLeft = 0
/** Monstres encore debout à la fin du dernier combat (les PCo des tournois des Maîtres et du Monde en dépendent). */
export const pwtLeft = (): number => lastLeft

/** Combat d'un tour d'un tournoi ouvert (pas celui de l'histoire) ; null : ce n'en est pas un. */
export function pwtBattle(rom: NdsRom, save: SaveData, engineId: number, engineBase: number): UnysCupBattle | null {
  const data = readUnysPwt(rom)
  const vars = save.story.vars
  const sides = data && pwtSwapped(data, vars, save.party)
  if (!data || !sides) return null
  const entry = data.trainers[sides.trainer]
  if (!entry || engineId !== engineBase + PWT_ENGINE + entry.cls || !sides.team.length || !sides.foes.length) return null
  const { style, tournament } = setupOf(vars)
  if (tournament === PWT_DOWNLOADED) return null
  const foes = sides.foes.map((m) => ({ ...m, currentHp: computeStats(m)?.hp ?? m.currentHp }))
  return {
    setup: {
      name: pwtText(rom, data.banks.names, sides.trainer), clsName: pwtText(rom, data.banks.classes, sides.trainer), foes, prize: 0, ai: AI, cls: entry.cls, items: [],
      double: style === 1,
      ...(style >= 2 ? { shape: style === 2 ? ('triple' as const) : ('rotation' as const) } : {})
    },
    team: sides.team.map((m) => ({ ...m, currentHp: computeStats(m)?.hp ?? m.currentHp })),
    end: (_result, party) => void (lastLeft = (party ?? []).filter((m) => m.hp > 0).length)
  }
}
