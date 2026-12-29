import { BRACELET_NUM, isMegaItem, isMegaKey } from '@shared/mega'
import { megaItemDesc, megaItemName } from './megaRom'
import { isJohto, isSinnoh, isUnys } from './sinnohPlay'
import { DOWSING_KEY } from '@shared/johtoDowsing'
import { JUICE_BOX_KEY } from '@shared/johtoJuice'
import { itemToUnys } from '@shared/unysItems'
import { UNYS_WINGS, useUnysWing } from './unysItemData'
import { isUnysSplicer, useUnysSplicer } from './unysFusion'
import { tr } from '@shared/lang/tr'
import { DS_ITEM_BASE, itemFromDs, itemToDs } from '@shared/sinnohItems'
import { EXPLORER_KIT_DS } from '../shared/sinnohUnder'
import { VS_SEEKER_ITEM } from '@shared/vsSeeker'
import { POKEBLOCK_CASE_ITEM, WAILMER_PAIL_ITEM } from '@shared/pokeblockCase'
import { POFFIN_CASE_ITEM } from '@shared/sinnohPoffinBox'
import { JOURNAL_ITEM, journalView } from './sinnohJournal'
import { logEvent } from '@shared/trust'
import { msg } from './gameLang'
import type { SaveData } from '@shared/mon'
import type { GameNames } from '@shared/names'
import { BALL_FR } from '@shared/catch'
import { applyItem, ITEM_EFFECTS, itemNumber, RARE_CANDY_ITEM, maxPpOf, PP_ITEMS, PP_MAX, PP_UP, REPEL_STEPS, SACRED_ASH, VITAMINS } from '@shared/itemUse'
import { STAT_IDS } from '@shared/mon'
import { computeStats } from './dex'
import { BALLS } from './storyOps'
import { expForLevel, MAX_LEVEL } from '@shared/exp'
import { gameDex, learnsBy, movesLearnedAt } from './gameData'
import { learnOrDefer } from './moveTutor'
import type { PendingLearn } from '@shared/moveLearn'
import { loadGrowth } from './growthStore'
import { loadTms } from './tmStore'
import { appendTmName } from './tmNames'
import { TM_FIRST_ITEM } from './gbaTms'
import { isDsTm, isTmUsedUp, sinnohTmMove } from './sinnohItemData'
import type { EvoInfo } from '@shared/evolution'
import { gainFriendship, isStone, levelEvolution, stoneEvolution } from './evolve'
import { BIKE_ITEMS } from '@shared/bike'
import { rodOfItem } from '@shared/fishing'
import { infiniteCandy, nzBagRefusal } from './nuzlocke'
import { withWords } from '@shared/lang/words'
import { currentLevelCap } from './coopState'

// Clé du sac -> numéro d'objet de la ROM (0 si inconnu).
export function itemNumberOf(key: string): number {
  const b = BALLS.indexOf(key)
  if (b >= 0) return b + 1
  return itemNumber(key) ?? 0
}

export interface BagEntry {
  id: string
  num: number // numéro d'objet de la ROM (sert à l'icône ; 0 si inconnu)
  name: string
  count: number
  usable: boolean
  pocket: number // 1 objets, 2 objets rares, 3 balles, 4 CT/CS, 5 baies
  field?: boolean // s'utilise sans choisir de monstre (Repousse, Cendresacrée)
  desc?: string // description de la ROM
  compat?: TmCompat[] // CT/CS : pour chaque équipier, apte / pas apte / déjà apprise
}

export type TmCompat = 'apte' | 'non' | 'connue'

// Attaque enseignée par l'objet n (CT/CS), ou undefined.
export async function tmMoveOf(n: number): Promise<ReturnType<typeof gameDex.moves.get> | undefined> {
  const ds = await sinnohTmMove(n) // CT51 à CT92, CS05 et CS08 de Platine
  if (ds === undefined && (n < TM_FIRST_ITEM || n >= TM_FIRST_ITEM + 58)) return undefined
  const num = ds ?? (await loadTms())?.[n - TM_FIRST_ITEM]
  return num ? gameDex.moves.all().find((m) => m.num === num) : undefined
}

// Une attaque apparue avec la 4e génération suit la liste des CT de cette génération.
export const canLearnTm = async (species: string, moveId: string): Promise<boolean> =>
  gameDex.moves.get(moveId).gen > 3 && !isSinnoh() && !isUnys() ? ((await gameDex.learnsets.get(species)).learnset?.[moveId] ?? []).some((s) => s.startsWith('4M')) : learnsBy(species, moveId, 'M')

// Sac complet : les CT/CS portent le nom de leur attaque (« CT01 Mitra-Poing ») et l'aptitude de chaque équipier.
export async function buildBagFull(save: SaveData, names: GameNames | null): Promise<BagEntry[]> {
  const bag = buildBag(save, names)
  for (const e of bag) {
    const move = await tmMoveOf(e.num)
    if (!move) continue
    e.name = appendTmName(e.name, names?.moves[move.num] || move.name)
    e.compat = await Promise.all(
      save.party.map(async (m) => (m.egg !== undefined ? 'non' : m.moves.includes(move.id) ? 'connue' : (await canLearnTm(m.species, move.id)) ? 'apte' : 'non'))
    )
  }
  return bag
}

// Objets qui se servent sans cible, ou avec choix d'une attaque.
const HONEY = DS_ITEM_BASE + 94 // Sinnoh : pas d'arbre à Miel ici
const EXPLORER_KIT = itemFromDs(EXPLORER_KIT_DS) // Platine : Trousse Explorateur (Souterrain)
const ESCAPE_ROPE_NUM = 85 // Corde Sortie : traitée dans ipc.ts (téléportation)
const FLUTES = [42, 43] // Flûtes Noire et Blanche : traitées dans ipc.ts
// Bicyclette : montée / descente gérée par l'écran du Sac et la carte (renderer), jamais par useBagItem.
// Cherche VS : utilisé sur la carte (renderer game/vsSeekerField.ts), jamais par useBagItem.
const NO_TARGET = (n: number): boolean => n === EXPLORER_KIT || n === HONEY || n === VS_SEEKER_ITEM || n in REPEL_STEPS || n === SACRED_ASH || n === ESCAPE_ROPE_NUM || FLUTES.includes(n) || n in BIKE_ITEMS || rodOfItem(n) !== null
export const isUsable = (n: number | null): boolean =>
  n !== null && (n === EXPLORER_KIT || n === VS_SEEKER_ITEM || n === HONEY || n in BIKE_ITEMS || rodOfItem(n) !== null || n in ITEM_EFFECTS || n === RARE_CANDY || isStone(n) || (n >= TM_FIRST_ITEM && n < TM_FIRST_ITEM + 58) || isDsTm(n) || n in REPEL_STEPS || n === ESCAPE_ROPE_NUM || FLUTES.includes(n) || n in VITAMINS || n in PP_ITEMS || n === PP_UP || n === PP_MAX || n === SACRED_ASH || n in UNYS_WINGS || isUnysSplicer(n))

export function itemLabel(key: string, names: GameNames | null): string {
  const n = itemNumberOf(key)
  return (n > 0 ? names?.items?.[n] : undefined) ?? megaItemName(n) ?? withWords(BALL_FR[key] ?? key) // nom de la ROM d'abord (Faiblo Ball, Luxe Ball...)
}

// Émeraude : le Coffret à blocs (écran propre) et l'Arrosoir (devant un arbre) s'utilisent depuis le Sac sans choisir de monstre
const isHoennTool = (n: number | null): boolean => n === POKEBLOCK_CASE_ITEM || n === WAILMER_PAIL_ITEM

export function buildBag(save: SaveData, names: GameNames | null): BagEntry[] {
  const hoenn = save.region === 'hoenn'
  return Object.entries(save.items)
    // à Sinnoh, un objet qui n'existe qu'en 3e génération n'a pas de nom : il n'apparaît pas
    .filter(([key, n]) => n > 0 && !(isSinnoh() && !isMegaKey(key) && itemNumberOf(key) > 0 && !itemToDs(itemNumberOf(key))))
    .filter(([key]) => !isMegaKey(key) || !!megaItemName(itemNumberOf(key))) // sans Ultra-Soleil : gardés, pas montrés
    .filter(([key]) => !(isUnys() && !isMegaKey(key) && itemNumberOf(key) > 0 && !itemToUnys(itemNumberOf(key)))) // à Unys : même règle
    .sort(([a], [b]) => itemNumberOf(a) - itemNumberOf(b))
    .map(([id, count]) => {
      const n = itemNumber(id)
      const num = itemNumberOf(id)
      let pocket = names?.itemPockets?.[num] || (BALLS.includes(id) ? 3 : 1)
      if (pocket === 1 && n !== null && (n in ITEM_EFFECTS || n === RARE_CANDY)) pocket = 6 // poche « Soins » (ajoutée par nous)
      if (pocket === 1 && n !== null && (n in VITAMINS || n in PP_ITEMS || n === PP_UP || n === PP_MAX)) pocket = 6
      if (isMegaItem(num)) pocket = num === BRACELET_NUM ? 2 : 1
      const desc = names?.itemDescs?.[num] || megaItemDesc(num)
      const tool = (isJohto() && (id === DOWSING_KEY || id === JUICE_BOX_KEY)) || (hoenn && isHoennTool(n)) || (isSinnoh() && !isJohto() && (num === POFFIN_CASE_ITEM || num === JOURNAL_ITEM)) // Platine : Boîte à Poffins, Journal
      return { id, num, name: itemLabel(id, names), count, usable: tool || isUsable(n), pocket, field: tool || (n !== null && NO_TARGET(n)), desc }
    })
}

// Utilise un objet de soin sur le monstre d'indice « slot » de l'équipe. Renvoie le message à afficher.
export interface UseResult {
  ok: boolean
  message: string
  forget?: string[] // l'équipier connaît déjà 4 attaques : noms parmi lesquels choisir celle à oublier
  evo?: EvoInfo // le monstre peut évoluer : l'écran d'évolution prend le relais
  verb?: string // avec `forget` : « Oublier » (défaut), « Restaurer » ou « Augmenter »
  learn?: PendingLearn // Super Bonbon : attaques de niveau à proposer (4 attaques déjà)
  journal?: string[] // Platine : pages du Journal (images)
}

function consume(save: SaveData, key: string): void {
  save.items[key] -= 1
  if (save.items[key] <= 0) delete save.items[key]
}

// Repousse : aucun combat sauvage de niveau inférieur à celui de tête pendant N pas.
function useRepel(save: SaveData, key: string, n: number): UseResult {
  if ((save.repelSteps ?? 0) > 0) return { ok: false, message: msg().noEffect }
  save.repelSteps = REPEL_STEPS[n]
  save.repelMax = REPEL_STEPS[n]
  save.repelItem = key
  consume(save, key)
  return { ok: true, message: msg().repelOk }
}

// Cendresacrée : relève et soigne toute l'équipe.
function useSacredAsh(save: SaveData, key: string): UseResult {
  const down = save.party.filter((p) => p.currentHp <= 0)
  if (down.length === 0) return { ok: false, message: msg().noEffect }
  for (const p of save.party) {
    const hp = computeStats(p)?.hp
    if (hp) {
      p.currentHp = hp
      p.status = undefined
      p.pp = undefined
    }
  }
  consume(save, key)
  return { ok: true, message: msg().teamRevived }
}

// Vitamines : +10 EV (100 au plus par vitamine, 510 au total).
function useVitamin(save: SaveData, key: string, n: number, slot: number): UseResult {
  const mon = save.party[slot]
  if (!mon) return { ok: false, message: msg().impossible }
  const stat = VITAMINS[n]
  const total = STAT_IDS.reduce((s, id) => s + mon.evs[id], 0)
  const gain = Math.min(10, 100 - mon.evs[stat], 510 - total)
  if (gain <= 0) return { ok: false, message: msg().noEffect }
  mon.evs[stat] += gain
  consume(save, key)
  return { ok: true, message: msg().statUp }
}

// Huile / Elixir (restauration de PP) et PP Plus / PP Max (PP maximum).
function usePpItem(save: SaveData, key: string, n: number, slot: number, names: GameNames | null, pick?: number): UseResult {
  const mon = save.party[slot]
  if (!mon) return { ok: false, message: msg().impossible }
  const base = (i: number): number => gameDex.moves.get(mon.moves[i]).pp
  const ups = (i: number): number => mon.ppUps?.[i] ?? 0
  const cur = (i: number): number => Math.min(mon.pp?.[i] ?? Infinity, maxPpOf(base(i), ups(i)))
  const label = (id: string): string => names?.moves[gameDex.moves.get(id).num] || gameDex.moves.get(id).name
  const setPp = (i: number, v: number): void => {
    mon.pp = mon.moves.map((_, k) => (k === i ? v : cur(k)))
  }
  const pp = PP_ITEMS[n]
  if (pp?.all) {
    let any = false
    mon.moves.forEach((_, i) => {
      const max = maxPpOf(base(i), ups(i))
      const next = Math.min(max, cur(i) + pp.amount)
      if (next !== cur(i)) any = true
      setPp(i, next)
    })
    if (!any) return { ok: false, message: msg().noEffect }
    consume(save, key)
    return { ok: true, message: msg().ppRestored }
  }
  if (pick === undefined) return { ok: false, message: msg().whichMove, forget: mon.moves.map(label), verb: pp ? msg().verbRestore : msg().verbRaise }
  if (!Number.isInteger(pick) || pick < 0 || pick >= mon.moves.length) return { ok: false, message: msg().impossible }
  if (pp) {
    const max = maxPpOf(base(pick), ups(pick))
    if (cur(pick) >= max) return { ok: false, message: msg().noEffect }
    setPp(pick, Math.min(max, cur(pick) + pp.amount))
    consume(save, key)
    return { ok: true, message: msg().ppRestored }
  }
  const have = ups(pick)
  const want = n === PP_MAX ? 3 : have + 1
  if (have >= 3 || want > 3 || base(pick) < 5) return { ok: false, message: msg().noEffect }
  const before = cur(pick)
  mon.ppUps = mon.moves.map((_, i) => (i === pick ? want : ups(i)))
  setPp(pick, before + (maxPpOf(base(pick), want) - maxPpOf(base(pick), have)))
  consume(save, key)
  return { ok: true, message: msg().ppMaxUp }
}

// CT/CS : apprend l'attaque si l'espèce peut l'apprendre par CT/CS (règles de la 3e génération de Showdown).
// `forget` = indice de l'attaque à oublier quand l'équipier en connaît déjà 4. Les CT disparaissent, pas les CS.
async function teachTm(save: SaveData, key: string, n: number, slot: number, names: GameNames | null, forget?: number): Promise<UseResult> {
  const mon = save.party[slot]
  const move = await tmMoveOf(n)
  if (!mon || !move) return { ok: false, message: msg().impossible }
  const label = (id: string): string => {
    const m = gameDex.moves.get(id)
    return names?.moves[m.num] || m.name
  }
  if (mon.moves.includes(move.id)) return { ok: false, message: msg().alreadyKnows }
  if (!(await canLearnTm(mon.species, move.id))) return { ok: false, message: msg().cannotLearn }
  let old: string | undefined
  if (mon.moves.length >= 4) {
    if (forget === undefined) return { ok: false, message: msg().wantsLearnAsk(label(move.id)), forget: mon.moves.map(label) }
    if (!Number.isInteger(forget) || forget < 0 || forget >= mon.moves.length) return { ok: false, message: msg().impossible }
    old = mon.moves[forget]
    mon.moves[forget] = move.id
    if (mon.pp) mon.pp[forget] = move.pp
    if (mon.ppUps) mon.ppUps[forget] = 0
  } else {
    mon.moves.push(move.id)
    if (mon.pp) mon.pp.push(move.pp)
    mon.ppUps?.push(0)
  }
  if (!(mon.tmMoves ??= []).includes(move.id)) mon.tmMoves.push(move.id) // réapprenable plus tard
  if (isTmUsedUp(n)) {
    save.items[key] -= 1
    if (save.items[key] <= 0) delete save.items[key]
  }
  return { ok: true, message: old ? msg().tmForgot(label(old), label(move.id)) : msg().tmLearned(label(move.id)) }
}

// Super Bonbon (numéro 68 en 3e génération) : +1 niveau, l'expérience est recalée sur le nouveau niveau.
const RARE_CANDY = RARE_CANDY_ITEM
async function useRareCandy(save: SaveData, key: string, slot: number, names: GameNames | null): Promise<UseResult> {
  const mon = save.party[slot]
  if (!mon || (save.items[key] ?? 0) < 1) return { ok: false, message: msg().impossible }
  if (mon.level >= MAX_LEVEL) return { ok: false, message: msg().noEffect }
  const cap = currentLevelCap(save) // niveau maximum des règles : le Super Bonbon le respecte aussi
  if (cap !== null && mon.level >= cap) return { ok: false, message: msg().levelCapped(mon.nickname || mon.species, cap) }
  const rate = (await loadGrowth())?.growthRate[gameDex.species.get(mon.species).num] ?? 0
  const oldMax = computeStats(mon)?.hp ?? 0
  mon.level++
  gainFriendship(mon)
  logEvent(mon, 'level', `niveau ${mon.level} (Super Bonbon)`)
  mon.exp = expForLevel(rate, mon.level)
  const newMax = computeStats(mon)?.hp ?? oldMax
  mon.currentHp = Math.min(newMax, mon.currentHp + Math.max(0, newMax - oldMax))
  if (infiniteCandy(save, key)) mon.candyMode = true // monté au Super Bonbon infini : pas légitime en Arène
  else { // Super Bonbon normal : consommé (en mode Super Bonbon, jamais)
    save.items[key] -= 1
    if (save.items[key] <= 0) delete save.items[key]
  }
  const label = (id: string): string => names?.moves[gameDex.moves.get(id).num] || gameDex.moves.get(id).name
  const out = [msg().levelUp(mon.nickname || mon.species, mon.level)]
  const deferred = learnOrDefer(mon, await movesLearnedAt(mon.species, mon.level), names, out)
  for (const mv of deferred) out.push(msg().wantsLearn(label(mv)))
  mon.evoBlock = undefined
  const learn = deferred.length > 0 ? { uid: mon.uid, moves: deferred } : undefined
  return { ok: true, message: out.join(' '), evo: levelEvolution(mon, names, new Date(), save.party, save.location) ?? undefined, learn }
}

export async function useBagItem(save: SaveData, key: string, slot: number, names: GameNames | null = null, forget?: number): Promise<UseResult> {
  const n = itemNumber(key)
  const banned = nzBagRefusal(save, key) // Nuzlocke : soins / Repousses interdits
  if (banned) return { ok: false, message: banned }
  if (n === HONEY) return { ok: false, message: tr('Une douce odeur se dégage... mais rien ne vient.', 'A sweet scent spreads... but nothing comes.') }
  if (n === JOURNAL_ITEM && isSinnoh() && !isJohto()) {
    const journal = await journalView(save)
    return journal.length ? { ok: true, message: '', journal } : { ok: false, message: msg().impossible }
  }
  // un oeuf ne reçoit aucun objet (soin, vitamine, CT, pierre, Super Bonbon...) : « ça n'aura aucun effet » ; Repousse et Cendre Sacrée n'ont pas de cible
  if (save.party[slot]?.egg !== undefined && !(n !== null && NO_TARGET(n))) return { ok: false, message: msg().noEffect }
  if (isStone(n)) {
    // la pierre n'est consommée que si l'évolution a lieu (l'écran d'évolution la rend avec evoDo)
    const mon = save.party[slot]
    const evo = mon && (save.items[key] ?? 0) >= 1 ? stoneEvolution(mon, n as number, key, names) : null
    return evo ? { ok: false, message: '', evo } : { ok: false, message: msg().noEffect }
  }
  if (n !== null && (save.items[key] ?? 0) >= 1) {
    if (n in REPEL_STEPS) return useRepel(save, key, n)
    if (n === SACRED_ASH) return useSacredAsh(save, key)
    if (n in VITAMINS) return useVitamin(save, key, n, slot)
    if (n in PP_ITEMS || n === PP_UP || n === PP_MAX) return usePpItem(save, key, n, slot, names, forget)
  }
  if (n !== null && isUnysSplicer(n) && (save.items[key] ?? 0) >= 1) return useUnysSplicer(save, n, slot, names, forget)
  if (n !== null && n in UNYS_WINGS && (save.items[key] ?? 0) >= 1) {
    const fed = save.party[slot]
    if (!fed || !useUnysWing(fed, n)) return { ok: false, message: msg().noEffect }
    consume(save, key)
    return { ok: true, message: msg().statUp }
  }
  if (n === RARE_CANDY) return useRareCandy(save, key, slot, names)
  if (n !== null && ((n >= TM_FIRST_ITEM && n < TM_FIRST_ITEM + 58) || isDsTm(n)) && (save.items[key] ?? 0) >= 1) return teachTm(save, key, n, slot, names, forget)
  const mon = save.party[slot]
  const stats = mon ? computeStats(mon) : null
  if (n === null || !(n in ITEM_EFFECTS) || !mon || !stats || (save.items[key] ?? 0) < 1) {
    return { ok: false, message: msg().impossible }
  }
  const res = applyItem(ITEM_EFFECTS[n], { hp: mon.currentHp, maxHp: stats.hp, status: mon.status })
  if (!res) return { ok: false, message: msg().noEffect }
  mon.currentHp = res.hp
  mon.status = res.status
  save.items[key] -= 1
  if (save.items[key] <= 0) delete save.items[key]
  return { ok: true, message: msg().used }
}
