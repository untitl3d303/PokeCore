// Combats du Palais et de l'Arène de la Zone de Combat : équipe de 3 du joueur (copies, niveau 50 ou niveau ouvert comme la Tour), équipe de
// 3 de l'adversaire lue dans la ROM (ou celle du maître, argent ou or). Les règles (Palais : le monstre choisit seul selon sa nature ;
// Arène : 3 tours puis jugement) sont celles des Tentes de Vergazon et d'Autéquia.
import type { StoredMon } from '@shared/mon'
import { speechText, type TentData, type TentState, type TentView } from '@shared/battleTent'
import { LEVEL_50, LEVEL_OPEN_MIN, LVL_50, fixedIv, type FrontierData } from '@shared/frontier'
import { hallByKind, hallOf, type HallDef, type HallState } from '@shared/frontierHalls'
import { computeStats } from './dex'
import { loadGameNames } from './frNames'
import { rentalMon } from './battleTent'
import { brainMon, scaled, type TowerBattle } from './frontierTower'
import type { PalaceTable } from '@shared/palace'

export interface HallBattle extends TowerBattle {
  keep?: boolean // Fosse : les copies du défi gardent PV, PP et statut après le combat (src/main/frontierRun.ts)
  dome?: boolean // Dôme : double K.O. et dernières attaques notés après le combat
  pyramid?: boolean // Pyramide : les objets du Sac de combat servent, le dresseur battu est noté
  palace?: PalaceTable
  arena?: boolean
}

// Image et classe de combat de l'adversaire en cours (le maître : table des maîtres, sinon fiche du dresseur tiré)
export function opponentLook(d: TentData, f: FrontierData, s: TentState, h: HallDef): { name: string; cls: number; pic: number } | null {
  if (hallOf(s, h).brain) {
    const b = f.brains?.[h.facility]
    return b ? { name: b.name, cls: b.cls, pic: b.pic } : null
  }
  const tr = f.trainers[s.opponent]
  return tr ? { name: tr.name, cls: d.trainerClass[tr.cls] ?? 0, pic: d.trainerPic[tr.cls] ?? 0 } : null
}

// Équipe adverse : celle du maître (argent ou or) ou les monstres tirés pour le dresseur (IV fixes de sa fiche ; `ivFor` pour le 2e dresseur d'un double)
export function hallFoes(f: FrontierData, s: TentState, st: HallState, h: HallDef, level: number, ivFor: (i: number) => number = () => fixedIv(s.opponent)): StoredMon[] {
  if (st.brain) {
    const set = f.brainTeams?.[h.facility]?.[st.brainSymbol ?? 0] ?? []
    return set.map((b, i) => brainMon(b, level, `foe-${i}`)).filter((m): m is StoredMon => m !== null)
  }
  return s.foes
    .map((r, i) => {
      const m = rentalMon(f, r, `foe-${i}`, level)
      if (!m) return null
      const iv = ivFor(i)
      const mon: StoredMon = { ...m, ivs: { hp: iv, atk: iv, def: iv, spa: iv, spd: iv, spe: iv }, friendship: m.moves.includes('frustration') ? 0 : 255 }
      mon.currentHp = computeStats(mon)?.hp ?? 1
      return mon
    })
    .filter((m): m is StoredMon => m !== null)
}

export async function hallBattle(d: TentData, f: FrontierData, s: TentState): Promise<HallBattle | null> {
  const h = hallByKind(s.facility)
  if (!h || !s.own?.length || (h.key === 'palace' && !d.palace)) return null
  const st = hallOf(s, h)
  const lvl = s.lvlMode === 1 ? 1 : 0
  const team = s.own.map((m, i) => scaled(m, lvl, `tent-${i}`))
  const level = lvl === LVL_50 ? LEVEL_50 : Math.max(LEVEL_OPEN_MIN, ...s.own.map((m) => m.level))
  const look = opponentLook(d, f, s, h)
  if (!look) return null
  const foes = hallFoes(f, s, st, h, level)
  if (foes.length === 0) return null
  return { ...look, team, foes, double: h.key === 'palace' && st.mode === 1, ...(h.key === 'palace' ? { palace: d.palace!.table } : { arena: true }) }
}

export function hallOpponent(d: TentData, f: FrontierData, s: TentState): { pic: number; cls: number } | null {
  const h = hallByKind(s.facility)
  const look = h ? opponentLook(d, f, s, h) : null
  return look ? { pic: look.pic, cls: look.cls } : null
}

export async function hallView(d: TentData, f: FrontierData, s: TentState): Promise<TentView> {
  const h = hallByKind(s.facility)
  const tr = h && hallOf(s, h).brain ? undefined : f.trainers[s.opponent]
  const names = await loadGameNames()
  return { offer: [], foes: [], lose: tr ? speechText(tr.lose, (n) => names?.moves[n] ?? '', (n) => names?.species[n] ?? '') : '', texts: d.texts }
}
