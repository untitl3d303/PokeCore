import type { Battle } from '@pkmn/sim'
import { msg } from './gameLang'
import { attemptCatch, type Rng } from '../shared/catch'
import type { StoredMon } from '@shared/mon'
import { collectSide } from './battleSetup'
import { rulesGen } from './gameData'
import { fillText, type BattleTexts } from '@shared/battleTexts'
import { unysBallBonus, unysCatch } from '@shared/unysBattle'
import { isHealBall, sinnohBonus, type BallContext } from '@shared/sinnohBalls'
import { FRIEND, FRIEND_BALL_HAPPINESS, kurtBonus } from '@shared/johtoBalls'

export interface ThrowOutcome {
  lines: string[] // messages du journal
  captured?: StoredMon // présent si la balle a capturé le monstre
  shakes: number // secousses à animer (0 à 3)
}

// Lance une balle sur le monstre sauvage actif (côté 1) et dit ce qui se passe.
export function throwBall(
  battle: Battle,
  ball: string,
  catchRate: number,
  foe: StoredMon,
  foeLabel: string,
  trainer: string,
  rng: Rng,
  sinnoh?: { ctx: BallContext; name?: string }, // Balls de Sinnoh : taux selon la situation, soin complet
  rom?: BattleTexts['ballThrow'], // phrases de la ROM jouée (Platine)
  mon = battle.sides[1].active[0] // visé (le dernier debout de deux sauvages)
): ThrowOutcome {
  const name = sinnoh?.name ?? msg().ballNames[ball] ?? msg().ballNames.pokeball
  const lines = [rom ? fillText(rom.used.replace(/\{ITEM\}/g, () => name), { player: trainer }) : msg().throwBall(name)]
  if (!mon) return { lines, shakes: 0 }
  const status = mon.status ? String(mon.status) : undefined
  const bonus = sinnoh && sinnohBonus(ball, sinnoh.ctx, { turn: battle.turn, level: mon.level, types: mon.types })
  const g5 = sinnoh?.ctx.gen5
  // Balls de Fargas : elles changent le taux de l'espèce, d'après le monstre envoyé
  const me = battle.sides[0].active[0]
  const kurt = sinnoh && !g5 && me
    ? kurtBonus(ball, { fishing: !!sinnoh.ctx.fishing, level: me.level, species: me.species.num, gender: me.gender },
      { rate: catchRate, level: mon.level, species: mon.species.num, gender: mon.gender, baseSpeed: mon.species.baseStats.spe, weight: Math.round(mon.species.weightkg * 10) })
    : undefined
  const res = g5
    ? unysCatch({ hp: mon.hp, maxHp: mon.maxhp, catchRate, ball, status, bonus: unysBallBonus(ball, battle.turn, mon.level) ?? bonus }, g5, rng)
    : attemptCatch({ hp: mon.hp, maxHp: mon.maxhp, catchRate: kurt?.rate ?? catchRate, ball, status, bonus: kurt?.mult ?? bonus, ds: rulesGen() === 4 }, rng)
  if (!res.caught) return { lines: [...lines, rom?.fails[Math.min(3, res.shakes)] ? fillText(rom.fails[Math.min(3, res.shakes)], {}) : msg().catchFail(res.shakes)], shakes: res.shakes }
  const state = collectSide(battle, 1).find((s) => s.uid === mon.name) ?? collectSide(battle, 1)[0]
  const captured: StoredMon = {
    ...foe,
    nickname: undefined, // le surnom du combat n'est que le nom français affiché
    ball,
    originTrainer: trainer,
    caughtAt: Date.now(),
    currentHp: state?.hp ?? mon.hp,
    status: state?.status,
    pp: state?.pp ?? foe.pp
  }
  if (ball === FRIEND) captured.friendship = FRIEND_BALL_HAPPINESS
  if (sinnoh && isHealBall(ball)) Object.assign(captured, { currentHp: mon.maxhp, status: undefined, pp: undefined })
  return { lines: [...lines, rom ? fillText(rom.caught, { mon: foeLabel }) : msg().caught(foeLabel)], captured, shakes: res.shakes }
}
