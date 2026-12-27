// Équipes du Métro de Combat : choix autorisés, dresseurs tirés, lots, partenaire, et le combat d'une rame.
import { Dex } from '@pkmn/dex'
import type { SaveData, StoredMon } from '@shared/mon'
import { itemToUnys } from '@shared/unysItems'
import { PWT_ENGINE, pwtRandom } from '@shared/unysPwt'
import { isDouble, isMulti, members, PARTNERS_FROM_END, ROUNDS, SUB, subBoss, subIv, subRange } from '@shared/unysSubway'
import { computeStats } from './dex'
import { gameDex } from './gameData'
import { gen5LineText, readGen5Text } from './nds/gen5/gen5Text'
import { readGen5Trainers } from './nds/gen5/gen5Trainers'
import type { PwtRule } from './nds/gen5/unysPwtData'
import { readUnysSubway, type SubwayData } from './nds/gen5/unysSubwayData'
import type { NdsRom } from './nds/ndsRom'
import { healedCopy } from './palaceTent'
import { setUnysAllyClass, type UnysAlly } from './unysAlly'
import { fromSet, readSet, type UnysCupBattle } from './unysCup'
import type { TrainerSetup } from './trainerBattle'

const AI = 0x87 // les quatre comportements donnés par le code aux dresseurs du métro
const LEVEL = 50
const ITEM_TRIES = 50
const PARTNER_GROUP = 3 // trois partenaires pour une héroïne, puis trois pour un héros

const ruleIndex = (mode: number): number => (isMulti(mode) ? 2 : isDouble(mode) ? 1 : 0)
export const subRule = (data: SubwayData, mode: number): PwtRule => data.rules[ruleIndex(mode)]
export const subRegulation = (data: SubwayData, mode: number): number => data.ruleFirst + ruleIndex(mode)
const num = (m: StoredMon): number => Dex.forGen(5).species.get(m.species).num
const held = (m: StoredMon): number => (m.heldItem ? (m.heldItem.startsWith('item:') ? itemToUnys(Number(m.heldItem.slice(5))) : gameDex.items.get(m.heldItem).num) : 0)

export function subAllowed(data: SubwayData, mode: number, m: StoredMon): boolean {
  const rule = subRule(data, mode)
  return m.egg === undefined && !rule.species(num(m)) && !(held(m) > 0 && rule.item(held(m)))
}
export const subTogether = (data: SubwayData, mode: number, a: StoredMon, b: StoredMon): boolean =>
  (subRule(data, mode).sameSpecies || num(a) !== num(b)) && (subRule(data, mode).sameItem || !held(a) || held(a) !== held(b))

export function subCanEnter(data: SubwayData, mode: number, party: StoredMon[]): boolean {
  const pool = party.filter((m) => subAllowed(data, mode, m))
  const fits = (from: number, team: StoredMon[]): boolean =>
    team.length >= members(mode) || pool.slice(from).some((m, i) => team.every((o) => subTogether(data, mode, o, m)) && fits(from + i + 1, [...team, m]))
  return fits(0, [])
}

/** Dresseur d'une rame : le chef à la septième de la dernière série, sinon tiré dans la tranche, sans doublon. */
export function subDraw(data: SubwayData, mode: number, stage: number, index: number, side: number, seed: number, drawn: number[]): number {
  const boss = subBoss(data.trainers.length, mode, stage, index, side)
  if (boss !== null) return boss
  const [from, to] = subRange(data.ranges, mode, stage, index)
  const random = pwtRandom(seed + stage * 7919 + index * 131 + side * 977)
  const free = Array.from({ length: to - from + 1 }, (_, i) => from + i).filter((t) => !drawn.includes(t) && t < data.trainers.length - PARTNERS_FROM_END)
  return free[random(free.length)]
}

/** Lots d'un dresseur : jamais deux fois la même espèce ni le même objet, ni ceux à écarter. */
export function subSets(data: SubwayData, trainer: number, count: number, seed: number, exclude: StoredMon[] = [], prefix = 'foe'): StoredMon[] {
  const entry = data.trainers[trainer]
  if (!entry) return []
  const random = pwtRandom(seed)
  const species = new Set(exclude.map(num))
  const items = new Set(exclude.map(held).filter((n) => n > 0))
  const left = [...entry.sets]
  const out: StoredMon[] = []
  let refused = 0
  while (out.length < count && left.length) {
    const [file] = left.splice(random(left.length), 1)
    const set = readSet(data.set(file))
    if (species.has(set.species)) continue
    if (set.item && items.has(set.item) && refused++ < ITEM_TRIES) {
      left.push(file)
      continue
    }
    const mon = fromSet(set, LEVEL, subIv(trainer), out.length, prefix)
    if (!mon) continue
    species.add(set.species)
    items.add(set.item)
    out.push(mon)
  }
  return out
}

export const subPartner = (data: SubwayData, girl: boolean, index: number): number => data.trainers.length - PARTNERS_FROM_END + (girl ? 0 : PARTNER_GROUP) + index

const full = (m: StoredMon): StoredMon => ({ ...m, currentHp: computeStats(m)?.hp ?? m.currentHp })

/** L'équipe engagée : places choisies, soignée, au niveau 50. */
export const subTeam = (vars: Record<number, number>, party: StoredMon[]): StoredMon[] =>
  Array.from({ length: members(vars[SUB.mode] ?? 0) }, (_, i) => party[(vars[SUB.slots + i] ?? 0) - 1])
    .filter((m): m is StoredMon => !!m && m.egg === undefined)
    .map((m, i) => full(healedCopy({ ...m, level: LEVEL }, `cup-${i}`)))

export function subText(rom: NdsRom, bank: number, line: number): string {
  const l = readGen5Text(rom.narc('a/0/0/2')![bank])[line]
  return l ? gen5LineText(l).trim() : ''
}

export type SubwayBattle = UnysCupBattle & { multi?: { b: TrainerSetup; partner: UnysAlly } }

/** Combat de la rame en cours ; null : ce n'est pas celui-là. */
export function subwayBattle(rom: NdsRom, save: SaveData, engineId: number, engineBase: number, girl: boolean): SubwayBattle | null {
  const data = readUnysSubway(rom)
  const vars = save.story.vars
  if (!data || !vars[SUB.fighting]) return null
  const mode = vars[SUB.mode] ?? 0
  const multi = isMulti(mode)
  const round = Math.min(ROUNDS - 1, vars[SUB.round] ?? 0)
  const seed = (vars[SUB.seed] ?? 0) + (vars[SUB.stage + mode] ?? 0) * 7919 + round * 131
  const count = members(mode)
  const team = subTeam(vars, save.party)
  const classes = readGen5Trainers(rom).classes
  const setup = (trainer: number, side: number, exclude: StoredMon[]): TrainerSetup => {
    const cls = data.trainers[trainer].cls
    return {
      name: subText(rom, data.banks.names, trainer), clsName: classes[cls] ?? '', cls, prize: 0, ai: AI, items: [], double: isDouble(mode),
      foes: subSets(data, trainer, count, seed + side * 977 + 1, exclude, side ? 'foeB' : 'foe').map(full)
    }
  }
  const first = vars[SUB.trainers + (multi ? round * 2 : round)] ?? 0
  const a = setup(first, 0, [])
  if (engineId !== engineBase + PWT_ENGINE + a.cls || !team.length || !a.foes.length) return null
  const out: SubwayBattle = { setup: a, team, end: () => {} }
  if (multi) {
    const who = subPartner(data, girl, vars[SUB.partner] ?? 0)
    const mons = subSets(data, who, count, (vars[SUB.partnerSeed] ?? 0) + 1, team, 'ally').map(full)
    const name = subText(rom, data.banks.names, who)
    setUnysAllyClass(data.trainers[who].cls)
    out.multi = { b: setup(vars[SUB.trainers + round * 2 + 1] ?? 0, 1, a.foes), partner: { name, mons, intro: `${name} !` } }
  }
  return out
}
