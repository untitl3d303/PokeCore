// IA des dresseurs en Difficile (« smart ») et Hardcore (« perfect ») : note de chaque attaque à partir de dégâts
// exacts calculés par le simulateur (src/main/battleAiSmart.ts). Module pur. Échelle : 100 = un coup qui retire
// tous les PV restants ; un K.O. sûr vaut plus de 1000.

export type StatusRole = 'sleep' | 'par' | 'brn' | 'tox' | 'psn' | 'confuse' | 'seed' | 'setup' | 'heal' | 'screen' | 'spikes' | 'drop' | 'weather' | 'sub' | 'other'

export interface SmartMove {
  usable: boolean
  attack: boolean // attaque qui inflige des dégâts (sinon attaque de statut)
  minDmg: number // dégâts au jet le plus bas (0 = aucun effet : immunité...)
  avgDmg: number
  accuracy: number // 0 à 100
  priority: number
  selfKo?: boolean // Destruction, Explosion
  recharge?: boolean // Ultralaser
  charge?: boolean // deux tours (Lance-Soleil sans soleil, Coud'Krâne...)
  role?: StatusRole // attaque de statut : ce qu'elle fait
  blocked?: boolean // attaque de statut sans effet ici (immunité, statut déjà posé, déjà en place, stat au maximum)
}

export interface SmartState {
  foeHp: number
  foeMaxHp: number
  targetHp: number
  targetMaxHp: number
  foeFaster: boolean // le monstre de l'IA agit avant celui du joueur (vitesse réelle)
  targetPhysical: boolean // le monstre du joueur attaque surtout en physique
  // Hardcore : meilleurs dégâts du joueur contre le monstre de l'IA (null en Difficile : pas de lecture de la menace)
  threatMin: number | null
  threatAvg: number | null
}

const STATUS_VALUE: Record<StatusRole, number> = {
  sleep: 80, par: 55, brn: 50, tox: 45, psn: 30, confuse: 25, seed: 35, setup: 50, heal: 70, screen: 30, spikes: 20, drop: 10, weather: 10, sub: 20, other: 5
}

// Le monstre de l'IA tombe ce tour avant d'agir (Hardcore seulement).
export function doomed(s: SmartState): boolean {
  return s.threatMin !== null && s.threatMin >= s.foeHp && !s.foeFaster
}

function attackScore(m: SmartMove, s: SmartState): number {
  if (m.minDmg <= 0 && m.avgDmg <= 0) return 0
  const acc = m.accuracy / 100
  const ko = m.minDmg >= s.targetHp
  // un K.O. sûr passe avant tout : le plus précis (une attaque K.O. en un coup à 30 % ne vaut presque rien), puis celui qui frappe en premier
  if (ko && !m.charge) return 1000 * acc ** 3 + (m.priority > 0 ? (s.foeFaster ? 20 : 300) : 0) - (m.selfKo ? 100 : 0) - (m.recharge ? 10 : 0)
  let v = (Math.min(m.avgDmg, s.targetHp) / Math.max(1, s.targetHp)) * 100 * acc
  if (m.charge) v *= 0.5
  if (m.recharge) v *= 0.6
  if (m.selfKo) v *= s.foeHp / s.foeMaxHp > 0.35 && !doomed(s) ? 0.15 : 0.9
  if (doomed(s) && m.priority > 0) v += 200 // il va tomber : frapper d'abord
  return v
}

function statusScore(m: SmartMove, s: SmartState): number {
  if (m.blocked || !m.role) return 0
  const hpFrac = s.foeHp / Math.max(1, s.foeMaxHp)
  const targetFrac = s.targetHp / Math.max(1, s.targetMaxHp)
  if (doomed(s) && m.priority <= 0) return 0 // il ne jouera pas
  let v = STATUS_VALUE[m.role]
  switch (m.role) {
    case 'sleep':
    case 'par':
    case 'brn':
    case 'tox':
    case 'psn':
    case 'confuse':
    case 'seed':
      if (targetFrac < 0.4) return 0 // inutile sur un monstre presque à terre
      if (m.role === 'par' && !s.foeFaster) v += 10
      if (m.role === 'brn' && s.targetPhysical) v += 15
      break
    case 'setup':
      // se renforcer seulement sans risque : la cible ne peut pas le mettre K.O. en 2 tours
      if (s.threatAvg !== null ? s.threatAvg * 2 >= s.foeHp : hpFrac < 0.7) return 0
      break
    case 'heal':
      if (hpFrac >= 0.5) return 0
      if (s.threatAvg !== null && s.threatAvg >= s.foeMaxHp * 0.5) return 0 // le soin ne suit pas les dégâts reçus
      break
    case 'screen':
    case 'sub':
      if (hpFrac < 0.5) return 0
      break
    case 'drop':
    case 'weather':
    case 'spikes':
    case 'other':
      break
  }
  return v * (m.accuracy / 100)
}

export function smartScores(moves: SmartMove[], s: SmartState): number[] {
  return moves.map((m) => (!m.usable ? -1 : m.attack ? attackScore(m, s) : statusScore(m, s)))
}

// Meilleure note (ex æquo au hasard) ; si tout vaut 0, l'attaque qui fait le plus de dégâts ; -1 si rien n'est jouable.
export function pickSmart(moves: SmartMove[], s: SmartState, rng: () => number = Math.random): number {
  const scores = smartScores(moves, s)
  const best = Math.max(...scores)
  if (best < 0) return -1
  if (best === 0) {
    const dmg = moves.map((m, i) => (m.usable ? m.avgDmg : -1))
    const top = Math.max(...dmg)
    return top < 0 ? -1 : dmg.indexOf(top)
  }
  const top = scores.map((v, i) => (v === best ? i : -1)).filter((i) => i >= 0)
  return top[Math.floor(rng() * top.length)]
}
