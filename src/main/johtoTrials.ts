// Maison des Dresseurs de Jadielle : le combat contre l'équipe écrite dans le jeu. L'équipe du joueur n'y monte que
// jusqu'au niveau 50 (des copies : ni expérience, ni argent, rien ne change après le combat).
import { emptyStats, type SaveData, type StatId, type StoredMon } from '@shared/mon'
import { expForLevel } from '@shared/exp'
import { SINNOH_TRAINER } from '@shared/sinnohFlags'
import { dsTowerFoeNumber } from '@shared/sinnohFrontier'
import { itemFromDs } from '@shared/sinnohItems'
import { computeStats, createMon } from './dex'
import { gameDex } from './gameData'
import { readGen4Text } from './nds/gen4/gen4Text'
import { trainerClassNames } from './nds/gen4/gen4Trainers'
import { isHgss } from './nds/hgss/hgssRom'
import { findHouseTeam, type HouseMon } from './nds/hgss/johtoHouseRom'
import type { NdsRom } from './nds/ndsRom'
import { canFight } from './nuzlocke'
import { loadSave } from './saveStore'
import { platinumRom } from './sinnohData'
import type { TrainerSetup } from './trainerBattle'
import { NATURES } from './sinnohFrontierTeam'
import { heldFromDs } from './sinnohTrainers'
import { dsMoveId } from './source/sinnohLearn'
import { speciesId } from './trainerBattle'

const LEVEL = 50
const CLASS = 24 // Topdresseur (supposé : apparence du dresseur par défaut)
const NAME_LINE = 3 // nom du dresseur dans la banque de textes du script (supposé)
const STATS: StatId[] = ['hp', 'atk', 'def', 'spe', 'spa', 'spd']

let armed: { bank: number } | null = null
interface HouseBattle { setup: TrainerSetup; team: StoredMon[]; end: (result: string) => void }
let pending: HouseBattle | null = null

function foe(m: HouseMon, i: number): StoredMon | null {
  const sid = speciesId(m.species)
  if (!sid) return null
  const moves = m.moves.map(dsMoveId).filter((x): x is string => x !== null)
  const level = Math.min(LEVEL, m.level)
  const mon = createMon(sid, level, { nature: NATURES[m.pid % 25], moves })
  if (!mon) return null
  mon.ability = gameDex.abilities.all().find((a) => a.num === m.ability)?.name ?? mon.ability
  mon.ivs = emptyStats(0)
  mon.evs = emptyStats(0)
  STATS.forEach((s, k) => {
    mon.ivs[s] = m.ivs[k]
    mon.evs[s] = m.evs[k]
  })
  const ratio = gameDex.species.get(sid).genderRatio
  if (mon.gender !== 'N') mon.gender = (m.pid & 0xff) < Math.round(ratio.F * 254) ? 'F' : 'M'
  mon.shiny = false
  delete mon.shinyOdds
  mon.friendship = m.friendship
  mon.uid = `foe-${i}`
  if (m.item > 0) mon.heldItem = heldFromDs(m.item) ?? `item:${itemFromDs(m.item)}`
  mon.currentHp = computeStats(mon)?.hp ?? 1
  return mon
}

/** Copies de l'équipe : au-dessus de 50, ramenées à 50 ; blessures, statuts et PP gardés. */
export function houseCopies(party: StoredMon[], rate: (species: string) => number | undefined = () => 0): StoredMon[] {
  return party.filter((m) => canFight(m)).map((real, i) => {
    const m = structuredClone(real)
    m.uid = `house-${i}`
    if (m.level > LEVEL) {
      const before = computeStats(m)?.hp ?? m.currentHp
      const hurt = Math.max(0, before - m.currentHp)
      m.level = LEVEL
      m.exp = expForLevel(rate(m.species) ?? 0, LEVEL)
      const after = computeStats(m)?.hp ?? m.currentHp
      m.currentHp = m.currentHp > 0 ? Math.max(1, after - hurt) : 0
    }
    return m
  })
}

async function hgss(): Promise<NdsRom | null> {
  const rom = await platinumRom()
  return rom && isHgss(rom) ? rom : null
}

/** a = [0, banque du script] : préparer le combat, rend le numéro de dresseur (0 : impossible) ; [1] : ranger. */
export async function johtoTrialsService(op: string, a: number[], save: SaveData): Promise<number | undefined> {
  if (op !== 'johtohouse') return undefined
  armed = null
  pending = null
  if (a[0] !== 0) return 1
  const rom = await hgss()
  if (!rom || !findHouseTeam(rom) || !save.party.some((m) => canFight(m) && m.currentHp > 0)) return 0
  armed = { bank: a[1] }
  return dsTowerFoeNumber(CLASS)
}

/** Appelé au démarrage d'un combat de dresseur ; null : ce n'est pas celui de la Maison des Dresseurs. */
export async function johtoHouseBattle(id: number, rate?: (species: string) => number | undefined): Promise<HouseBattle | null> {
  if (!armed || id !== SINNOH_TRAINER + dsTowerFoeNumber(CLASS)) return null
  if (pending) return pending
  const rom = await hgss()
  const sheet = rom && findHouseTeam(rom)
  if (!rom || !sheet) return null
  const save = await loadSave()
  const foes = sheet.map(foe).filter((m): m is StoredMon => m !== null)
  const team = houseCopies(save.party, rate)
  if (!foes.length || !team.length) return null
  const bank = rom.narc('msgdata/pl_msg.narc')[armed.bank]
  const name = (bank && readGen4Text(bank)[NAME_LINE]) || ''
  pending = {
    setup: { name, foes, prize: 0, ai: 7, cls: CLASS, clsName: trainerClassNames(rom)[CLASS], items: [], double: false },
    team,
    end: () => {
      armed = null
      pending = null
    }
  }
  return pending
}
