import type { Battle } from '@pkmn/sim'
import { msg } from './gameLang'
import { attemptCatch, type Rng } from '../shared/catch'
import type { StoredMon } from '@shared/mon'
import { collectSide } from './battleSetup'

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
  rng: Rng
): ThrowOutcome {
  const mon = battle.sides[1].active[0]
  const lines = [msg().throwBall(msg().ballNames[ball] ?? msg().ballNames.pokeball)]
  if (!mon) return { lines, shakes: 0 }
  const status = mon.status ? String(mon.status) : undefined
  const res = attemptCatch({ hp: mon.hp, maxHp: mon.maxhp, catchRate, ball, status }, rng)
  if (!res.caught) return { lines: [...lines, msg().catchFail(res.shakes)], shakes: res.shakes }
  const state = collectSide(battle, 1)[0]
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
  return { lines: [...lines, msg().caught(foeLabel)], captured, shakes: res.shakes }
}
