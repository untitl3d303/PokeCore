// Tour de Combat de la Zone de Combat (Émeraude), côté processus principal : specials du hall (état dans save.tent.tower),
// dresseurs et équipes adverses lus dans la ROM (battle-frontier.json, extrait à la demande si le cache n'en a pas),
// combat joué avec des COPIES des monstres choisis : l'équipe du joueur ne change jamais (ni expérience, ni objets).
import { readFile, writeFile } from 'fs/promises'
import { join } from 'path'
import type { SpecialResult } from '@shared/daycare'
import type { SaveLocation, StoredMon } from '@shared/mon'
import { expForLevel } from '@shared/exp'
import { EM_BATTLE_TOWER, EM_FRONTIER_UTIL, VAR_OBJ_GFX_ID_0, speechText, type TentData, type TentState, type TentView } from '@shared/battleTent'
import {
  FACILITY_TOWER, LEVEL_50, LEVEL_OPEN_MIN, LVL_50, MAX_POINTS, MAX_STREAK, battlePoints, brainStatus, brainSymbol, fixedIv, isActive, pickTowerOpponent, setActive, setStreak,
  streakOf, towerOf, type BrainMon, type FrontierData
} from '@shared/frontier'
import { computeStats } from './dex'
import { cacheDirFor } from './mapCache'
import { activeRom, activeRomPath } from './romStore'
import { createReader } from './gbaMaps'
import { extractFrontier } from './gbaFrontier'
import { loadGameNames } from './frNames'
import { healedCopy } from './palaceTent'
import { rentalMon, loadTentData } from './battleTent'
import { MODE_MULTI } from '@shared/towerMulti'
import { MODE_LINK } from '@shared/towerLink'
import { multiCall, openLevel, trainerMons } from './frontierMulti'

const VAR_RESULT = 0x800d
let cache: { sha1: string; data: FrontierData } | null = null

export async function loadFrontier(): Promise<FrontierData | null> {
  const rom = await activeRom()
  if (!rom) return null
  if (cache?.sha1 === rom.sha1) return cache.data
  const file = join(cacheDirFor(rom.sha1), 'battle-frontier.json')
  try {
    const data = JSON.parse(await readFile(file, 'utf-8')) as FrontierData
    if (!data.brainTeams || !data.brains || !data.brainGfxAll || !data.factory || !data.pike || !data.pyramid || !data.partnerTexts) throw new Error('ancien fichier : maîtres, tables de l\'Usine, de la Fosse et de la Pyramide à relire dans la ROM')
    cache = { sha1: rom.sha1, data }
    return data
  } catch {
    // pas encore dans le cache : lu dans la ROM une fois (cache de cartes déjà fait avant l'arrivée de la Tour)
  }
  try {
    const tent = await loadTentData()
    const path = await activeRomPath()
    const data = tent && path ? extractFrontier(createReader(await readFile(path)), tent) : null
    if (!data) return null
    await writeFile(file, JSON.stringify(data)).catch(() => undefined)
    cache = { sha1: rom.sha1, data }
    return data
  } catch {
    return null
  }
}

export interface TowerCall {
  s: TentState
  d: TentData | null
  f: FrontierData | null
  v: [number, number, number]
  mode: number // VAR_FRONTIER_BATTLE_MODE
  facility: number // VAR_FRONTIER_FACILITY
  symbols: number // symboles gagnés pour cette installation
  talked?: number // VAR_LAST_TALKED (Pyramide : objet ramassé, dresseur battu)
  here: SaveLocation | null
  out: SpecialResult
  set: (k: number, val: number) => void
  save: () => Promise<SpecialResult> // SaveXChallenge : statut, pause, sauvegarde
}

// true = special traité (le résultat est dans call.out). Les installations autres que la Tour sont laissées à leur code.
export async function towerCall(id: number, c: TowerCall): Promise<boolean> {
  const { s, d, f, v, out, set } = c
  const sub = v[0]
  const inTower = s.facility === 'tower'
  const t = towerOf(s)
  if (c.mode >= 0 && c.mode <= MODE_LINK) t.mode = c.mode
  const lvl = s.lvlMode === 1 ? 1 : 0
  const streak = streakOf(t, t.mode, lvl)
  if (id === EM_FRONTIER_UTIL) {
    if (!inTower) return false
    switch (sub) {
      case 7: case 8: case 19: set(VAR_RESULT, 0); return true // fenêtre des records, émission de télé, enregistrement du combat : rien
      case 9: set(VAR_RESULT, f ? brainStatus(f, FACILITY_TOWER, t.mode, streak, c.symbols) : 0); return true
      case 10: set(VAR_RESULT, t.brain ? 1 : 0); return true
      case 11: {
        const p = f ? battlePoints(f, streak, FACILITY_TOWER, t.mode, !!t.brain) : 0
        t.bp = Math.min(MAX_POINTS, t.bp + p)
        out.str = { 0: String(p) }
        return true
      }
      case 17: {
        const next = Math.min(MAX_STREAK, streak + 1)
        if (t.mode === MODE_LINK && t.link && next > (t.records?.[MODE_LINK * 2 + lvl] ?? 0)) (t.recordMates ??= [])[lvl] = t.link.name
        setStreak(t, t.mode, lvl, next)
        return true
      }
      case 22: {
        // SetFacilityBrainObjectEvent : le prochain adversaire est Anabel, équipe d'argent ou d'or selon ses symboles
        t.brain = true
        t.brainSymbol = f ? brainSymbol(f, FACILITY_TOWER, streak, c.symbols) : 0
        if (f) set(VAR_OBJ_GFX_ID_0, f.brainGfx)
        return true
      }
    }
    return false
  }
  if (id !== EM_BATTLE_TOWER) return false
  if (sub === 3 && !inTower) return false // tower_setopponent des tentes de Vergazon et d'Autéquia
  if (inTower && (t.mode === MODE_MULTI || t.mode === MODE_LINK) && (await multiCall(c))) return true
  switch (sub) {
    case 0:
      Object.assign(s, { status: 1, battleNum: 0, paused: 0, trainerIds: [], lastFoes: [], foes: [], opponent: 0, lobby: c.here ?? undefined, facility: 'tower' })
      t.brain = false
      t.orphan = false
      if (!isActive(t, t.mode, lvl)) setStreak(t, t.mode, lvl, 0)
      return true
    case 1: // tower_get : série en cours, série active
      if (v[1] === 1) set(VAR_RESULT, streak)
      else if (v[1] === 2) set(VAR_RESULT, isActive(t, t.mode, lvl) ? 1 : 0)
      return true
    case 2: // tower_set
      if (v[1] === 1) setStreak(t, t.mode, lvl, v[2])
      else if (v[1] === 2 && !(v[2] === 0 && t.mode === MODE_LINK && t.orphan)) setActive(t, t.mode, lvl, v[2] !== 0)
      return true
    case 3: { // tower_setopponent : dresseur suivant et son image de personnage
      if (!f || !d) return true
      pickTowerOpponent(f, s, lvl, t.mode === 1 ? 4 : 3, Math.random)
      set(VAR_OBJ_GFX_ID_0, d.objGfx[f.trainers[s.opponent]?.cls] ?? 0)
      return true
    }
    case 4: // tower_setbattlewon : numéro du combat gagné (7 = série finie)
      s.battleNum++
      set(VAR_RESULT, s.battleNum)
      return true
    case 5: set(VAR_RESULT, 0); return true // rubans de victoire : pas chez nous
    case 6: Object.assign(out, await c.save()); return true
    case 7: { // tower_getopponentintro : phrase d'avant combat dans gStringVar4
      const tr = f?.trainers[s.opponent]
      const names = await loadGameNames()
      out.str = { 3: tr ? speechText(tr.before, (n) => names?.moves[n] ?? '', (n) => names?.species[n] ?? '') : '' }
      return true
    }
  }
  set(VAR_RESULT, sub === 12 ? 6 : 0) // 12 : « liens chargés » (pas de réseau, le script attend 6) ; 8-15 sinon sans effet
  return true
}

// Niveau 50 : monstre ramené / remonté au niveau 50 ; niveau ouvert : tel quel.
export function scaled(m: StoredMon, lvl: number, uid: string): StoredMon {
  const c = healedCopy(m, uid)
  if (lvl === LVL_50) {
    c.level = LEVEL_50
    c.exp = expForLevel(0, LEVEL_50)
    c.currentHp = computeStats(c)?.hp ?? c.currentHp
  }
  return c
}

export function brainMon(b: BrainMon, level: number, uid: string): StoredMon | null {
  const wrap = { mons: [{ species: b.species, moves: b.moves, item: b.item, evSpread: 0, nature: b.nature }] }
  const m = rentalMon(wrap, { id: 0, ability: 0, female: true }, uid, level)
  if (!m) return null
  const [hp, atk, def, spe, spa, spd] = b.evs
  const mon: StoredMon = { ...m, ivs: { hp: b.iv, atk: b.iv, def: b.iv, spa: b.iv, spd: b.iv, spe: b.iv }, evs: { hp, atk, def, spe, spa, spd }, friendship: b.moves.includes(218) ? 0 : 255 }
  mon.currentHp = computeStats(mon)?.hp ?? 1
  return mon
}

export interface TowerBattle {
  name: string
  cls: number
  pic: number
  team: StoredMon[]
  foes: StoredMon[]
  double: boolean
  // combat multi : second adversaire et partenaire
  multi?: { b: { name: string; cls: number; pic: number; foes: StoredMon[] }; partner: { name: string; mons: StoredMon[] } }
}

export async function towerBattle(d: TentData, f: FrontierData, s: TentState): Promise<TowerBattle | null> {
  const t = towerOf(s)
  const lvl = s.lvlMode === 1 ? 1 : 0
  if (!s.own?.length) return null
  const team = s.own.map((m, i) => scaled(m, lvl, `tent-${i}`))
  const level = openLevel(s)
  const double = t.mode === 1
  if (t.mode === MODE_MULTI) return multiBattle(d, f, s, team, level)
  if (t.brain) {
    const set = f.brainMons[t.brainSymbol ?? 0] ?? f.brainMons[0]
    const foes = set.map((b, i) => brainMon(b, level, `foe-${i}`)).filter((m): m is StoredMon => m !== null)
    return foes.length > 0 ? { name: f.brain.name, cls: d.trainerClass[0x4c] ?? f.brain.cls, pic: d.trainerPic[0x4c] ?? f.brain.pic, team, foes, double: false } : null
  }
  const tr = f.trainers[s.opponent]
  if (!tr || s.foes.length === 0) return null
  const foes = trainerMons(f, s.opponent, s.foes, level, 'foe')
  return { name: tr.name, cls: d.trainerClass[tr.cls] ?? 0, pic: d.trainerPic[tr.cls] ?? 0, team, foes, double }
}

// Combat multi : mes 2 monstres et ceux du partenaire contre les deux dresseurs.
function multiBattle(d: TentData, f: FrontierData, s: TentState, team: StoredMon[], level: number): TowerBattle | null {
  const m = towerOf(s).multi
  const a = f.trainers[s.opponent]
  const b = f.trainers[m?.foeB ?? -1]
  const p = m?.partner
  if (!a || !b || !p || s.foes.length !== 4) return null
  const side = (n: number, list: typeof s.foes, uid: string): StoredMon[] => trainerMons(f, n, list, level, uid)
  const info = (tr: typeof a): { name: string; cls: number; pic: number } => ({ name: tr.name, cls: d.trainerClass[tr.cls] ?? 0, pic: d.trainerPic[tr.cls] ?? 0 })
  return {
    ...info(a), team, foes: side(s.opponent, s.foes.slice(0, 2), 'foe'), double: false,
    multi: {
      b: { ...info(b), foes: side(m!.foeB!, s.foes.slice(2), 'foe') },
      partner: { name: f.trainers[p.trainer].name, mons: side(p.trainer, p.mons, 'ally') }
    }
  }
}

export async function towerOpponent(d: TentData, f: FrontierData, s: TentState, who?: 'b' | 'partner'): Promise<{ pic: number; cls: number } | null> {
  if (who) {
    const m = towerOf(s).multi
    const t = f.trainers[(who === 'b' ? m?.foeB : m?.partner?.trainer) ?? -1]
    return t ? { pic: d.trainerPic[t.cls] ?? 0, cls: d.trainerClass[t.cls] ?? 0 } : null
  }
  if (towerOf(s).brain) return { pic: d.trainerPic[0x4c] ?? f.brain.pic, cls: d.trainerClass[0x4c] ?? f.brain.cls }
  const tr = f.trainers[s.opponent]
  return tr ? { pic: d.trainerPic[tr.cls] ?? 0, cls: d.trainerClass[tr.cls] ?? 0 } : null
}

export async function towerView(d: TentData, f: FrontierData, s: TentState): Promise<TentView> {
  const tr = towerOf(s).brain ? undefined : f.trainers[s.opponent]
  const names = await loadGameNames()
  const multi = towerOf(s).mode === MODE_MULTI || towerOf(s).mode === MODE_LINK
  const second = multi ? f.trainers[towerOf(s).multi?.foeB ?? -1] : undefined // combat multi : les deux dresseurs battus parlent
  const lose = [tr, second].map((x) => (x ? speechText(x.lose, (n) => names?.moves[n] ?? '', (n) => names?.species[n] ?? '') : '')).filter(Boolean).join('\n\n')
  return { offer: [], foes: [], lose, texts: d.texts, ...(multi ? { multi } : {}) }
}
