import type { PartyResult } from '@shared/battle'
import { msg } from './gameLang'
import { applyXpPolicy, NO_XP_POLICY, type XpPolicy } from '@shared/coop/xpPolicy'
import { expForLevel, expProgress, levelForExp, MAX_LEVEL } from '@shared/exp'
import { STAT_IDS, type StoredMon } from '@shared/mon'
import { gameDex, movesLearnedAt } from './gameData'
import { computeStats } from './dex'

// Les noms d'attaques sont écrits entre [[ ]] dans le journal : ils sont traduits en français plus tard (frNames.ts).
export const moveTag = (move: string): string => `[[${gameDex.moves.get(move).name}]]`

// Expérience gagnée par chaque monstre participant encore en vie (3e génération, combat sauvage).
export function expGain(expYield: number, foeLevel: number, participants: number): number {
  return Math.max(1, Math.floor((expYield * foeLevel) / (7 * Math.max(1, participants))))
}

export interface RewardIo {
  say: (text: string, stats?: { before: number[]; after: number[] }) => void
  // Demande quelle attaque oublier (0 à 3), ou -1 pour ne pas apprendre.
  ask: (p: StoredMon, move: string) => Promise<number>
  // Informe l'écran de l'état du monstre (niveau, PV, barre d'expérience).
  show: (p: StoredMon, expPct: number) => void
}

function ppOf(move: string): number {
  return gameDex.moves.get(move).pp
}

async function learn(p: StoredMon, move: string, io: RewardIo): Promise<void> {
  const name = p.nickname || p.species
  if (p.moves.includes(move)) return
  if (p.moves.length < 4) {
    p.moves.push(move)
    p.pp?.push(ppOf(move))
    io.say(msg().learned(name, moveTag(move)))
    return
  }
  io.say(msg().wantsLearn4(name, moveTag(move)))
  const forget = await io.ask(p, move)
  if (forget < 0 || forget > 3) {
    io.say(msg().notLearned(name, moveTag(move)))
    return
  }
  const old = p.moves[forget]
  p.moves[forget] = move
  if (p.pp) p.pp[forget] = ppOf(move)
  io.say(msg().forgotLearned(name, moveTag(old), moveTag(move)))
}

// Règles coop (niveau maximum, bonus de proximité) du combat en cours, posées par ipc.ts au début du combat.
let xpPolicy: XpPolicy = NO_XP_POLICY
export function setXpPolicy(p: XpPolicy): void {
  xpPolicy = p
}

// Donne l'expérience à un monstre : montées de niveau successives, stats, PV et attaques.
export async function giveExp(p: StoredMon, rawGain: number, growthRate: number, io: RewardIo): Promise<void> {
  const name = p.nickname || p.species
  if (p.level >= MAX_LEVEL) return
  const cap = xpPolicy.levelCap
  const gain = applyXpPolicy(p.level, Math.max(p.exp, expForLevel(growthRate, p.level)), rawGain, xpPolicy, expForLevel(growthRate, cap ?? MAX_LEVEL))
  if (gain <= 0) {
    if (cap !== null && p.level >= cap) io.say(msg().expCapped(name, cap))
    return
  }
  io.say(msg().expGained(name, gain))
  p.exp = Math.max(p.exp, expForLevel(growthRate, p.level)) + gain // anciennes sauvegardes : exp à 0
  const target = levelForExp(growthRate, p.exp)
  while (p.level < target) {
    io.show(p, 1) // barre pleine avant le message de niveau
    const old = computeStats(p)
    const oldMax = old?.hp ?? 0
    p.level++
    const now = computeStats(p)
    const newMax = now?.hp ?? oldMax
    // En 3e génération, les PV actuels augmentent de la différence de PV max.
    p.currentHp = Math.min(newMax, p.currentHp + Math.max(0, newMax - oldMax))
    io.say(msg().levelUp(name, p.level), old && now ? { before: STAT_IDS.map((s) => old[s]), after: STAT_IDS.map((s) => now[s]) } : undefined)
    io.show(p, p.level >= target ? expProgress(growthRate, p.level, p.exp) : 0)
    for (const move of await movesLearnedAt(p.species, p.level)) await learn(p, move, io)
  }
  io.show(p, expProgress(growthRate, p.level, p.exp))
}

// Ajoute à l'état final du combat l'expérience, le niveau et les attaques gagnés.
export function mergeRewards(party: PartyResult[], work: Map<string, StoredMon>): PartyResult[] {
  return party.map((r) => {
    const p = work.get(r.uid)
    if (!p) return r
    return { ...r, exp: p.exp, level: p.level, moves: [...p.moves] } // PV et PP : ceux du simulateur, déjà à jour (battleLevelUp.ts)
  })
}
