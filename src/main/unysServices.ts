// Petits services des habitants d'Unys, côté partie : pension, bonheur, valeurs, formes, rencontre, surnom d'un monstre
// donné. La pension est celle du jeu (main/daycare), questionnée autrement.
import type { SaveData } from '@shared/mon'
import { emptyDaycare, levelAfter, levelsGained, withdrawCost } from '@shared/daycare'
import { ASK, DAY, UNYS_DAY, UNYS_HAPPY, UNYS_IV, UNYS_NAME } from '@shared/unysAsk'
import { compatOf, daycareSpecial } from './daycare'
import { computeStats } from './dex'
import { gameDex } from './gameData'
import { loadGrowth } from './growthStore'
import { loadGameNames } from './frNames'
import { writeSave } from './saveStore'

const IV_PARAM = 70
const IVS = ['hp', 'atk', 'def', 'spe', 'spa', 'spd'] as const
const SEX = { M: 0, F: 1, N: 2 } as const
const NIDORAN = [29, 32]

async function day(what: number, at: number, save: SaveData): Promise<number> {
  const d = save.daycare ?? emptyDaycare()
  if (what === DAY.egg) return d.egg ? 1 : 0
  if (what === DAY.count) return d.mons.length
  if (what === DAY.chance) return compatOf(d)
  const s = d.mons[at]
  if (!s) return 0
  const species = gameDex.species.get(s.mon.species).num
  if (what === DAY.species) return species
  if (what === DAY.sex) return SEX[s.mon.gender]
  // signe à écrire après le nom : aucun (0), mâle (1), femelle (2) ; les deux Nidoran sans surnom le portent déjà
  if (what === DAY.sign) return s.mon.gender === 'N' || (NIDORAN.includes(species) && !s.mon.nickname) ? 0 : SEX[s.mon.gender] + 1
  const rate = (await loadGrowth())?.growthRate[species] ?? 0
  if (what === DAY.level) return levelAfter(s, rate)
  if (what === DAY.gain) return levelsGained(s, rate)
  return what === DAY.cost ? withdrawCost(levelsGained(s, rate)) : 0
}

/** null : la question n'est pas de ce sujet. */
export async function unysServiceAsk([kind, x, y]: number[], save: SaveData): Promise<number | null> {
  if (kind === ASK.day) return day(x, y, save)
  const mon = save.party[y]
  if (kind === ASK.met) { // année (depuis 2000), mois, jour
    if (!mon?.caughtAt) return 0
    const d = new Date(mon.caughtAt)
    return [d.getFullYear() % 100, d.getMonth() + 1, d.getDate()][x] ?? 0
  }
  if (kind === ASK.mine) { // 1 : capturé par le joueur lui-même dans ce jeu
    const own = save.party[x]
    return own && own.egg === undefined && own.originTrainer === save.trainerName && !own.tradedIn ? 1 : 0
  }
  return null
}

/** null : la demande n'est pas de ce sujet. */
export async function unysServiceOp(op: string, a: number[], save: SaveData): Promise<number | null> {
  if (op === UNYS_DAY) return (await daycareSpecial(a[0], a[1], 0))?.result ?? 0
  if (op === UNYS_NAME) {
    const mon = a[0] ? save.daycare?.mons[a[1]]?.mon : save.unysTraded?.[a[1]]
    if (!mon) return 0
    const species = gameDex.species.get(mon.species)
    return (mon.nickname || (await loadGameNames())?.species[species.num] || species.name).charCodeAt(a[2]) || 0
  }
  if (op !== UNYS_HAPPY && op !== UNYS_IV) return null
  const mon = save.party[a[0]]
  if (!mon || mon.egg !== undefined) return 0
  if (op === UNYS_HAPPY) { // [place, points, 0 fixer, 1 ajouter, 2 retirer]
    const now = mon.friendship ?? 70
    const to = a[2] === 0 ? a[1] : a[2] === 1 ? now + a[1] : now - a[1]
    mon.friendship = Math.max(0, Math.min(255, to))
  } else { // [place, numéro de la valeur (70 à 75), 0 à 31]
    const stat = IVS[a[1] - IV_PARAM]
    if (!stat || a[2] > 31) return 0
    const max = computeStats(mon)?.hp ?? mon.currentHp
    mon.ivs[stat] = a[2]
    mon.currentHp = Math.max(0, mon.currentHp + (computeStats(mon)?.hp ?? max) - max)
  }
  await writeSave(save)
  return 1
}
