// Règles de l'Arène de combat (Tente d'Autéquia en Émeraude) : chaque paire de monstres se bat 3 tours ; si personne n'est
// K.O., l'arbitre juge Esprit (attaques lancées), Technique (efficacité des attaques) et Physique (PV restants en
// pourcentage des PV du début) : le gagnant d'une catégorie marque 2 points, une égalité 1 chacun ; le perdant du total
// est mis K.O. (égalité : les deux). Logique pure ; les lignes du simulateur arrivent par src/main/battleArena.ts.
export const ARENA_TURNS = 3

// Points d'Esprit d'une attaque lancée : toute attaque qui blesse = 1, sauf counter / mirrorcoat / bide = 0 et fakeout = -1 ;
// une attaque sans dégâts = 0, sauf protect / detect / endure = -1 (table de la ROM, même règle).
const NO_MIND = new Set(['counter', 'mirrorcoat', 'bide'])
const MIND_MINUS_DAMAGING = new Set(['fakeout'])
const MIND_MINUS_STATUS = new Set(['protect', 'detect', 'endure'])

export function mindRating(moveId: string, damaging: boolean): number {
  if (damaging) return NO_MIND.has(moveId) ? 0 : MIND_MINUS_DAMAGING.has(moveId) ? -1 : 1
  return MIND_MINUS_STATUS.has(moveId) ? -1 : 0
}

// Points de Technique d'une attaque d'après ce que le simulateur écrit juste après : raté / sans effet -2, super efficace +2,
// peu efficace -1, protégé ou Abri lancé 0, sinon +1.
export function skillOf(kinds: string[], moveId: string): number {
  if (kinds.includes('-activate-protect')) return 0
  if (kinds.some((k) => k === '-miss' || k === '-fail' || k === '-immune' || k === '-notarget')) return -2
  if (moveId === 'protect' || moveId === 'detect') return 0
  if (kinds.includes('-supereffective')) return 2
  if (kinds.includes('-resisted')) return -1
  return 1
}

export type Side = 0 | 1
export type Verdict = 'player' | 'foe' | 'tie'

export interface ArenaJudgment {
  mind: [number, number]
  skill: [number, number]
  body: [number, number] // pourcentages de PV restants
  marks: [number, number] // total de points d'arbitrage (joueur, adversaire)
  verdict: Verdict
}

export class ArenaScore {
  mind: [number, number] = [0, 0]
  skill: [number, number] = [0, 0]
  hpStart: [number, number] = [1, 1]
  turns = 0

  // Nouvelle paire de monstres (InitPoints) : points remis à zéro, PV de départ notés.
  begin(hp: [number, number]): void {
    this.mind = [0, 0]
    this.skill = [0, 0]
    this.hpStart = [Math.max(1, hp[0]), Math.max(1, hp[1])]
    this.turns = 0
  }

  add(side: Side, mind: number, skill: number): void {
    this.mind[side] += mind
    this.skill[side] += skill
  }

  // Jugement : chaque catégorie, 2 points au meilleur, 1 chacun à égalité.
  judge(hp: [number, number]): ArenaJudgment {
    const body: [number, number] = [Math.floor((hp[0] * 100) / this.hpStart[0]), Math.floor((hp[1] * 100) / this.hpStart[1])]
    const marks: [number, number] = [0, 0]
    for (const [a, b] of [this.mind, this.skill, body] as [number, number][]) {
      if (a > b) marks[0] += 2
      else if (a < b) marks[1] += 2
      else {
        marks[0] += 1
        marks[1] += 1
      }
    }
    return { mind: [...this.mind], skill: [...this.skill], body, marks, verdict: marks[0] > marks[1] ? 'player' : marks[0] < marks[1] ? 'foe' : 'tie' }
  }
}

// Lecture des lignes du journal du simulateur d'un tour : points d'Esprit et de Technique de chaque attaque lancée.
// `damaging(id)` : l'attaque blesse-t-elle ? Les lignes d'une attaque vont de sa ligne « move » à la suivante.
export function scoreTurn(lines: string[], score: ArenaScore, damaging: (id: string) => boolean): void {
  let cur: { side: Side; id: string; kinds: string[] } | null = null
  const flush = (): void => {
    if (cur) score.add(cur.side, mindRating(cur.id, damaging(cur.id)), skillOf(cur.kinds, cur.id))
    cur = null
  }
  for (const line of lines) {
    const p = line.split('|')
    if (p[1] === 'move') {
      flush()
      cur = { side: p[2]?.startsWith('p1') ? 0 : 1, id: (p[3] ?? '').toLowerCase().replace(/[^a-z0-9]/g, ''), kinds: [] }
    } else if (p[1] === 'cant' || p[1] === 'turn' || p[1] === 'upkeep' || p[1] === 'switch' || p[1] === 'faint') flush()
    else if (cur && p[1]) {
      if (p[1] === '-activate' && /protect|detect/i.test(p[3] ?? '')) cur.kinds.push('-activate-protect')
      else cur.kinds.push(p[1])
    }
  }
  flush()
}
