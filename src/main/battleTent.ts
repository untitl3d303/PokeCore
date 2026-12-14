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
  EM_BATTLE_FACTORY, EM_FRONTIER_UTIL, EM_SLATEPORT_TENT, EM_VERDANTURF_TENT, FACTORY_OPPONENT_GFX, PARTY, TENT_LEVEL, VAR_OBJ_GFX_ID_0,
  VAR_TEMP_CHALLENGE_STATUS, frontierGet, frontierSet, generateOffer, generateOpponent, newTentState, pickTeam, speechText, spreadEvs,
  swapMon, type RentalMon, type SpeechWord, type TentData, type TentMonView, type TentState, type TentView
} from '@shared/battleTent'
import { gameDex } from './gameData'
import { cacheDirFor } from './mapCache'
import { activeRom } from './romStore'
import { commitSave, loadSave, writeSave } from './saveStore'
import { loadGameNames } from './frNames'
import { GEN3_NATURES } from './daycare'
import { speciesId } from './trainerBattle'
import { itemKey } from './storyOps'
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
export function rentalMon(d: TentData, r: RentalMon, uid: string): StoredMon | null {
  const m = d.mons[r.id]
  const sid = m ? speciesId(m.species) : null
  if (!m || !sid) return null
  const sp = gameDex.species.get(sid)
  const evs = spreadEvs(m.evSpread)
  const gender = sp.gender === 'M' || sp.gender === 'F' || sp.gender === 'N' ? sp.gender : r.female ? 'F' : 'M'
  const mon: StoredMon = {
    uid,
    species: sp.id,
    level: TENT_LEVEL,
    exp: expForLevel(0, TENT_LEVEL),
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
  const d = await loadTentData()
  const s = await state()
  const out: SpecialResult = { result: 0, vars: {} }
  const set = (k: number, val: number): void => {
    out.vars![k] = val
    out.result = val
  }
  if (id === EM_FRONTIER_UTIL) {
    if (v[0] === 0) set(VAR_TEMP_CHALLENGE_STATUS, s.status >= 1 && s.status <= 4 ? s.status : 0xff) // GetChallengeStatus
    else if (v[0] === 1) set(VAR_RESULT, frontierGet(s, v[1]))
    else if (v[0] === 2) frontierSet(s, v[1], v[2])
  } else if (id === EM_SLATEPORT_TENT) {
    if (!d) return null
    switch (v[0]) {
      case 0: // init : défi remis à zéro, retour à l'accueil = ici
        Object.assign(s, { status: 0, battleNum: 0, paused: 0, trainerIds: [], lastFoes: [], lobby: here ?? undefined })
        break
      case 1: set(VAR_RESULT, s.prize); break
      case 2: s.prize = v[2]; break
      case 3: // SaveSlateportTentChallenge : statut, VAR_TEMP_CHALLENGE_STATUS = 0, pause, sauvegarde (en pause : à l'accueil)
        s.status = v[1]
        s.paused = 1
        out.vars![VAR_TEMP_CHALLENGE_STATUS] = 0
        await store(s)
        await commitSave(v[1] === 2 && s.lobby ? s.lobby : here)
        return out
      case 4: s.prize = d.prize; break
      case 5: { // GiveSlateportTentPrize : le sac du jeu n'est jamais plein chez nous
        const names = await loadGameNames()
        const save = await loadSave()
        const k = itemKey(s.prize)
        if (s.prize > 0) save.items[k] = (save.items[k] ?? 0) + 1
        out.str = { 0: names?.items?.[s.prize] ?? '' }
        s.prize = 0
        save.tent = s
        await writeSave(save)
        set(VAR_RESULT, 1)
        return out
      }
      case 8: generateOpponent(d, s, Math.random); break
      case 9: s.offer = generateOffer(d, Math.random); s.team = []; break
    }
  } else if (id === EM_BATTLE_FACTORY) {
    if (v[0] === 9) s.lastFoes = s.foes // SetRentalsToOpponentParty : l'équipe battue sert à l'échange
    else if (v[0] === FACTORY_OPPONENT_GFX && d) set(VAR_OBJ_GFX_ID_0, d.objGfx[d.trainers[s.opponent]?.cls] ?? 0)
    // 10 SetPlayerAndOpponentParties (reprise) et 16 objets tenus remis : les monstres loués sont refaits à chaque combat
  } else if (id === EM_VERDANTURF_TENT && v[0] === 4) {
    const t = d?.trainers[s.opponent]
    out.str = { 3: t ? await speech(t.before) : '' } // gStringVar4, affiché par « msgbox gStringVar4 »
  } else return null
  await store(s)
  return out
}

export async function tentView(): Promise<TentView | null> {
  const d = await loadTentData()
  if (!d) return null
  const s = await state()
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
  const t = d.trainers[s.opponent]
  return { offer: (swapping ? s.team : s.offer).map(view), foes: swapping ? s.lastFoes.map(view) : [], lose: t ? await speech(t.lose) : '', texts: d.texts }
}

// Location (3 indices de l'offre) ou échange ([mon monstre, le sien]).
export async function tentPick(mode: 'rent' | 'swap', picks: number[]): Promise<boolean> {
  const s = await state()
  const ok = mode === 'rent' ? pickTeam(s, picks) : swapMon(s, picks[0], picks[1])
  if (ok) await store(s)
  return ok
}

// Dresseur adverse en cours : image et classe (image en combat, musique).
export async function tentOpponent(): Promise<{ pic: number; cls: number } | null> {
  const d = await loadTentData()
  const t = d?.trainers[(await state()).opponent]
  return d && t ? { pic: d.trainerPic[t.cls] ?? 0, cls: d.trainerClass[t.cls] ?? 0 } : null
}

export interface TentBattle {
  name: string
  cls: number // classe de dresseur (noms de battle-text.json)
  pic: number // image de dresseur
  team: StoredMon[]
  foes: StoredMon[]
}

export async function tentBattle(): Promise<TentBattle | null> {
  const d = await loadTentData()
  if (!d) return null
  const s = await state()
  const t = d.trainers[s.opponent]
  if (!t || s.team.length === 0 || s.foes.length === 0) return null
  const team = s.team.map((r, i) => rentalMon(d, r, `tent-${i}`)).filter((m): m is StoredMon => m !== null)
  const foes = s.foes.map((r, i) => rentalMon(d, r, `foe-${i}`)).filter((m): m is StoredMon => m !== null)
  return { name: t.name, cls: d.trainerClass[t.cls] ?? 0, pic: d.trainerPic[t.cls] ?? 0, team, foes }
}
