// Tente de combat de Poivressel : specials traités par le processus principal (état du défi dans la sauvegarde),
// monstres loués construits depuis la ROM (battle-tent.json), combat contre le dresseur tiré.
// Les monstres loués ne remplacent jamais l'équipe du joueur : ils vivent dans save.tent et ne servent qu'aux combats
// de la tente (SavePlayerParty / LoadPlayerParty restent sans effet, l'équipe n'a pas bougé).
import { readFile } from 'fs/promises'
import { join } from 'path'
import type { SpecialResult } from '@shared/daycare'
import type { SaveLocation, StoredMon } from '@shared/mon'
import { expForLevel } from '@shared/exp'
import {
  EM_BATTLE_FACTORY, EM_SPECIAL_TRAINER_BATTLE, EM_BATTLE_TOWER, EM_FALLARBOR_TENT, EM_FRONTIER_UTIL, EM_SLATEPORT_TENT, EM_VERDANTURF_TENT, FACTORY_OPPONENT_GFX,
  FRONTIER_CHECK_INELIGIBLE, PARTY, TENT_LEVEL, TOWER_SET_OPPONENT, VAR_OBJ_GFX_ID_0,
  VAR_TEMP_CHALLENGE_STATUS, frontierGet, frontierSet, generateOffer, generateOpponent, newTentState, pickTeam, speechText, spreadEvs,
  swapMon, type RentalMon, type SpeechWord, type TentData, type TentMon, type TentMonView, type TentState, type TentView
} from '@shared/battleTent'
import type { PalaceTable } from '@shared/palace'
import { checkIneligible, foeLevel, healedCopy, nextPalaceOpponent, pickOwn } from './palaceTent'
import { gameDex } from './gameData'
import { cacheDirFor } from './mapCache'
import { activeRom } from './romStore'
import { commitSave, loadSave, writeSave } from './saveStore'
import { loadGameNames } from './frNames'
import { GEN3_NATURES } from './daycare'
import { speciesId } from './trainerBattle'
import { stevenSpecial, stevenStart } from './stevenBattle'
import { SPECIAL_BATTLE_STEVEN, STEVEN_SPECIALS } from '@shared/stevenBattle'
import { itemKey } from './storyOps'
import { EM_LINK_PLAYER_GFX } from '@shared/towerLink'
import { EM_BP_GET, EM_BP_GIVE, EM_BP_TAKE, MAX_POINTS, towerOf, unpackArg } from '@shared/frontier'
import { loadFrontier, towerBattle, towerOpponent, towerView } from './frontierTower'
import { frontierCall } from './frontierRoute'
import { hallBattle, hallOpponent, hallView } from './frontierHallBattle'
import { factoryBattle, factoryPickOk, factoryView } from './frontierFactoryBattle'
import { pikeBattle } from './frontierPikeBattle'
import { pyramidBattle } from './pyramidBattle'
import { FACILITY_PYRAMID } from '@shared/frontierPyramid'
import { HALL_SPECIALS, hallByKind } from '@shared/frontierHalls'
import { domeBattle, domeKeep, domePickMons, domeView } from './frontierDomeBattle'
import type { DomeView } from '@shared/frontierDome'
import { computeStats } from './dex'

const VAR_RESULT = 0x800d
export { TENT_TRAINER } from '@shared/battleTent'

let cache: { sha1: string; data: TentData } | null = null
export async function loadTentData(): Promise<TentData | null> {
  const rom = await activeRom()
  if (!rom) return null
  if (cache?.sha1 === rom.sha1) return cache.data
  try {
    const data = JSON.parse(await readFile(join(cacheDirFor(rom.sha1), 'battle-tent.json'), 'utf-8')) as TentData
    cache = { sha1: rom.sha1, data }
    return data
  } catch {
    return null
  }
}

let moveIds: Map<number, string> | null = null
const moveId = (n: number): string | undefined => (moveIds ??= new Map(gameDex.moves.all().map((m) => [m.num, m.id]))).get(n)

// Monstre loué -> monstre du simulateur : niveau 30, IV 0, PE de la fiche, nature de la fiche, bonheur 0, objet tenu.
export function rentalMon(d: { mons: TentMon[] }, r: RentalMon, uid: string, level = TENT_LEVEL): StoredMon | null {
  const m = d.mons[r.id]
  const sid = m ? speciesId(m.species) : null
  if (!m || !sid) return null
  const sp = gameDex.species.get(sid)
  const evs = spreadEvs(m.evSpread)
  const gender = sp.gender === 'M' || sp.gender === 'F' || sp.gender === 'N' ? sp.gender : r.female ? 'F' : 'M'
  const mon: StoredMon = {
    uid,
    species: sp.id,
    level,
    exp: expForLevel(0, level),
    nature: GEN3_NATURES[m.nature] ?? 'hardy',
    ability: sp.abilities[r.ability] ?? sp.abilities[0],
    ivs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    evs: { hp: evs[0], atk: evs[1], def: evs[2], spe: evs[3], spa: evs[4], spd: evs[5] },
    moves: m.moves.map(moveId).filter((x): x is string => !!x),
    shiny: false,
    gender,
    ball: 'pokeball',
    originGame: 'emerald',
    originTrainer: '',
    caughtAt: 0,
    heldItem: m.item ? itemKey(m.item) : undefined,
    currentHp: 1,
    friendship: 0
  }
  if (mon.moves.length === 0) return null
  mon.currentHp = computeStats(mon)?.hp ?? 1
  return mon
}

// Dresseur adverse du défi en cours (Vergazon : table du Palais ; Poivressel : table de la tente).
// images de personnage du jeu (héros, héroïne) et variables d'image des salles
const GFX_BRENDAN = 0
const GFX_MAY = 89
const VAR_OBJ_GFX_ID_E = 0x401e
const VAR_OBJ_GFX_ID_F = 0x401f
export async function tentState(): Promise<TentState> {
  return state()
}
export async function storeTentState(s: TentState): Promise<void> {
  await store(s)
}
const trainerOf = (d: TentData, s: TentState): TentData['trainers'][number] | undefined =>
  (s.facility === 'palace' ? d.palace?.trainers ?? [] : s.facility === 'arena' ? d.arena?.trainers ?? [] : d.trainers)[s.opponent]

async function state(): Promise<TentState> {
  const save = await loadSave()
  return save.tent ?? newTentState()
}
async function store(s: TentState): Promise<void> {
  const save = await loadSave()
  save.tent = s
  await writeSave(save)
}

// Phrase d'un dresseur avec les noms du jeu (attaques, espèces).
async function speech(words: SpeechWord[]): Promise<string> {
  const names = await loadGameNames()
  return speechText(words, (n) => names?.moves[n] ?? '', (n) => names?.species[n] ?? '')
}

// v = VAR_0x8004, 0x8005, 0x8006 ; here = position du joueur (init : retour à l'accueil, sauvegarde).
export async function tentSpecial(id: number, v: [number, number, number], here: SaveLocation | null): Promise<SpecialResult | null> {
  const arg = id === EM_FRONTIER_UTIL || id === EM_BATTLE_TOWER || HALL_SPECIALS.includes(id) ? unpackArg(v[0]) : null // contexte de la Zone de Combat rangé par l'hôte (tentHost)
  if (arg) v = [arg.v4, v[1], v[2]]
  if (STEVEN_SPECIALS.includes(id)) return stevenSpecial(id, v) // combat multi avec Pierre (Algatia)
  if (id === EM_SPECIAL_TRAINER_BATTLE && v[0] === SPECIAL_BATTLE_STEVEN) return { result: stevenStart() ? 1 : 0, vars: {} }
  if (id === EM_LINK_PLAYER_GFX) {
    // couloir et salle de la Tour à deux : mon personnage et celui de l'ami (VAR_OBJ_GFX_ID_F / _E)
    const save = await loadSave()
    const gfx = (girl: number): number => (girl === 1 ? GFX_MAY : GFX_BRENDAN)
    const mine = gfx(save.intro?.gender ?? 0)
    return { result: 0, vars: { [VAR_OBJ_GFX_ID_F]: mine, [VAR_OBJ_GFX_ID_E]: gfx(save.tent?.tower?.link?.gender ?? 0) } }
  }
  const d = await loadTentData()
  const s = await state()
  const out: SpecialResult = { result: 0, vars: {} }
  const set = (k: number, val: number): void => {
    out.vars![k] = val
    out.result = val
  }
  if (id === EM_BP_GIVE || id === EM_BP_TAKE || id === EM_BP_GET) {
    // Points de Combat (Coin des échanges de la Zone de Combat) : sur la sauvegarde, 9999 au plus
    const t = towerOf(s)
    if (id === EM_BP_GIVE) t.bp = Math.min(MAX_POINTS, t.bp + v[0])
    else if (id === EM_BP_TAKE) t.bp = Math.max(0, t.bp - v[0])
    else set(VAR_RESULT, t.bp)
    await store(s)
    return out
  }
  const prizeOf = (): number => (s.facility === 'palace' ? (s.palacePrize ?? 0) : s.facility === 'arena' ? (s.arenaPrize ?? 0) : s.prize)
  // SaveXTentChallenge : statut, VAR_TEMP_CHALLENGE_STATUS = 0, pause, sauvegarde (en pause : à l'accueil)
  const saveChallenge = async (): Promise<SpecialResult> => {
    s.status = v[1]
    s.paused = 1
    out.vars![VAR_TEMP_CHALLENGE_STATUS] = 0
    await store(s)
    await commitSave(v[1] === 2 && s.lobby && s.facility !== 'fpike' && s.facility !== 'fpyramid' ? s.lobby : here) // Fosse : la pause reprend dans la salle à trois portes (son script de reprise)
    return out
  }
  // GiveXTentPrize : le sac du jeu n'est jamais plein chez nous
  const givePrize = async (): Promise<SpecialResult> => {
    const names = await loadGameNames()
    const save = await loadSave()
    const prize = prizeOf()
    const k = itemKey(prize)
    if (prize > 0) save.items[k] = (save.items[k] ?? 0) + 1
    out.str = { 0: names?.items?.[prize] ?? '' }
    if (s.facility === 'palace') s.palacePrize = 0
    else if (s.facility === 'arena') s.arenaPrize = 0
    else s.prize = 0
    save.tent = s
    await writeSave(save)
    set(VAR_RESULT, 1)
    return out
  }
  if (arg) {
    // Zone de Combat : Tour (frontierTower), Palais et Arène (frontierHall) : séries, Points de Combat, maîtres
    const call = { s, d, f: await loadFrontier(), v, mode: arg.mode, facility: arg.facility, symbols: arg.symbols, talked: arg.talked, here, out, set, save: saveChallenge }
    if (await frontierCall(id, call)) {
      await store(s)
      return out
    }
  }
  if (id === EM_FRONTIER_UTIL) {
    if (v[0] === 0) set(VAR_TEMP_CHALLENGE_STATUS, s.status >= 1 && s.status <= 4 ? s.status : 0xff) // GetChallengeStatus
    else if (v[0] === 1) set(VAR_RESULT, frontierGet(s, v[1]))
    else if (v[0] === 2) frontierSet(s, v[1], v[2])
    else if (v[0] === FRONTIER_CHECK_INELIGIBLE) {
      // pas assez de monstres admis : VAR_0x8004 = 1, noms des légendaires déjà capturés dans {STR1}
      s.pickFacility = arg?.facility // le choix des 3 monstres suit : Pyramide = aucun objet tenu
      const c = await checkIneligible(await loadSave(), arg?.facility === 0 && arg.mode === 1 ? 4 : arg?.facility === 0 && arg.mode >= 2 ? 2 : PARTY, arg?.facility === FACILITY_PYRAMID) // Tour : 4 monstres admis en double, 2 en multi
      out.vars![0x8004] = c.bad ? 1 : 0
      out.result = c.bad ? 1 : 0
      out.str = { 0: c.names }
    }
    // 3 SetSelectedPartyOrder, 18 objets tenus remis, 21 attaques copiées remises : l'équipe du joueur n'a pas bougé
  } else if (id === EM_BATTLE_TOWER && v[0] === TOWER_SET_OPPONENT) {
    // tower_setopponent : dresseur suivant de la tente de Vergazon / d'Autéquia et son image (VAR_OBJ_GFX_ID_0)
    const gfx = d && (s.facility === 'palace' || s.facility === 'arena') ? nextPalaceOpponent(d, s, Math.random) : null
    if (gfx !== null) set(VAR_OBJ_GFX_ID_0, gfx)
  } else if (id === EM_VERDANTURF_TENT && v[0] !== 4) {
    const p = d?.palace
    if (!p) return null
    switch (v[0]) {
      case 0: // init : défi remis à zéro, retour à l'accueil = ici
        Object.assign(s, { status: 0, battleNum: 0, paused: 0, trainerIds: [], lastFoes: [], lobby: here ?? undefined, facility: 'palace' })
        break
      case 1: set(VAR_RESULT, s.palacePrize ?? 0); break
      case 2: s.palacePrize = v[2]; break
      case 5: return saveChallenge()
      case 6: s.palacePrize = p.prize; break
      case 7: return givePrize()
    }
  } else if (id === EM_FALLARBOR_TENT) {
    const a = d?.arena
    if (!d || !a) return null
    switch (v[0]) {
      case 0: // init : défi remis à zéro, retour à l'accueil = ici
        Object.assign(s, { status: 0, battleNum: 0, paused: 0, trainerIds: [], lastFoes: [], lobby: here ?? undefined, facility: 'arena' })
        break
      case 1: set(VAR_RESULT, s.arenaPrize ?? 0); break
      case 2: s.arenaPrize = v[2]; break
      case 3: return saveChallenge()
      case 4: s.arenaPrize = a.prize; break
      case 5: return givePrize()
      case 6: out.str = { 0: trainerOf(d, s)?.name ?? '' }; break // BufferFallarborTentTrainerName : {STR1}
    }
  } else if (id === EM_SLATEPORT_TENT) {
    if (!d) return null
    switch (v[0]) {
      case 0: // init : défi remis à zéro, retour à l'accueil = ici
        Object.assign(s, { status: 0, battleNum: 0, paused: 0, trainerIds: [], lastFoes: [], lobby: here ?? undefined, facility: 'factory' })
        break
      case 1: set(VAR_RESULT, s.prize); break
      case 2: s.prize = v[2]; break
      case 3: return saveChallenge()
      case 4: s.prize = d.prize; break
      case 5: return givePrize()
      case 8: generateOpponent(d, s, Math.random); break
      case 9: s.offer = generateOffer(d, Math.random); s.team = []; break
    }
  } else if (id === EM_BATTLE_FACTORY) {
    if (v[0] === 9) s.lastFoes = s.foes // SetRentalsToOpponentParty : l'équipe battue sert à l'échange
    else if (v[0] === FACTORY_OPPONENT_GFX && d) set(VAR_OBJ_GFX_ID_0, d.objGfx[d.trainers[s.opponent]?.cls] ?? 0)
    // 10 SetPlayerAndOpponentParties (reprise) et 16 objets tenus remis : les monstres loués sont refaits à chaque combat
  } else if (id === EM_VERDANTURF_TENT) {
    // battletent_getopponentintro (sert aux trois tentes) : phrase d'avant combat du dresseur tiré
    const t = d ? trainerOf(d, s) : undefined
    out.str = { 3: t ? await speech(t.before) : '' } // gStringVar4, affiché par « msgbox gStringVar4 »
  } else return null
  await store(s)
  return out
}

export async function tentView(): Promise<TentView | null> {
  const d = await loadTentData()
  if (!d) return null
  const s = await state()
  if (s.facility === 'tower' || hallByKind(s.facility)) {
    const f = await loadFrontier()
    return f ? (s.facility === 'tower' ? towerView(d, f, s) : s.facility === 'ffactory' ? factoryView(d, f, s) : hallView(d, f, s)) : null
  }
  const names = await loadGameNames()
  const view = (r: RentalMon): TentMonView => {
    const m = d.mons[r.id]
    return {
      name: names?.species[m.species] ?? String(m.species),
      dexNum: m.species,
      level: TENT_LEVEL,
      item: m.item ? names?.items?.[m.item] ?? '' : '',
      moves: m.moves.map((n) => names?.moves[n] ?? ''),
      nature: GEN3_NATURES[m.nature] ?? ''
    }
  }
  const swapping = s.team.length === PARTY && s.lastFoes.length > 0
  const t = trainerOf(d, s)
  return { offer: (swapping ? s.team : s.offer).map(view), foes: swapping ? s.lastFoes.map(view) : [], lose: t ? await speech(t.lose) : '', texts: d.texts }
}

// Location (3 indices de l'offre) ou échange ([mon monstre, le sien]).
export async function tentPick(mode: 'rent' | 'swap' | 'own', picks: number[]): Promise<boolean> {
  const s = await state()
  if (s.facility === 'ffactory' && mode !== 'own') {
    const f = await loadFrontier() // Usine : monstres loués de la ROM, jamais deux de la même espèce
    if (!f || !factoryPickOk(f, s, mode, picks)) return false
  }
  const ok = mode === 'own' ? pickOwn(s, await loadSave(), picks) : mode === 'rent' ? pickTeam(s, picks) : swapMon(s, picks[0], picks[1])
  if (ok) await store(s)
  return ok
}

// Dôme de Combat : tableau du tournoi, fin d'un combat, choix des 2 monstres
export async function tentDomeView(): Promise<DomeView | null> {
  const d = await loadTentData()
  const f = await loadFrontier()
  return d && f ? domeView(d, f, await state()) : null
}
export async function tentDomeKeep(tied: boolean, last: { mine?: string; theirs?: string }): Promise<void> {
  const s = await state()
  domeKeep(s, tied, last)
  await store(s)
}
export async function tentDomePick(picks: number[]): Promise<boolean> {
  const s = await state()
  const ok = domePickMons(s, picks)
  if (ok) await store(s)
  return ok
}

// Dresseur adverse en cours : image et classe (image en combat, musique).
export async function tentOpponent(who?: 'b' | 'partner'): Promise<{ pic: number; cls: number } | null> {
  const d = await loadTentData()
  const s = await state()
  if (d && (s.facility === 'tower' || hallByKind(s.facility))) {
    const f = await loadFrontier()
    return f ? (s.facility === 'tower' ? towerOpponent(d, f, s, who) : hallOpponent(d, f, s)) : null
  }
  const t = d ? trainerOf(d, s) : undefined
  return d && t ? { pic: d.trainerPic[t.cls] ?? 0, cls: d.trainerClass[t.cls] ?? 0 } : null
}

export interface TentBattle {
  name: string
  cls: number // classe de dresseur (noms de battle-text.json)
  pic: number // image de dresseur
  team: StoredMon[]
  foes: StoredMon[]
  palace?: PalaceTable // Vergazon : les monstres choisissent seuls leur attaque (chances par nature lues dans la ROM)
  arena?: boolean // Autéquia : règles de l'Arène (3 tours, jugement de l'arbitre)
  double?: boolean // Tour de Combat, combat double : 4 monstres de chaque côté
  keep?: boolean // Fosse, Pyramide : PV, PP et statut des copies gardés après le combat (frontierRun)
  pyramid?: boolean // Pyramide : les objets du Sac de combat servent, le dresseur battu est noté
  dome?: boolean // Dôme : double K.O. et dernières attaques notés après le combat
  multi?: import('./frontierTower').TowerBattle['multi'] // Tour, combat multi
}

export async function tentBattle(): Promise<TentBattle | null> {
  const d = await loadTentData()
  if (!d) return null
  const s = await state()
  if (s.facility === 'tower' || hallByKind(s.facility)) {
    const f = await loadFrontier()
    return f ? (s.facility === 'tower' ? towerBattle(d, f, s) : s.facility === 'ffactory' ? factoryBattle(d, f, s) : s.facility === 'fpike' ? pikeBattle(d, f, s) : s.facility === 'fpyramid' ? pyramidBattle(d, f, s) : s.facility === 'fdome' ? domeBattle(d, f, s) : hallBattle(d, f, s)) : null
  }
  const t = trainerOf(d, s)
  if (d.palace && s.facility === 'palace') {
    if (!t || !s.own?.length || s.foes.length === 0) return null
    const level = foeLevel(s.own, TENT_LEVEL)
    const foes = s.foes.map((r, i) => rentalMon(d.palace!, r, `foe-${i}`, level)).filter((m): m is StoredMon => m !== null)
    return { name: t.name, cls: d.trainerClass[t.cls] ?? 0, pic: d.trainerPic[t.cls] ?? 0, team: s.own.map((m, i) => healedCopy(m, `tent-${i}`)), foes, palace: d.palace.table }
  }
  if (d.arena && s.facility === 'arena') {
    if (!t || !s.own?.length || s.foes.length === 0) return null
    const level = foeLevel(s.own, TENT_LEVEL)
    const foes = s.foes.map((r, i) => rentalMon(d.arena!, r, `foe-${i}`, level)).filter((m): m is StoredMon => m !== null)
    return { name: t.name, cls: d.trainerClass[t.cls] ?? 0, pic: d.trainerPic[t.cls] ?? 0, team: s.own.map((m, i) => healedCopy(m, `tent-${i}`)), foes, arena: true }
  }
  if (!t || s.team.length === 0 || s.foes.length === 0) return null
  const team = s.team.map((r, i) => rentalMon(d, r, `tent-${i}`)).filter((m): m is StoredMon => m !== null)
  const foes = s.foes.map((r, i) => rentalMon(d, r, `foe-${i}`)).filter((m): m is StoredMon => m !== null)
  return { name: t.name, cls: d.trainerClass[t.cls] ?? 0, pic: d.trainerPic[t.cls] ?? 0, team, foes }
}
