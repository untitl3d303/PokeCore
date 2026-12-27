// Trial House de Méanville, règles pures : variables de la partie, tranches des cinq dresseurs, note et niveau.
// Tranches et barème sont dans le code du jeu, sans table : repris de son fonctionnement (supposé sur la ROM FR).

/** Nos variables, gardées dans la partie. */
export const TRIAL = {
  mode: 0x7f00, // 0 solo, 1 duo
  fighting: 0x7f01, // 1 pendant un combat : la partie sait alors qui engager
  trainer: 0x7f02,
  seed: 0x7f03,
  rank: 0x7f04, // dernier niveau obtenu (0 à 6)
  points: 0x7f05, // dernière note
  valid: 0x7f06, // un résultat à montrer
  double: 0x7f07, // ce résultat était un duo
  slots: 0x7f08, // à 0x7f0b : places engagées, + 1
  species: 0x7f0c, // à 0x7f0f : équipe du dernier résultat
  stats: 0x7f10 // à 0x7f1b : ce que les cinq combats ont donné
} as const

export const TRIAL_BATTLES = 5
export const TRIAL_STATS = 12
export const UNYS_TRIAL = 'unystrial' // demandes à la partie (main/unysTrialHost)
export const TRIAL_ASK = { draw: 1, look: 2, can: 3, allowed: 4, banned: 5, stat: 6, keep: 7, cls: 8, species: 9 } as const

/** Premier dresseur et nombre de dresseurs possibles, du premier au cinquième combat. */
const RANGES = [[50, 20], [110, 50], [160, 20], [240, 30], [270, 30]] as const
export const trialRange = (battle: number): readonly [number, number] => RANGES[battle] ?? RANGES[0]

/** Ce qu'on compte : tours, changements, coups sans effet, super efficaces, peu efficaces, puis ceux de l'adversaire
 * sans effet et peu efficaces, victoires, adversaires et alliés mis K.O., PV restants (%), attaques différentes. */
export const STAT = { turns: 0, switches: 1, immune: 2, superHit: 3, weakHit: 4, foeImmune: 5, foeWeak: 6, won: 7, foeDown: 8, down: 9, hp: 10, moves: 11 } as const

export function trialScore(s: number[]): { points: number; rank: number } {
  const n = (k: keyof typeof STAT): number => s[STAT[k]] ?? 0
  const total = n('won') * 1000 + n('foeDown') * 80 + n('switches') * 5 + n('superHit') + n('foeImmune') * 5 + n('foeWeak') * 2 + n('moves') * 15
    - n('turns') * 10 - n('immune') * 10 - n('weakHit') * 2 - n('down') * 80 - (500 - n('hp'))
  const points = Math.max(0, Math.min(9999, total))
  return { points, rank: Math.min(6, Math.floor(points / 1000)) }
}

/** Ce qu'on lit du combat simulé, une fois fini. */
export interface TrialSim {
  log: readonly string[]
  turn: number
  sides: { pokemon: { hp: number; maxhp: number }[] }[]
}

/** Comptes d'un combat, le joueur étant le premier camp. */
export function trialStats(sim: TrialSim, won: boolean): number[] {
  const out = Array<number>(TRIAL_STATS).fill(0)
  const moves = new Set<string>()
  const downSlots = new Set<string>()
  let actor = ''
  let started = false
  for (let i = 0; i < sim.log.length; i++) {
    const [, kind = '', who = '', what = ''] = sim.log[i].split('|')
    if (kind === 'split') { i++; continue } // la ligne privée ; la publique suit
    const side = who.slice(0, 2)
    const slot = who.slice(0, 3)
    const mine = side === 'p1'
    if (kind === 'turn') started = true
    else if (kind === 'move') {
      actor = side
      if (mine) moves.add(what)
    } else if (kind === 'switch' && mine && started) {
      if (!downSlots.delete(slot)) out[STAT.switches]++ // remplacer un K.O. n'est pas un changement
    } else if (kind === 'faint') {
      out[mine ? STAT.down : STAT.foeDown]++
      if (mine) downSlots.add(slot)
    } else if (actor === 'p1' && side === 'p2') {
      if (kind === '-supereffective') out[STAT.superHit]++
      else if (kind === '-resisted') out[STAT.weakHit]++
      else if (kind === '-immune') out[STAT.immune]++
    } else if (actor === 'p2' && mine) {
      if (kind === '-resisted') out[STAT.foeWeak]++
      else if (kind === '-immune') out[STAT.foeImmune]++
    }
  }
  const team = sim.sides[0]?.pokemon ?? []
  const max = team.reduce((t, m) => t + m.maxhp, 0)
  out[STAT.turns] = sim.turn
  out[STAT.won] = won ? 1 : 0
  out[STAT.hp] = max ? Math.floor((team.reduce((t, m) => t + m.hp, 0) * 100) / max) : 0
  out[STAT.moves] = moves.size
  return out
}
