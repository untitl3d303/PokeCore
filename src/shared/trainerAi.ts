// Décisions « hors attaque » d'un dresseur adverse : changer de monstre ou utiliser un objet.
// Dans le jeu d'origine ce sont des fonctions compilées (AI_TrySwitchOrUseItem) ; les règles ci-dessous en sont une
// RECONSTITUTION (seuils et probabilités approximatifs). Module pur : aucune dépendance à Showdown ni à la ROM.

export type FoeCategory = 'Physical' | 'Special' | 'Status'

export interface FoeMove {
  bp: number // 0 = attaque de statut
  type: string
  accuracy: number // 0 à 100
  category: FoeCategory
  usable: boolean
}

export interface FoeMon {
  slot: number // numéro (à partir de 1) dans la commande « switch N »
  hp: number
  maxHp: number
  status: string | null // brn, par, slp, psn, tox, frz
  types: string[]
  moves: FoeMove[]
}

export interface FoeActive extends FoeMon {
  atkStage: number // crans d'Attaque et d'Atq. Spé. (-6 à +6) et de Précision
  spaStage: number
  accStage: number
}

// Objets de combat (numéro du Sac -> effet), utilisés par les dresseurs de Sinnoh au premier tour de leur monstre
export type FoeBoost = 'atk' | 'def' | 'spe' | 'accuracy' | 'spa' | 'spd' | 'mist' | 'focusenergy'
export const X_ITEMS: Record<number, FoeBoost> = { 73: 'mist', 74: 'focusenergy', 75: 'atk', 76: 'def', 77: 'spe', 78: 'accuracy', 79: 'spa', 4158: 'spd' }

export type FoeAction = { kind: 'item'; slot: number; id: number } | { kind: 'switch'; slot: number } | null

// Réglages venant de la difficulté (voir DifficultyInfo).
export interface FoeAiTuning {
  switchChance: number // probabilité de changer quand une raison existe (0 à 1)
  switchGap?: number // tours minimum entre deux changements (3 par défaut)
  smart?: boolean // Difficile / Hardcore : change aussi quand son monstre va tomber et qu'un autre encaisse mieux
  healBelow: number // l'adversaire se soigne sous cette fraction de PV
  optimal: boolean // choix optimal : ne change que si le remplaçant est clairement meilleur, soigne au mieux
}

export interface FoeContext {
  active: FoeActive
  bench: FoeMon[] // monstre encore en vie et au banc
  target: { types: string[] } // monstre du joueur
  items: number[] // objets restants du dresseur (numéros d'objets)
  boosts?: Record<number, FoeBoost> // objets de combat reconnus (absent : jamais utilisés)
  firstTurn?: boolean // le monstre actif vient d'entrer
  turn: number
  lastSwitchTurn: number // tour du dernier changement volontaire (-99 si aucun)
  switchesDone: number
  allowSwitch: boolean // le dresseur a une IA (drapeaux non nuls)
  effect: (moveType: string, defTypes: string[]) => number // 0, 0.25, 0.5, 1, 2, 4
  tuning: FoeAiTuning
  // IA smart : le joueur met le monstre actif K.O. ce tour en frappant le premier ; part des PV qu'il retirerait à chaque
  // monstre du banc (même ordre que `bench`, dégâts du simulateur)
  threatened?: boolean
  benchTaken?: number[]
}

// Objets que le dresseur sait utiliser : numéros vérifiés sur la ROM FR (noms de names.json).
export interface ItemEffect {
  heal: number // PV rendus (Infinity = tout)
  cures: string[] | 'all' // statuts guéris
}
export const FOE_ITEMS: Record<number, ItemEffect> = {
  13: { heal: 20, cures: [] }, // Potion
  14: { heal: 0, cures: ['psn', 'tox'] }, // Antidote
  15: { heal: 0, cures: ['brn'] }, // Anti-Brûle
  16: { heal: 0, cures: ['frz'] }, // Antigel
  17: { heal: 0, cures: ['slp'] }, // Réveil
  18: { heal: 0, cures: ['par'] }, // Anti-Para
  19: { heal: Infinity, cures: 'all' }, // Guérison (= Full Restore)
  20: { heal: Infinity, cures: [] }, // Max Potion
  21: { heal: 200, cures: [] }, // Hyper Potion
  22: { heal: 50, cures: [] }, // Super Potion
  23: { heal: 0, cures: 'all' } // Total Soin (= Full Heal)
}

export function itemCures(e: ItemEffect, status: string | null): boolean {
  return !!status && (e.cures === 'all' || e.cures.includes(status))
}

// Meilleur coup offensif de `m` contre des types donnés (puissance x précision x STAB x efficacité).
export function offense(m: FoeMon, defTypes: string[], effect: FoeContext['effect']): number {
  let best = 0
  for (const mv of m.moves) {
    if (!mv.usable || mv.bp <= 0) continue
    const s = mv.bp * (mv.accuracy / 100) * (m.types.includes(mv.type) ? 1.5 : 1) * effect(mv.type, defTypes)
    if (s > best) best = s
  }
  return best
}

// Efficacité du pire coup possible du joueur (ses types comme attaques) contre `m`.
function danger(m: FoeMon, target: FoeContext['target'], effect: FoeContext['effect']): number {
  return Math.max(0, ...target.types.map((t) => effect(t, m.types)))
}

// Meilleur remplaçant : bon coup contre le joueur, peu vulnérable, en bonne santé.
export function bestReplacement(c: FoeContext): { mon: FoeMon; score: number } | null {
  let best: { mon: FoeMon; score: number } | null = null
  for (const m of c.bench) {
    if (m.hp <= 0) continue
    const off = offense(m, c.target.types, c.effect)
    const d = danger(m, c.target, c.effect)
    const taken = c.benchTaken?.[c.bench.indexOf(m)]
    const def = taken !== undefined ? Math.max(0.05, 1 - taken) * 1.5 : d === 0 ? 2 : d <= 0.5 ? 1.5 : d >= 2 ? 0.5 : 1
    const health = 0.5 + 0.5 * (m.hp / Math.max(1, m.maxHp))
    const score = off * def * health
    if (!best || score > best.score) best = { mon: m, score }
  }
  return best
}

// Tous ses coups offensifs sont très peu efficaces (ou sans effet) contre le monstre du joueur.
export function allMovesBad(c: FoeContext): boolean {
  const dmg = c.active.moves.filter((m) => m.usable && m.bp > 0)
  if (dmg.length === 0) return false
  return dmg.every((m) => c.effect(m.type, c.target.types) <= 0.5)
}

// Mauvaises stats : l'attaque de son meilleur coup (ou sa précision) est tombée à -3 ou moins (-2 en mode optimal).
export function badStages(c: FoeContext): boolean {
  const lim = c.tuning.optimal ? -2 : -3
  const a = c.active
  let phys = 0
  let spec = 0
  for (const m of a.moves) {
    if (!m.usable || m.bp <= 0) continue
    const s = m.bp * c.effect(m.type, c.target.types)
    if (m.category === 'Physical') phys = Math.max(phys, s)
    else spec = Math.max(spec, s)
  }
  const main = phys >= spec ? a.atkStage : a.spaStage
  return main <= lim || a.accStage <= lim
}

function chooseItem(c: FoeContext): { slot: number; id: number } | null {
  const a = c.active
  const low = a.hp > 0 && (a.hp < a.maxHp * c.tuning.healBelow || a.hp < 20)
  let pick = null as { slot: number; id: number; waste: number } | null
  for (const [slot, id] of c.items.entries()) {
    const e = FOE_ITEMS[id]
    if (!e) continue
    const missing = a.maxHp - a.hp
    let fit: number | null = null // plus petit = meilleur
    if (e.heal > 0 && low && missing > 0) {
      // le premier objet convient en mode normal (comme le jeu) ; en mode optimal on gaspille le moins possible
      fit = c.tuning.optimal ? Math.abs(Math.min(e.heal, missing * 1.2) - missing) + (e.heal === Infinity ? 1 : 0) : slot
    } else if (e.heal === 0 && itemCures(e, a.status)) fit = slot
    if (fit !== null && (!pick || fit < pick.waste)) pick = { slot, id, waste: fit }
  }
  return pick ? { slot: pick.slot, id: pick.id } : null
}

// Un monstre du banc en bonne santé encaisserait le coup du joueur (moins de 40 % de ses PV).
export function safeSwitchIn(c: FoeContext): boolean {
  return c.bench.some((m, i) => m.hp > m.maxHp / 2 && (c.benchTaken?.[i] ?? 1) * m.maxHp < m.hp * 0.4)
}

// Décision du tour : changer de monstre, utiliser un objet, ou null (= attaquer comme d'habitude).
export function decideFoeAction(c: FoeContext, rng: () => number): FoeAction {
  if (c.allowSwitch && c.bench.length > 0 && c.turn - c.lastSwitchTurn >= (c.tuning.switchGap ?? 3) && c.switchesDone < 3 && c.active.hp > 0) {
    const threat = !!c.tuning.smart && !!c.threatened && safeSwitchIn(c)
    const reason = allMovesBad(c) || badStages(c) || threat
    if (reason && rng() < c.tuning.switchChance) {
      const rep = bestReplacement(c)
      const current = offense(c.active, c.target.types, c.effect)
      // le remplaçant doit être réellement mieux (mode optimal : nettement)
      // menacé : un remplaçant qui encaisse (safeSwitchIn) suffit, même s'il frappe moins fort
      if (rep && (threat || rep.score > current * (c.tuning.optimal ? 1.5 : 1)) && (!c.tuning.optimal || rep.mon.hp > rep.mon.maxHp / 4)) {
        return { kind: 'switch', slot: rep.mon.slot }
      }
    }
  }
  let it = chooseItem(c)
  if (!it && c.firstTurn && c.active.hp > 0) {
    const slot = c.items.findIndex((id) => !!c.boosts?.[id])
    if (slot >= 0) it = { slot, id: c.items[slot] }
  }
  return it ? { kind: 'item', slot: it.slot, id: it.id } : null
}
