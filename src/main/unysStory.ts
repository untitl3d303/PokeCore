// Scripts d'Unys, côté partie : réponses aux questions posées par shared/unysRunPlay (équipe, Dex, fiches d'objets) et soin.
import { anvilleTrain } from './nds/gen5/unysPassengers'
import type { StoredMon, SaveData } from '@shared/mon'
import { ASK, PARAM, UNYS_ASK, UNYS_HEAL, UNYS_REMAP, UNYS_NAME } from '@shared/unysAsk'
import { UNYS_MATRIX } from '@shared/unysFlags'
import { PWT_ASK, UNYS_PWT } from '@shared/unysPwt'
import { TRIAL_ASK, UNYS_TRIAL } from '@shared/unysTrial'
import { unysTrialAsk } from './unysTrialHost'
import { unysPwtAsk } from './unysPwtHost'
import { UNYS_SUB } from '@shared/unysSubway'
import { UNYS_TREE } from '@shared/unysTree'
import { unysTreeAsk } from './unysTreeHost'
import { unysSubwayAsk } from './unysSubwayHost'
import { computeStats } from './dex'
import { setUnysAlly } from './unysAlly'
import { gameDex } from './gameData'
import { healParty } from './heal'
import { gen5Machine, readGen5Items } from './nds/gen5/gen5Items'
import { writeSave } from './saveStore'
import { unysGift } from './unysGift'
import { setUnysWild } from './unysStatic'
import { unysTeach } from './unysTeach'
import { unysTradeAsk, unysTradeOp } from './unysTrade'
import { unysServiceAsk, unysServiceOp } from './unysServices'
import { formSpecies, NATURES } from './sinnohFoeMon'
import { speciesId } from './trainerBattle'
import { gymName, keepGymTeam, unysCheckAsk } from './unysChecks'
import { itemToUnys } from '@shared/unysItems'
import { unysRom } from './unysData'
import { gen5DayPart } from './nds/gen5/gen5DayPart'
import { unysSeason } from '@shared/unysSeason'

const EGG_SPECIES = 650 // numéro que le jeu rend pour un œuf
const NOBODY = 6

const num = (m: StoredMon | undefined): number => (!m ? 0 : m.egg !== undefined ? EGG_SPECIES : gameDex.species.get(m.species).num)
const hatched = (m: StoredMon | undefined): m is StoredMon => !!m && m.egg === undefined
const knows = (m: StoredMon, move: number): boolean => m.moves.some((k) => gameDex.moves.get(k).num === move)

const STAT_PARAMS = new Set<number>([PARAM.item, PARAM.happiness, PARAM.sex, PARAM.form, PARAM.nature, PARAM.hp, PARAM.atk, PARAM.spe])

/** Objet tenu (numéro de la ROM), bonheur, sexe, forme, nature, PV restants, attaque, vitesse. */
function statParam(y: number, mon: StoredMon): number {
  if (y === PARAM.item) return mon.heldItem ? itemToUnys(Number(mon.heldItem.replace(/\D/g, ''))) : 0
  if (y === PARAM.happiness) return mon.friendship ?? 70
  if (y === PARAM.sex) return mon.gender === 'M' ? 0 : mon.gender === 'F' ? 1 : 2
  if (y === PARAM.form) return 0
  if (y === PARAM.nature) return Math.max(0, NATURES.indexOf(mon.nature.toLowerCase()))
  if (y === PARAM.hp) return mon.egg !== undefined ? 0 : mon.currentHp
  return computeStats(mon)?.[y === PARAM.atk ? 'atk' : 'spe'] ?? 0
}

async function answer(a: number[], save: SaveData): Promise<number> {
  if (a[0] === ASK.dayPart) {
    const rom = await unysRom()
    const hour = new Date().getHours()
    return (rom && gen5DayPart(rom, unysSeason(), hour)) ?? 1
  }
  const [kind, x, y] = a
  const party = save.party
  const mon = party[x]
  switch (kind) {
    case ASK.species: return num(mon)
    case ASK.anville: return anvilleTrain(new Date().getMonth() + 1, new Date().getDate())
    case ASK.iv: {
      if (!mon) return 0
      const ivs = [mon.ivs.hp, mon.ivs.atk, mon.ivs.def, mon.ivs.spe, mon.ivs.spa, mon.ivs.spd]
      return y === 0 ? ivs.reduce((s, n) => s + n, 0) : y === 1 ? Math.max(...ivs) : ivs[y - 2] ?? 0
    }
    case ASK.form: return 0 // formes : avec les combats
    case ASK.fullHp: return !hatched(mon) || mon.currentHp >= (computeStats(mon)?.hp ?? 0) ? 1 : 0
    case ASK.egg: return mon?.egg !== undefined ? 1 : 0
    case ASK.count:
      return x === 0 ? party.length : x === 1 ? party.filter(hatched).length : x === 2 ? party.filter((m) => hatched(m) && m.currentHp > 0).length : x === 3 ? party.filter((m) => m.egg !== undefined).length : x === 5 ? NOBODY - party.length : 0
    case ASK.moveCount: return mon?.moves.length ?? 0
    case ASK.move: return mon?.moves[y] ? gameDex.moves.get(mon.moves[y]).num : 0
    case ASK.first: return x === 1 || x === 2 ? Math.max(0, party.findIndex((m) => hatched(m) && (x === 1 || m.currentHp > 0))) : 0
    case ASK.owned: return party.filter((m) => hatched(m) && num(m) === x).length
    case ASK.hasMove: return hatched(party[y]) && knows(party[y], x) ? 1 : 0
    case ASK.whoKnows: {
      const at = party.findIndex((m) => hatched(m) && knows(m, x))
      return at < 0 ? NOBODY : at
    }
    case ASK.find: return party.findIndex((m) => hatched(m) && num(m) === x) + 1
    case ASK.dexCount: return (x ? save.dex.caught : save.dex.seen).length
    case ASK.dexHas: return (x ? save.dex.caught : save.dex.seen).includes(y) ? 1 : 0
    case ASK.param: if (mon && STAT_PARAMS.has(y)) return statParam(y, mon)
      if (y === PARAM.metLevel) return mon?.metLevel ?? mon?.level ?? 0
      return y === PARAM.species ? num(mon) : y === PARAM.level ? mon?.level ?? 0 : y === PARAM.ability && mon ? gameDex.abilities.get(mon.ability).num : y === PARAM.nickname ? (mon?.nickname ? 1 : 0) : 0
    case ASK.boxed: return save.pc.boxes.flat().filter((m) => m).length
    case ASK.fullPp: return !mon?.pp || !hatched(mon) ? 1 : 0 // sans compteur : tous pleins
    case ASK.trainerId:
      if (save.trainerId === undefined) {
        save.trainerId = Math.floor(Math.random() * 65536) // tiré une fois, gardé (le même que dans les autres régions)
        await writeSave(save)
      }
      return save.trainerId
    case ASK.happiness: return mon?.friendship ?? 70
    case ASK.pocket: case ASK.machine: {
      const rom = await unysRom()
      if (!rom) return 0
      return kind === ASK.machine ? gen5Machine(rom, x)?.move ?? 0 : readGen5Items(rom).items.find((i) => i.id === x)?.pocket ?? 0
    }
  }
  return (await unysCheckAsk(a, save, unysRom, () => writeSave(save))) ?? (await unysServiceAsk(a, save)) ?? (await unysTradeAsk(a, save, unysRom)) ?? (await unysTeach(a, save, unysRom)) ?? 0
}

/** Forme d'un monstre de l'équipe (numéro de la ROM) ; la forme 0 est celle de base. */
async function setForm(save: SaveData, slot: number, form: number): Promise<number> {
  const mon = save.party[slot]
  if (!mon || mon.egg !== undefined) return 0
  const n = num(mon)
  const id = form ? formSpecies(n, form) : speciesId(n)
  if (!id) return 0
  mon.species = gameDex.species.get(id).id
  mon.currentHp = Math.min(mon.currentHp, computeStats(mon)?.hp ?? mon.currentHp)
  await writeSave(save)
  return 1
}

/** null : la demande n'est pas d'Unys. */
export async function unysStory(op: string, a: number[], save: SaveData): Promise<number | null> {
  if (op === UNYS_ASK) return answer(a, save)
  if (op === UNYS_PWT) {
    const answer = await unysPwtAsk(a, save)
    if (a[0] === PWT_ASK.keep) await writeSave(save)
    return answer
  }
  if (op === UNYS_SUB) return unysSubwayAsk(a, save)
  if (op === UNYS_TRIAL) {
    const answer = await unysTrialAsk(a, save)
    if (a[0] === TRIAL_ASK.keep) await writeSave(save)
    return answer
  }
  if (op === UNYS_TREE) return unysTreeAsk(a, save)
  if (op === 'unysbadgeteam') return (keepGymTeam(save, a[0]), await writeSave(save), 1)
  if (op === UNYS_NAME && a[0] >= 2) return (await gymName(save, a[1], a[0] - 2)).charCodeAt(a[2]) || 0
  if (op === 'unysgift') return unysGift(a)
  if (op === 'unysally') return (setUnysAlly(a[0]), 1) // combat à deux : partenaire du prochain combat
  if (op === 'unyswild') return (setUnysWild({ species: a[0], form: a[1], flags: a[2] }), 1)
  if (op === UNYS_REMAP) save.story.vars[UNYS_MATRIX] = a[0] // la prochaine carte lue en tient compte
  else if (op === UNYS_HEAL) healParty(save)
  else if (op === 'unyssetform') return setForm(save, a[0], a[1])
  else return (await unysServiceOp(op, a, save)) ?? unysTradeOp(op, a, save, unysRom)
  await writeSave(save)
  return 1
}
