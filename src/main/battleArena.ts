// Arène de combat (Tente d'Autéquia) branchée sur le simulateur : à chaque demande « attaque » (fin de tour) le journal du
// tour est lu (Esprit, Technique), la paire de monstres est suivie ; au bout de 3 tours sans K.O. l'arbitre juge et le
// perdant est mis K.O. dans le simulateur lui-même (avant toute demande, sinon course avec les choix des deux camps).
// Logique de points : src/shared/arena.ts. Rien ne change dans le sac : les objets sont déjà refusés par la Tente.
import type { Battle } from '@pkmn/sim'
import { tr } from '@shared/lang/tr'
import { ARENA_TURNS, ArenaScore, scoreTurn, type ArenaJudgment } from '@shared/arena'
import { gameDex } from './gameData'

// Journal du jugement, écrit dans le journal du simulateur (type « arena ») : la séance de combat le montre à sa place.
export function judgmentLines(j: ArenaJudgment): string[] {
  const row = (name: string, a: number, b: number, unit = ''): string => `${name} : ${a}${unit} - ${b}${unit}`
  const end = j.verdict === 'player' ? tr('Tu gagnes la manche !', 'You win the round!') : j.verdict === 'foe' ? tr('L\'adversaire gagne la manche.', 'The opponent wins the round.') : tr('Égalité : les deux sont K.O.', 'A draw: both are knocked out.')
  return [
    tr('L\'arbitre : « C\'est fini ! Jugement ! »', 'The referee: "Time! Judgment!"'),
    row(tr('Esprit', 'Mind'), j.mind[0], j.mind[1]),
    row(tr('Technique', 'Skill'), j.skill[0], j.skill[1]),
    row(tr('Physique', 'Body'), j.body[0], j.body[1], ' %'),
    `${j.marks[0]} - ${j.marks[1]}. ${end}`
  ]
}

// Branche l'arène sur le combat. `log` : texte du jugement à insérer dans le journal.
export function installArena(battle: Battle): ArenaScore {
  const score = new ArenaScore()
  let pair: [unknown, unknown] = [null, null]
  let logPos = 0
  let fixMidTurn = false
  const damaging = (id: string): boolean => gameDex.moves.get(id).category !== 'Status'
  const makeRequest = battle.makeRequest.bind(battle)
  const turnLoop = battle.turnLoop.bind(battle)
  const fire = (type: Parameters<Battle['makeRequest']>[0]): void => makeRequest(type)

  battle.makeRequest = (type): void => {
    if (type !== 'move') return makeRequest(type)
    scoreTurn(battle.log.slice(logPos), score, damaging)
    logPos = battle.log.length
    const a = battle.sides[0].active[0]
    const b = battle.sides[1].active[0]
    if (a !== pair[0] || b !== pair[1]) {
      pair = [a, b]
      score.begin([a?.hp ?? 1, b?.hp ?? 1])
    } else score.turns++
    if (score.turns < ARENA_TURNS || !a || !b || a.hp <= 0 || b.hp <= 0) return fire('move')
    // jugement : le perdant est mis K.O. avant que personne ne choisisse
    const j = score.judge([a.hp, b.hp])
    for (const line of judgmentLines(j)) battle.add('arena', line.replace(/\|/g, '/'))
    if (j.verdict !== 'foe') b.faint()
    if (j.verdict !== 'player') a.faint()
    battle.resolveFaints({ checkWin: true })
    if (battle.ended) return
    battle.checkFainted()
    const switches = battle.sides.some((s) => s.active.some((p) => p && p.switchFlag) && battle.canSwitch(s))
    if (switches) {
      fixMidTurn = true // les remplacements reprennent le tour en cours : ni nouveau tour ni nouveaux effets de fin de tour
      return fire('switch')
    }
    return fire('move')
  }
  // Hurlement, Cyclone, Relais : « mais cela échoue » dans l'Arène (BattleScript_ButItFailed)
  const NO_ARENA = new Set(['roar', 'whirlwind', 'batonpass'])
  battle.onEvent('TryHit', battle.format, function (this: Battle, _target: unknown, source: { toString(): string }, move: { id: string }) {
    if (!NO_ARENA.has(move.id)) return undefined
    this.add('-fail', source as never)
    return false
  } as never)
  battle.turnLoop = (): void => {
    if (fixMidTurn) {
      fixMidTurn = false
      battle.midTurn = true
    }
    return turnLoop()
  }
  return score
}
