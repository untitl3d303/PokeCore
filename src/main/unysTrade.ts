// Échanges avec des habitants d'Unys : contrôle du monstre proposé, monstre reçu tel que la fiche de la ROM le décrit, et
// monstre donné, gardé en mémoire : son nouveau Dresseur s'en sert au combat (main/unysTrainers).
import { STAT_IDS, type SaveData, type StoredMon } from '@shared/mon'
import { ASK, UNYS_TRADE, UNYS_TRADED, UNYS_TRADE_SAVE } from '@shared/unysAsk'
import { itemFromUnys } from '@shared/unysItems'
import { computeStats, createWithMoves } from './dex'
import { gameDex } from './gameData'
import { loadGrowth } from './growthStore'
import { loadGameNames } from './frNames'
import { readGen5Trades, type Gen5Trade } from './nds/gen5/gen5Trades'
import type { NdsRom } from './nds/ndsRom'
import { writeSave } from './saveStore'
import { formSpecies, NATURES } from './sinnohFoeMon'
import { itemKey } from './storyOps'
import { speciesId } from './trainerBattle'

/** Réponses de la commande de contrôle, comme dans la ROM. */
export const TRADE = { ok: 0, species: 2, sex: 3, never: 4 } as const
const KYUREM = 646
const HIDDEN = 2
const GIVEN_FRIENDSHIP = 70
const SEXES = ['M', 'F'] as const
// ordre des valeurs dans la fiche : PV, attaque, défense, vitesse, attaque spéciale, défense spéciale
const IVS = ['hp', 'atk', 'def', 'spe', 'spa', 'spd'] as const satisfies readonly (typeof STAT_IDS)[number][]

export function unysTradeCheck(offer: Gen5Trade | undefined, mon: StoredMon | undefined): number {
  if (!offer || !mon || mon.egg !== undefined) return TRADE.never
  const sp = gameDex.species.get(mon.species)
  if (sp.num === KYUREM && sp.name !== 'Kyurem') return TRADE.never // Kyurem fusionné
  if (sp.num !== offer.wanted.species) return TRADE.species
  const wanted = SEXES[offer.wanted.gender]
  return wanted && mon.gender !== wanted ? TRADE.sex : TRADE.ok
}

/** Le monstre de la fiche : espèce, surnom, Dresseur d'origine, niveau, talent, nature, valeurs, objet, sexe. Jamais Shiny. */
export async function unysTradeMon(offer: Gen5Trade): Promise<StoredMon | null> {
  const id = formSpecies(offer.species, offer.form) ?? speciesId(offer.species)
  if (!id) return null
  const growth = await loadGrowth()
  const mon = await createWithMoves(id, offer.level, { originTrainer: offer.trainer, growthRate: growth?.growthRate[offer.species] })
  if (!mon) return null
  const sp = gameDex.species.get(mon.species)
  const talent = offer.abilitySlot === HIDDEN ? sp.abilities.H : offer.abilitySlot === 1 ? sp.abilities[1] : undefined
  if (talent) mon.ability = talent
  if (offer.nature !== null && NATURES[offer.nature]) mon.nature = NATURES[offer.nature]
  const gender = offer.gender === null ? undefined : SEXES[offer.gender]
  if (gender && !sp.gender) mon.gender = gender
  offer.ivs.forEach((v, i) => v !== null && (mon.ivs[IVS[i]] = v))
  if (offer.item) mon.heldItem = itemKey(itemFromUnys(offer.item))
  mon.nickname = offer.nickname
  mon.shiny = false
  delete mon.shinyOdds
  mon.friendship = GIVEN_FRIENDSHIP
  mon.currentHp = computeStats(mon)?.hp ?? mon.currentHp
  return mon
}

const offerOf = (rom: NdsRom | null, n: number): Gen5Trade | undefined => (rom ? readGen5Trades(rom)[n] : undefined)

/** Questions « échange » d'un script (sans rien changer) ; null : autre sujet. */
export async function unysTradeAsk([kind, x, y]: number[], save: SaveData, rom: () => Promise<NdsRom | null>): Promise<number | null> {
  if (kind === ASK.tradeCheck) return unysTradeCheck(offerOf(await rom(), x), save.party[y])
  if (kind === ASK.tradeSpecies) return offerOf(await rom(), x)?.species ?? 0
  return null
}

/** Demandes qui changent la partie ; null : autre sujet. */
export async function unysTradeOp(op: string, a: number[], save: SaveData, rom: () => Promise<NdsRom | null>): Promise<number | null> {
  if (op === UNYS_TRADE) { // [échange, place]
    const offer = offerOf(await rom(), a[0])
    if (!offer || unysTradeCheck(offer, save.party[a[1]]) !== TRADE.ok) return 0
    const got = await unysTradeMon(offer)
    if (!got) return 0
    save.party[a[1]] = got
    for (const list of [save.dex.seen, save.dex.caught]) if (!list.includes(offer.species)) list.push(offer.species)
  } else if (op === UNYS_TRADE_SAVE) { // [place, rang]
    const mon = save.party[a[0]]
    if (!mon) return 0
    const { species, level, ability, nature, gender, nickname } = mon
    const name = nickname || (await loadGameNames())?.species[gameDex.species.get(species).num] || gameDex.species.get(species).name
    ;(save.unysTraded ??= {})[a[1]] = { species, level, ability, nature, gender, nickname: name }
  } else if (op === UNYS_TRADED) { // [rang, Dresseur] : le combat qui suit
    pending = { index: a[0], trainer: a[1] }
    return 1
  } else return null
  await writeSave(save)
  return 1
}

let pending: { index: number; trainer: number } | null = null

/** Niveau du monstre donné quand on le retrouve en face : 65 au moins, sinon 5 de plus, 100 au plus. */
export const unysTradedLevel = (level: number): number => (level < 65 ? 65 : Math.min(100, level + 5))

/** Numéro de la mémoire à mettre en tête de l'équipe de ce Dresseur ; null = combat ordinaire. */
export function takeUnysTraded(trainer: number): number | null {
  const got = pending?.trainer === trainer ? pending.index : null
  if (got !== null) pending = null
  return got
}
