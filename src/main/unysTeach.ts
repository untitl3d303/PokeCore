// Maîtres des capacités d'Unys, côté partie : qui peut apprendre quoi (drapeaux des fiches d'espèces de la ROM), attaques
// à retrouver, Puissance Cachée, CT possédées.
import type { SaveData, StoredMon } from '@shared/mon'
import { ASK } from '@shared/unysAsk'
import { isUnysTm, itemFromUnys, itemToUnys } from '@shared/unysItems'
import { itemKey } from './storyOps'
import { gameDex } from './gameData'
import { relearnInfo } from './moveRelearner'
import { gen5Machine } from './nds/gen5/gen5Items'
import type { NdsRom } from './nds/ndsRom'

const PERSONAL = 'a/0/1/6'
const FREE = 0x38 // mot de drapeaux des maîtres gratuits ; un mot par maître à Tessons ensuite
const [OK, NOBODY, COLD, KNOWN] = [0, 1, 2, 3]
const LOVE = 255
const NO_POWER = 17
const FIRST_TM = 328
const TMS = 95
/** Attaques des maîtres gratuits, dans l'ordre des drapeaux : aires, attaques ultimes, météores (vérifié sur les espèces). */
const FREE_MOVES = [520, 519, 518, 338, 307, 308, 434]
/** Maître (numéro du script) -> ses attaques. */
const TUTORS = [[6], [3, 4, 5], [0, 1, 2]]
const HIDDEN_POWER = 237

const alive = (m: StoredMon | undefined): m is StoredMon => !!m && m.egg === undefined
const flags = (rom: NdsRom, m: StoredMon, at: number): number => rom.narc(PERSONAL)[gameDex.species.get(m.species).num]?.readUInt32LE(at) ?? 0
const moveOf = (rom: NdsRom, m: StoredMon, tutor: number): number => FREE_MOVES[TUTORS[tutor]?.find((b) => (flags(rom, m, FREE) >>> b) & 1) ?? -1] ?? 0
const knows = (m: StoredMon, move: number): boolean => m.moves.some((k) => gameDex.moves.get(k).num === move)

function check(rom: NdsRom, m: StoredMon | undefined, tutor: number): number {
  const move = alive(m) ? moveOf(rom, m, tutor) : 0
  if (!alive(m) || !move) return NOBODY
  return knows(m, move) ? KNOWN : (m.friendship ?? 70) < LOVE ? COLD : OK
}

/** Types 1 à 16, sans le normal, selon la parité des valeurs individuelles. */
export function hiddenPowerType(m: StoredMon): number {
  const bits = [m.ivs.hp, m.ivs.atk, m.ivs.def, m.ivs.spe, m.ivs.spa, m.ivs.spd].reduce((n, v, i) => n + (v & 1) * 2 ** i, 0)
  return Math.floor((bits * 15) / 63) + 1
}

/** Les types dans l'ordre de la ROM. */
const TYPES = ['Normal', 'Fighting', 'Flying', 'Poison', 'Ground', 'Rock', 'Bug', 'Ghost', 'Steel', 'Fire', 'Water', 'Grass', 'Electric', 'Psychic', 'Ice', 'Dragon', 'Dark']

/** null : la question n'est pas de ce sujet. */
export async function unysTeach([kind, x, y, z]: number[], save: SaveData, rom: () => Promise<NdsRom | null>): Promise<number | null> {
  if (kind < ASK.tutor || kind > ASK.anyMachine) return null
  const party = save.party
  const from = await rom()
  if (!from) return 0
  switch (kind) {
    case ASK.tutor: {
      const got = party.filter(alive).map((m) => (moveOf(from, m, x) ? ((m.friendship ?? 70) < LOVE ? COLD : OK) : NOBODY))
      return got.includes(OK) ? OK : got.includes(COLD) ? COLD : NOBODY
    }
    case ASK.tutorMon: return check(from, party[y], x)
    case ASK.tutorMove: return alive(party[y]) ? moveOf(from, party[y], x) : 0
    case ASK.paid: return alive(party[z]) ? (flags(from, party[z], FREE + 4 + 4 * x) >>> y) & 1 : 0
    case ASK.forgotten: return (await relearnInfo(x))?.moves.length ? 1 : 0
    case ASK.hiddenPower: {
      const m = party[x]
      if (!alive(m)) return NO_POWER
      const learns = (await gameDex.learnsets.get(m.species)).learnset
      const able = !learns || Object.keys(learns).some((k) => gameDex.moves.get(k).num === HIDDEN_POWER)
      return able ? hiddenPowerType(m) : NO_POWER
    }
    case ASK.type: {
      const own = party[x] ? gameDex.species.get(party[x].species).types : []
      return Math.max(0, TYPES.indexOf(own[y] ?? own[0] ?? ''))
    }
    case ASK.machines: // CT seulement : les CS ne comptent pas
      return Array.from({ length: TMS }, (_, i) => save.items[itemKey(itemFromUnys(tmItem(i)))] ?? 0).filter((n) => n > 0).length
    case ASK.anyMachine: {
      const own = Object.entries(save.items).filter(([, n]) => n > 0).map(([k]) => Number(k.replace(/\D/g, ''))).filter(isUnysTm)
      return own.length ? gen5Machine(from, itemToUnys(own[Math.floor(Math.random() * own.length)]))?.move ?? 0 : 0
    }
  }
  return 0
}

// CT01 à CT92 se suivent, CT93 à CT95 sont à part
const tmItem = (i: number): number => (i < 92 ? FIRST_TM + i : 618 + i - 92)
