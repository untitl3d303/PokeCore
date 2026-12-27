// Arbre Creux, côté partie : ce que les scripts demandent (tiré de la graine et des tables de la ROM) et les dresseurs
// de l'arbre (a/2/6/2, lots a/2/6/1, noms a/0/0/2).
import { countBadges } from '@shared/coop/levelCap'
import type { SaveData } from '@shared/mon'
import { PWT_ENGINE, pwtRandom } from '@shared/unysPwt'
import { UNYS_TRAINER } from '@shared/unysFlags'
import { areaOf, beatenBit, beatenCount, belowGoal, currentTree, firstFloor, GOAL, people, slotOf, TREE, TREE_ASK, TREE_VARS, treeVars } from '@shared/unysTree'
import { computeStats } from './dex'
import { gen5LineText, readGen5Text } from './nds/gen5/gen5Text'
import { readGen5Trainers } from './nds/gen5/gen5Trainers'
import { TREE_TRAINERS, treeFoe, treeLook } from './nds/gen5/unysTreeFoes'
import { readUnysTree, type TreeData } from './nds/gen5/unysTreeData'
import type { NdsRom } from './nds/ndsRom'
import { overlayCount, readOverlay } from './nds/ndsOverlay'
import { loadSave, writeSave } from './saveStore'
import { fromSet, readSet } from './unysCup'
import { unysRom } from './unysData'
import type { TrainerSetup } from './trainerBattle'

const SETS = 'a/2/6/1'
const AI = 0x87
const TEAM = 2
const FIRST_ACTOR = 176

const banks = new WeakMap<NdsRom, string[]>()

// Gain d'un dresseur de l'arbre : le jeu lit la fiche d'installation de a/0/9/1 (660 ; 661 pour les dresseurs 620 à 639),
// octet 17 = argent de base. Vérifié sur la ROM FR (10 et 50).
const TRDATA = 'a/0/9/1'
export const treeMoney = (rom: NdsRom, id: number): number => rom.narc(TRDATA)?.[id >= 620 && id < 640 ? 661 : 660]?.[17] ?? 0

// Argent perdu à une défaite de dresseur : niveau le plus haut x 4 x multiplicateur selon les badges (table d'un overlay)
const LOSS = Buffer.from([2, 4, 6, 9, 12, 16, 20, 25, 30])
export function lossTable(rom: NdsRom): number[] | null {
  for (let i = 0; i < overlayCount(rom); i++) if (readOverlay(rom, i).includes(LOSS)) return [...LOSS]
  return null
}

/** Défaite dans l'arbre : comme un combat de dresseur ordinaire, la ROM retire de l'argent (rien d'autre n'est rendu). */
export async function unysTreeLoss(): Promise<void> {
  const rom = await unysRom()
  const table = rom && lossTable(rom)
  if (!table) return
  const save = await loadSave()
  const top = save.party.reduce((m, p) => (p.egg === undefined ? Math.max(m, p.level) : m), 1)
  const badges = countBadges((f) => save.story.flags.includes(f), save.region)
  save.money -= Math.min(save.money, top * 4 * table[Math.min(badges, table.length - 1)])
  await writeSave(save)
}

/** Banque des noms : une ligne par dresseur de l'arbre. */
export function treeName(rom: NdsRom, id: number): string {
  let names = banks.get(rom)
  if (!names) {
    const count = (rom.narc(TREE_TRAINERS)?.length ?? 1) - 1
    const bank = rom.narc('a/0/0/2')!.map((f) => readGen5Text(f)).find((t) => t.length === count)
    banks.set(rom, (names = (bank ?? []).map((t) => gen5LineText(t).trim())))
  }
  return names[id] ?? ''
}

/** Deux monstres d'espèces différentes, au niveau tiré dans la tranche du secteur, IV nuls. */
export function treeSetup(rom: NdsRom, data: TreeData, id: number, area: number, seed: number): TrainerSetup | null {
  const entry = treeFoe(rom, id)
  const sets = rom.narc(SETS)
  if (!entry || !sets) return null
  const random = pwtRandom(seed + 1)
  const [min, max] = data.levels[area]
  const level = min + random(max - min + 1)
  const left = [...entry.sets]
  const species = new Set<number>()
  const foes: TrainerSetup['foes'] = []
  while (foes.length < TEAM && left.length) {
    const set = readSet(sets[left.splice(random(left.length), 1)[0]])
    const mon = species.has(set.species) ? null : fromSet(set, level, 0, foes.length, 'foe')
    if (!mon) continue
    species.add(set.species)
    foes.push({ ...mon, currentHp: computeStats(mon)?.hp ?? mon.currentHp })
  }
  return { name: treeName(rom, id), clsName: readGen5Trainers(rom).classes[entry.cls] ?? '', cls: entry.cls, prize: treeMoney(rom, id) * 4 * (foes.at(-1)?.level ?? 0), ai: AI, items: [], double: false, foes }
}

/** Combat de l'arbre en cours ; null : ce n'en est pas un. */
export function treeBattle(rom: NdsRom, save: SaveData, engineId: number): TrainerSetup | null {
  const slot = (save.story.vars[TREE.fighting] ?? 0) - 1
  const data = slot < 0 || engineId < UNYS_TRAINER + PWT_ENGINE ? null : readUnysTree(rom)
  if (!data) return null
  const { dungeon, area, floor } = currentTree(data, save.story.vars)
  const setup = treeSetup(rom, data, dungeon.trainers[floor][slot], area, dungeon.battleSeeds[floor][slot])
  return setup && engineId === UNYS_TRAINER + PWT_ENGINE + setup.cls ? setup : null
}

export async function unysTreeFoe(engineId: number): Promise<TrainerSetup | null> {
  const rom = await unysRom()
  return rom && treeBattle(rom, await loadSave(), engineId)
}

/** Sens d'une salle vue de la cible : 0 sud, 1 nord (ou même case), 2 est, 3 ouest, 4 à 7 les diagonales. */
export function sideOf(room: number, target: number): number {
  const [x, y, tx, ty] = [room % 4, Math.floor(room / 4), target % 4, Math.floor(target / 4)]
  if (x === tx) return y <= ty ? 1 : 0
  if (y === ty) return x < tx ? 3 : 2
  if (y > ty) return x < tx ? 5 : 4
  return x < tx ? 7 : 6
}
// Ligne de l'indice selon le sens (rang dans sideOf) : vers la cible, vers l'aide, vers la sortie
const TO_TARGET = [0xc0, 0xc8, 0xd8, 0xd0, 0xf0, 0xe0, 0xf8, 0xe8]
const TO_SPECIAL = [0x158, 0x160, 0x170, 0x168, 0x188, 0x178, 0x190, 0x180]
const TO_GOAL = [0x210, 0x218, 0x228, 0x220, 0x240, 0x230, 0x248, 0x238]
const [PLAIN, NOTHING, BEFORE, AFTER] = [0x150, 0x1e0, 0x1ec, 0x1f6]

/**
 * Ce que dit un dresseur vaincu : la ligne du texte du lieu. Son apparence donne la sorte d'indice et sa voix ;
 * la cible a la sienne (la sortie).
 */
export function treeLine(data: TreeData, vars: Record<number, number>, slot: number, look: number, female: (trainer: number) => boolean): number {
  const { dungeon, area, floor, room } = currentTree(data, vars)
  const { target } = dungeon
  const voice = data.looks.find((l) => l.obj === look)?.npc ?? 0
  const isTarget = target.floor === floor && target.slot === slot
  const kind = isTarget ? 7 : data.looks.find((l) => l.obj === look)?.line ?? 0
  const done = beatenBit(vars, target.floor, target.slot)
  const goalFloor = Math.max(0, dungeon.floors.findIndex((f) => f.some((r) => r.kind === GOAL)))
  const goalRoom = dungeon.floors[goalFloor].findIndex((r) => r.kind === GOAL)
  const rooms = dungeon.floors[target.floor]
  const line = (): number => {
    if (kind === 5) return room === dungeon.specialRoom[floor] ? NOTHING : TO_SPECIAL[sideOf(room, dungeon.specialRoom[floor])]
    if (kind === 6) return PLAIN
    if (kind === 7) {
      if (data.floorCounts[area] > 1) return floor !== goalFloor ? 0x200 : 0x208
      return floor === goalFloor ? TO_GOAL[sideOf(room, goalRoom)] : 0x1d8
    }
    if (done) return NOTHING
    switch (kind) {
      case 0: return target.floor !== floor || room === target.room ? NOTHING : TO_TARGET[sideOf(room, target.room)]
      case 1: return floor < target.floor ? 0xa8 : floor > target.floor ? 0xa0 : 0xb0
      case 2: return [NOTHING, 0x100, 0x108, 0x110, 0x118][people(data, rooms[target.room].type)] ?? NOTHING
      case 3: return female(dungeon.trainers[target.floor][target.slot]) ? 0x128 : 0x120
      case 4: {
        const template = data.templates[rooms[target.room].type]
        const k = template?.npcs.findIndex((_, i) => slotOf(data, rooms, target.room, i) === target.slot) ?? -1
        return k < 0 ? NOTHING : data.npcs[template.npcs[k].npc].script
      }
    }
    return NOTHING
  }
  return line() + voice
}

export async function unysTreeAsk(a: number[], save: SaveData): Promise<number> {
  const [ask, ...rest] = a
  const vars = treeVars(rest.slice(0, TREE_VARS))
  const [x = 0, y = 0] = rest.slice(TREE_VARS)
  if (ask === TREE_ASK.money) return save.money
  const start = (vars[TREE.moneyLo] ?? 0) + (vars[TREE.moneyHi] ?? 0) * 0x10000
  if (ask === TREE_ASK.earned) return save.money > start ? 1 : 0
  if (ask === TREE_ASK.take) {
    const taken = Math.max(0, save.money - start)
    save.money -= taken
    if (taken) await writeSave(save)
    return taken
  }
  const rom = await unysRom()
  const data = rom && readUnysTree(rom)
  if (!rom || !data) return 0
  const { dungeon, area, floor, room } = currentTree(data, vars)
  const rooms = dungeon.floors[floor]
  const trainer = (slot: number): number => dungeon.trainers[floor][slot] ?? 0
  const look = (slot: number): number => treeLook(rom, treeFoe(rom, trainer(slot))?.cls ?? 0)
  switch (ask) {
    case TREE_ASK.kind: return rooms[x].kind
    case TREE_ASK.trainer: return trainer(x)
    case TREE_ASK.cls: return treeFoe(rom, (x << 16 >> 16) < 0 || x === 0xffffffff ? y : trainer(x))?.cls ?? 0
    case TREE_ASK.target: return dungeon.target.floor === floor && dungeon.target.slot === x ? 1 : 0
    case TREE_ASK.won: return beatenBit(vars, floor, x) ? 1 : 0
    case TREE_ASK.goalFloor: return Math.max(0, dungeon.floors.findIndex((f) => f.some((r) => r.kind === GOAL))) + firstFloor(data, area) + 1
    case TREE_ASK.roomPeople: return people(data, dungeon.floors[dungeon.target.floor][dungeon.target.room].type)
    case TREE_ASK.special: return Math.max(0, dungeon.specials.indexOf(x))
    case TREE_ASK.line: {
      const sexes = readGen5Trainers(rom).female ?? []
      return treeLine(data, vars, x, look(x), (t) => !!sexes[treeFoe(rom, t)?.cls ?? 0])
    }
    case TREE_ASK.speaker: { // sans second paramètre : l'apparence ; 1 : phrase d'avant le combat, 2 : d'après
      if (!y) return look(x)
      return (y === 1 ? BEFORE : AFTER) + (data.looks.find((l) => l.obj === look(x))?.npc ?? 0)
    }
    case TREE_ASK.info: {
      const n = y
      switch (x) {
        case 0: return firstFloor(data, n)
        case 1: return data.floorCounts[n] ?? 0
        case 2: return room
        case 3: return dungeon.floors.reduce((s, f) => s + f.reduce((t, r) => t + people(data, r.type), 0), 0)
        case 4: return beatenCount(vars)
        case 5: return belowGoal(rooms, room) ? 1 : 0
        case 6: return floor
        case 9: return dungeon.reward.item
        case 10: return dungeon.reward.count
        case 11: return vars[TREE.progress] ? 0 : 1
        case 20: return areaOf(data, vars[TREE.floor] ?? 0)
        case 22: return data.bosses[area].trainer
        case 23: return data.bosses[area].value
      }
    }
  }
  return 0
}
