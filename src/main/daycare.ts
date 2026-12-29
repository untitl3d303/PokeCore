import { seviiSpecial } from './gbaSevii'
import { MAX_SPECIES } from '@shared/randomizer/options'
import { NORMAL_SHINY } from '@shared/rules'
import { tr } from '@shared/lang/tr'
import { readFile } from 'fs/promises'
import { join } from 'path'
import {
  compatIndex, compatibility, daycareStep, emptyDaycare, EGG_GROUP_DITTO, FLAG_PENDING_EGG, inheritIvs, levelAfter, levelsGained,
  NO_CHOICE, pushMove, ROM_SPECIALS, withdrawCost, type DaycareData, type DaycareSlot, type DaycareTexts, type DaycareTick, type ParentInfo, type SpecialResult,
  COUNT_ALIVE_NON_EGG, dexCount, HEAL_PARTY_SPECIAL, OAK_RATING_SPECIAL, BIRCH_DEX_INFO, BIRCH_RATING_SPECIAL, PC_BOX_TO_SEND, TMHM_MOVE_NAME,
} from '@shared/daycare'
import { sysIds } from '@shared/gameProfile'
import { expForLevel, MAX_LEVEL } from '@shared/exp'
import type { SaveData, StoredMon } from '@shared/mon'
import { logEvent, stampNew } from '@shared/trust'
import { itemNumberOf } from './bagUse'
import { buildEggMoves } from './eggMoves'
import { stepEggCycle } from './eggHatch'
import { eggCycleLength } from '@shared/eggSteps'
import { loadGameNames } from './frNames'
import { evolutionAllowed, gameDex, GEN, levelUpMoves, movesLearnedAt, regionDex } from './gameData'
import { loadGrowth } from './growthStore'
import { cacheDirFor } from './mapCache'
import { createMon, createWithMoves, computeStats, perfectShiny } from './dex'
import { Dex } from '@pkmn/dex'
import { tradeEntry } from './gbaTrades'
import { itemKey } from './storyOps'
import { activeReader, oakRating, romSpecial } from './romSpecials'
import { extractDiploma } from './gbaDiploma'
import { diplomaPage, HAS_ALL_KANTO, kantoComplete, nationalComplete, SHOW_DIPLOMA } from '@shared/kantoSpecials'
import { loadRegionalDex } from './regionalDex'
import { loadTms } from './tmStore'
import { TM_FIRST_ITEM } from './gbaTms'
import { healParty } from './heal'
import { healRun } from './frontierRun'
import { safariSpecial } from './safari'
import { hoennSpecial } from './hoennSpecials'
import { berrySpecial } from './berries'
import { activeRom } from './romStore'
import { platineDaycare } from './source/platine'
import { unysDaycare } from './unysSource'
import { loadSave, writeSave } from './saveStore'
import { noteShinyGift } from './shinyHunt'
import { getRun, shinyOddsFor } from './runStore'
import { randomTrade } from './randomizer'
import { genderString } from './gbaGenderStrings'
import { EM_RIVAL_SON_DAUGHTER, GENDER_STRING_SPECIALS } from '@shared/specialCoverage'
import { worldGender } from '@shared/pronoun'
import { kantoPartySpecial } from './kantoParty'
import { seviiSideSpecial } from './seviiSide'

// Specials de la pension (Route 5 : 374 à 378 ; Île Quatre : 181 à 192) et quelques specials d'équipe/argent qu'ils utilisent.
// Numéros identifiés dans les scripts de la ROM (cartes 17-0, 35-0, 3-15) et la table gSpecials.

const SEA_INCENSE = 220 // numéros d'objets de la 3e génération
const LAX_INCENSE = 221

let texts: { sha1: string; data: DaycareTexts | null } | null = null
async function loadTexts(): Promise<DaycareTexts | null> {
  const sinnoh = (await platineDaycare()) ?? (await unysDaycare())
  if (sinnoh) return sinnoh
  const rom = await activeRom()
  if (!rom) return null
  if (texts?.sha1 === rom.sha1) return texts.data
  let data: DaycareTexts | null = null
  try {
    data = JSON.parse(await readFile(join(cacheDirFor(rom.sha1), 'daycare.json'), 'utf-8')) as DaycareTexts
  } catch {
    data = null
  }
  texts = { sha1: rom.sha1, data }
  return data
}

const numOf = (m: StoredMon): number => regionDex.species.get(m.species).num

// Espèce (numéro national) -> identifiant du simulateur.
function speciesIdOf(num: number): string | null {
  if (num < 1 || num > MAX_SPECIES) return null
  return Dex.species.all().find((x) => x.num === num && !x.forme)?.id ?? null
}

// Texte choisi selon le joueur : son pronom ; « fils / fille » parle de l'ami (Hoenn) : le héros qui décide du monde.
const specialGender = (id: number, intro: { gender: 0 | 1; pronoun?: 0 | 1 } | undefined): 0 | 1 =>
  id === EM_RIVAL_SON_DAUGHTER ? worldGender(intro?.gender === 1, 'hoenn', intro?.pronoun) : (intro?.pronoun ?? intro?.gender ?? 0)

// Natures dans l'ordre de la ROM (personnalité % 25).
export const GEN3_NATURES = ['hardy', 'lonely', 'brave', 'adamant', 'naughty', 'bold', 'docile', 'relaxed', 'impish', 'lax', 'timid', 'hasty', 'serious', 'jolly', 'naive', 'modest', 'mild', 'quiet', 'bashful', 'rash', 'calm', 'gentle', 'sassy', 'careful', 'quirky']

async function context(): Promise<{
  rate: (m: StoredMon) => number
  nick: (m?: StoredMon) => string
  groups: (m: StoredMon) => number[]
  speciesName: (num: number) => string
}> {
  const growth = await loadGrowth()
  const names = await loadGameNames()
  return {
    rate: (m) => growth?.growthRate[numOf(m)] ?? 0,
    nick: (m) => (m ? m.nickname || names?.species[numOf(m)] || regionDex.species.get(m.species).name : ''),
    groups: (m) => growth?.eggGroups?.[numOf(m)] ?? [],
    speciesName: (num) => names?.species[num] || (speciesIdOf(num) ? regionDex.species.get(speciesIdOf(num)!).name : '')
  }
}

function parent(m: StoredMon, groups: (m: StoredMon) => number[]): ParentInfo {
  return { species: numOf(m), gender: m.gender, trainer: m.originTrainer, eggGroups: groups(m) }
}

export async function compatOf(d: DaycareData): Promise<number> {
  if (d.mons.length < 2) return 0
  const c = await context()
  return compatibility(parent(d.mons[0].mon, c.groups), parent(d.mons[1].mon, c.groups))
}

// Rend le monstre avec l'expérience des pas, ses niveaux et ses attaques (la plus ancienne oubliée), soigné.
async function withdraw(slot: DaycareSlot, rate: number): Promise<StoredMon> {
  const m = structuredClone(slot.mon)
  const target = levelAfter(slot, rate)
  m.exp = Math.min(expForLevel(rate, MAX_LEVEL), Math.max(m.exp, expForLevel(rate, m.level)) + slot.steps)
  const ups = new Map(m.moves.map((mv, i) => [mv, m.ppUps?.[i] ?? 0]))
  while (m.level < target) {
    m.level++
    logEvent(m, 'level', `niveau ${m.level} (pension)`)
    for (const mv of await movesLearnedAt(m.species, m.level)) m.moves = pushMove(m.moves, mv)
  }
  if (m.ppUps) m.ppUps = m.moves.map((mv) => ups.get(mv) ?? 0)
  m.pp = undefined // PP pleins
  m.status = undefined
  m.currentHp = computeStats(m)?.hp ?? m.currentHp
  return m
}

function deposit(save: SaveData, slot: number): DaycareSlot | null {
  const mon = save.party[slot]
  if (!mon || mon.egg !== undefined) return null
  save.party.splice(slot, 1)
  return { mon, steps: 0 }
}

// Espèce de l'oeuf : la plus petite forme de la mère (ou du parent qui n'est pas Métamorph).
async function makeEgg(save: SaveData, d: DaycareData): Promise<StoredMon | null> {
  if (d.mons.length < 2) return null
  const c = await context()
  const [a, b] = d.mons.map((s) => s.mon)
  const mother = c.groups(a).includes(EGG_GROUP_DITTO) ? b : c.groups(b).includes(EGG_GROUP_DITTO) ? a : a.gender === 'F' ? a : b
  const father = mother === a ? b : a
  let sp = regionDex.species.get(mother.species)
  for (let i = 0; i < 5 && sp.prevo; i++) {
    const p = regionDex.species.get(sp.prevo)
    if (!p.exists || (p.gen > GEN && !evolutionAllowed({ gen: 0 }, p))) break // bébé d'une génération non cochée : pas pondu
    sp = p
  }
  const incense = (n: number): boolean => [mother, father].some((m) => m.heldItem && itemNumberOf(m.heldItem) === n)
  let id: string = sp.id
  if (id === 'azurill' && !incense(SEA_INCENSE)) id = 'marill'
  if (id === 'wynaut' && !incense(LAX_INCENSE)) id = 'wobbuffet'
  if (id === 'nidoranf' && Math.random() < 0.5) id = 'nidoranm'
  if (id === 'illumise' && Math.random() < 0.5) id = 'volbeat'
  const moves = await buildEggMoves(id, father.moves, mother.moves) // niveau 5, attaques oeuf et CT du père, attaques communes
  const growth = await loadGrowth()
  const num = regionDex.species.get(id).num
  const egg = createMon(id, 5, {
    moves: moves.length > 0 ? moves : ['tackle'],
    growthRate: growth?.growthRate[num],
    originTrainer: save.trainerName,
    shinyOdds: shinyOddsFor(save.shinyOdds)
  })
  if (!egg) return null
  egg.ivs = inheritIvs(mother.ivs, father.ivs, Math.random)
  egg.currentHp = computeStats(egg)?.hp ?? egg.currentHp
  perfectShiny(egg, getRun().shinyPerfectIvs)
  egg.egg = growth?.eggCycles?.[num] || 20
  stampNew(egg, save, 'gift', 'oeuf de la pension')
  return egg
}

export async function daycareSpecial(id: number, v8004: number, v8005: number): Promise<SpecialResult | null> {
  const sevii = await seviiSpecial(id) // Îles Sevii : textes du menu du bateau, données de la roche (ROM)
  if (sevii) return sevii
  if (ROM_SPECIALS.includes(id)) {
    const vars = await romSpecial(id)
    return vars ? { result: 0, vars } : null
  }
  const side = await seviiSideSpecial(id, v8004) // Sevii : Cap Falaise, Résidence Superbe, poupées d'Olga
  if (side) return side
  const kanto = await kantoPartySpecial(id, v8004) // Kanto : équipe, dex, fossiles du musée
  if (kanto) return kanto
  const hoenn = await hoennSpecial(id, v8004, v8005) // Hoenn : starter dans l'équipe...
  if (hoenn) return hoenn
  const berry = await berrySpecial(id, v8004, v8005) // arbres à baies (Émeraude) : v8004 = numéro d'arbre, v8005 = baie à planter
  if (berry) return berry
  const safari = await safariSpecial(id) // Parc Safari : entrée, sortie, place dans le PC
  if (safari) return safari
  const save = await loadSave()
  // textes choisis selon le sexe du joueur (Émeraude : « grand garçon », « fils »...) -> {STR_VAR_1}
  if (GENDER_STRING_SPECIALS.includes(id)) return { result: 0, str: { 0: await genderString(id, specialGender(id, save.intro)) } }
  const d = save.daycare ?? emptyDaycare()
  const c = await context()
  const done = async (r: SpecialResult): Promise<SpecialResult> => {
    save.daycare = d
    await writeSave(save)
    return r
  }
  const levels = (s: DaycareSlot | undefined): SpecialResult => {
    const n = s ? levelsGained(s, c.rate(s.mon)) : 0
    return { result: n, str: { 0: c.nick(s?.mon), 1: String(n) } }
  }
  const cost = (s: DaycareSlot | undefined): SpecialResult => {
    const p = withdrawCost(s ? levelsGained(s, c.rate(s.mon)) : 0)
    return { result: p, vars: { 0x8005: p }, str: { 0: c.nick(s?.mon), 1: String(p) } }
  }
  const take = async (s: DaycareSlot | undefined, remove: () => void): Promise<SpecialResult> => {
    if (!s || save.party.length >= 6) return { result: 0 }
    const m = await withdraw(s, c.rate(s.mon))
    save.party.push(m)
    remove()
    return done({ result: numOf(m), str: { 0: c.nick(m) } })
  }
  switch (id) {
    case HAS_ALL_KANTO: return { result: kantoComplete(save.dex.caught) ? 1 : 0 } // HasAllKantoMons (Rouge Feu)
    case SHOW_DIPLOMA: { // image et textes de la ROM, affichés par l'hôte (DiplomaScreen)
      const reader = await activeReader()
      const found = reader ? extractDiploma(reader) : null
      return { result: 0, str: found ? { 0: JSON.stringify(diplomaPage(found, nationalComplete(save.dex.caught))) } : {} }
    }
    // HealPlayerParty (maman, lits, zone sanctuaire...). Défi de la Tente en cours (statut 1) : le jeu soigne les monstres
    // loués, l'équipe gardée par SavePlayerParty revient telle quelle -> la vraie équipe n'est pas soignée.
    // Fosse de Combat : les soins du défi soignent les COPIES (save.tent.run), jamais la vraie équipe.
    case HEAL_PARTY_SPECIAL: if (save.tent?.run) healRun(save.tent.run); else if (save.tent?.status !== 1) healParty(save); return done({ result: 0 })
    case OAK_RATING_SPECIAL: { // GetProfOaksRatingMessage : 0x8004 = nombre pris ; texte et VAR_RESULT (complet) de la ROM
      const r = await oakRating(v8004, save.dex.caught.includes(151))
      return r ? { result: r.result, vars: { 0x800d: r.result }, str: { 3: r.text } } : { result: 0 }
    }
    case 131: return { result: save.party.length } // CalculatePlayerPartyCount
    case 132: return { result: save.party.filter((p) => p.egg === undefined).length } // CountPartyNonEggMons
    case COUNT_ALIVE_NON_EGG: return { result: save.party.filter((p) => p.egg === undefined && p.currentHp > 0).length }
    case 133: return { result: save.party.filter((p, i) => i !== v8004 && p.egg === undefined && p.currentHp > 0).length }
    case 212: { // GetDexCount ; renvoie « dex national actif » (évaluation du Prof. Chen)
      const n = dexCount(save.dex, v8004 !== 0, await loadRegionalDex())
      return { result: save.story.flags.includes(sysIds(save.region).nationalDex) ? 1 : 0, vars: { 0x8005: n.seen, 0x8006: n.caught } }
    }
    case PC_BOX_TO_SEND: { // boîte du dernier monstre envoyé au PC (sinon la boîte courante)
      const b = save.pc.boxes.findIndex((box) => box.some((m) => m !== null && m.uid === save.lastToPc))
      return { result: b >= 0 ? b : save.pc.current }
    }
    case TMHM_MOVE_NAME: { // CT/CS : nom de l'attaque (table des CT de la ROM)
      const move = v8004 >= TM_FIRST_ITEM && v8004 < TM_FIRST_ITEM + 58 ? (await loadTms())?.[v8004 - TM_FIRST_ITEM] : undefined
      if (!move) return { result: 0 }
      const name = (await loadGameNames())?.moves[move] || gameDex.moves.all().find((m) => m.num === move)?.name || '...'
      return { result: 1, str: { 1: name } }
    }
    case BIRCH_DEX_INFO: { // ScriptGetDexInfo (Émeraude) : même compte, renvoie « dex national actif »
      const n = dexCount(save.dex, v8004 !== 0, await loadRegionalDex())
      const national = save.story.flags.includes(sysIds(save.region).nationalDex) ? 1 : 0
      return { result: national, vars: { 0x8005: n.seen, 0x8006: n.caught } }
    }
    case BIRCH_RATING_SPECIAL: { // ShowDexRatingMessage : texte de la ROM selon le nombre pris (Jirachi/Deoxys pris : cas 200-202)
      const r = await oakRating(v8004, save.dex.caught.includes(385) || save.dex.caught.includes(386), BIRCH_RATING_SPECIAL)
      return r ? { result: 0, str: { 3: r.text } } : { result: 0 }
    }
    case 197: return { result: save.money >= v8005 ? 1 : 0 } // IsEnoughForCostInVar0x8005
    case 198: save.money = Math.max(0, save.money - v8005); return done({ result: 0 }) // SubtractMoneyFromVar0x8005
    case 181: return { result: 0, str: { 0: c.nick(d.mons[0]?.mon), 1: c.nick(d.mons[1]?.mon) } } // GetDaycareMonNicknames
    case 182: return { result: d.egg ? 1 : d.mons.length >= 2 ? 3 : d.mons.length === 1 ? 2 : 0 } // GetDaycareState
    case 183: d.egg = false; return done({ result: 0 }) // RejectEggFromDayCare
    case 184: { // GiveEggFromDaycare
      const egg = await makeEgg(save, d)
      if (egg && save.party.length < 6) save.party.push(egg)
      d.egg = false
      return done({ result: 0 })
    }
    case 185: { // SetDaycareCompatibilityString
      const t = await loadTexts()
      return { result: 0, str: { 3: t?.compat[compatIndex(await compatOf(d))] ?? '' } }
    }
    case 186: { // GetSelectedMonNicknameAndSpecies
      const m = save.party[v8004]
      return { result: m ? numOf(m) : 0, str: { 0: c.nick(m) } }
    }
    case 187: { // StoreSelectedMonInDaycare
      const s = d.mons.length < 2 ? deposit(save, v8004) : null
      if (s) d.mons.push(s)
      return done({ result: 0 })
    }
    case 374: { // PutMonInRoute5Daycare
      const s = d.route5 ? null : deposit(save, v8004)
      if (s) d.route5 = s
      return done({ result: 0 })
    }
    case 188: { // ChooseSendDaycareMon : écran de l'équipe (les oeufs ne peuvent pas être confiés)
      return { result: 0, pick: { cancel: NO_CHOICE, target: 0x8004, noEgg: true } }
    }
    case 159: { // ChoosePartyMon : écran de l'équipe (échanges avec les PNJ) ; annuler = 7 (le script compare à 6)
      return { result: 0, pick: { cancel: NO_CHOICE, target: 0x8004 } }
    }
    case 252: { // GetInGameTradeSpeciesInfo : STR1 = espèce demandée, STR2 = espèce offerte
      const t = randomTrade(v8004, await tradeEntry(v8004))
      if (!t) return { result: 0 }
      return { result: t.requested, str: { 0: c.speciesName(t.requested), 1: c.speciesName(t.offered) } }
    }
    case 255: { // GetTradeSpecies : espèce du monstre choisi (0 pour un oeuf)
      const m = save.party[v8005]
      return { result: m && m.egg === undefined ? numOf(m) : 0 }
    }
    case 253: { // CreateInGameTrademonstre : le monstre du PNJ remplace celui du joueur (même niveau)
      const t = randomTrade(v8004, await tradeEntry(v8004))
      const old = save.party[v8005]
      const id = t ? speciesIdOf(t.offered) : null
      if (!t || !old || !id) return { result: 0 }
      const growth = await loadGrowth()
      const mon = await createWithMoves(id, old.level, { originTrainer: t.otName || '?', growthRate: growth?.growthRate[t.offered] })
      if (!mon) return { result: 0 }
      if (t.nickname) mon.nickname = t.nickname
      const [hp, atk, def, spe, spa, spd] = t.ivs
      mon.ivs = { hp, atk, def, spe, spa, spd }
      mon.nature = GEN3_NATURES[t.personality % 25]
      mon.shiny = (((t.otId >>> 16) ^ (t.otId & 0xffff) ^ (t.personality >>> 16) ^ (t.personality & 0xffff)) & 0xffff) < 8
      if (mon.shiny) mon.shinyOdds = NORMAL_SHINY // fixé par la ROM, comme dans le jeu d'origine
      else delete mon.shinyOdds
      if (t.heldItem) mon.heldItem = itemKey(t.heldItem)
      mon.currentHp = computeStats(mon)?.hp ?? mon.currentHp
      stampNew(mon, save, 'gift', 'échange avec un PNJ')
      save.party[v8005] = mon
      for (const list of [save.dex.seen, save.dex.caught]) if (!list.includes(t.offered)) list.push(t.offered)
      return done({ result: 0 })
    }
    case 254: return { result: 0 } // DoInGameTradeScene : pas d'animation d'échange pour l'instant
    case 189: // ShowDaycareLevelMenu : lequel des deux reprendre (2 = annulé)
      return {
        result: 2,
        menu: { options: d.mons.map((s) => tr(`${c.nick(s.mon)} N.${levelAfter(s, c.rate(s.mon))}`, `${c.nick(s.mon)} Lv.${levelAfter(s, c.rate(s.mon))}`)), values: d.mons.map((_s, i) => i), cancel: 2, target: 0x800d }
      }
    case 190: return levels(d.mons[v8004]) // GetNumLevelsGainedFromDaycare
    case 377: return levels(d.route5) // GetNumLevelsGainedForRoute5DaycareMon
    case 191: return cost(d.mons[v8004]) // GetDaycareCost
    case 375: return cost(d.route5) // GetCostToWithdrawRoute5DaycareMon
    case 376: return { result: d.route5 ? 1 : 0 } // IsThereMonInRoute5Daycare
    case 192: return take(d.mons[v8004], () => d.mons.splice(v8004, 1)) // TakeMonFromDaycare
    case 378: return take(d.route5, () => (d.route5 = undefined)) // TakeMonFromRoute5Daycare
    default: return null
  }
}

// Un pas du joueur (appelé avec la partie chargée ; la modifie). Renvoie null si rien n'a changé.
export async function daycareTick(save: SaveData): Promise<DaycareTick | null> {
  const eggs = save.party.filter((p) => p.egg !== undefined)
  const d = save.daycare
  if (eggs.length === 0 && (!d || (d.mons.length === 0 && !d.route5))) return null
  const dd = d ?? emptyDaycare()
  const len = eggCycleLength(save.region)
  const r = daycareStep(dd, dd.mons.length === 2 && !dd.egg && (dd.counter ?? 0) === len - 1 ? await compatOf(dd) : 0, Math.random() * 100, len)
  save.daycare = dd
  const out: DaycareTick = {}
  if (r.egg) {
    if (!save.story.flags.includes(FLAG_PENDING_EGG)) save.story.flags.push(FLAG_PENDING_EGG)
    out.eggReady = true
  }
  if (r.cycle) {
    const e = stepEggCycle(save)
    if (e) {
      noteShinyGift(save, e) // dex Shiny : un Shiny éclos compte
      if (save.region === 'sinnoh') save.dsCounts = { ...save.dsCounts, hatched: (save.dsCounts?.hatched ?? 0) + 1 } // villa
      const t = await loadTexts()
      const c = await context()
      const name = c.nick(e)
      out.hatch = {
        text: (t?.hatch ?? tr("{STR1} vient de sortir de l'OEUF !", '{STR1} hatched from the EGG!')).replace('{STR1}', name),
        species: numOf(e),
        shiny: e.shiny,
        slot: save.party.indexOf(e),
        name,
        nickText: (t?.nick ?? tr('Veux-tu donner un surnom à {STR1} ?', 'Would you like to nickname {STR1}?')).replace('{STR1}', name)
      }
    }
  }
  return out
}
