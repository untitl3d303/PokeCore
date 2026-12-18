// Mixeur à baies : baies et gestes des adversaires de la salle (comportement du jeu ; les 2 tables d'octets sont retrouvées
// dans la ROM par romBlender.test.ts). Le hasard est injecté : `rnd` rend un entier de 0 à 65535 comme la console.
export type Score = 'best' | 'good' | 'miss'

export const NPC_BERRIES = 5 // Cheri, Chesto, Pecha, Rawst, Aspear (numéros de baie à partir de 0)
// 10 jeux de 3 baies : 0 à 4 si le joueur a choisi une des 5 baies des PNJ, 5 à 9 selon sa baie modulo 5
export const OPPONENT_SETS = [4, 3, 2, 0, 4, 3, 1, 0, 4, 2, 1, 0, 3, 2, 1, 0, 2, 3, 1, 3, 4, 2, 4, 0, 3, 0, 1, 4, 1, 2]
// Baies du Maître du mixeur : Spelon, Pamtre, Watmel, Durin, Belue
export const MASTER_BERRIES = [30, 31, 32, 33, 34]
export const ENIGMA_BERRY = 42

// Baies des adversaires (numéros à partir de 0), l'une après l'autre. `playerBerry` : numéro à partir de 0 ; `playerFlavors` :
// saveurs de la baie du joueur (pour la baie Enigma).
export function opponentBerries(playerBerry: number, playerFlavors: number[], opponents: number, master: boolean): number[] {
  let set = 0
  if (playerBerry === ENIGMA_BERRY) {
    for (let i = 0; i < 5; i++) if (playerFlavors[set] > playerFlavors[i]) set = i
    set += NPC_BERRIES
  } else {
    set = playerBerry
    if (set >= NPC_BERRIES) set = (set % NPC_BERRIES) + NPC_BERRIES
  }
  const out: number[] = []
  for (let i = 0; i < opponents; i++) {
    let berry = OPPONENT_SETS[set * 3 + i]
    if (master && opponents === 1) {
      berry = MASTER_BERRIES[set % MASTER_BERRIES.length]
      const diff = (playerBerry - MASTER_BERRIES[0]) & 0xffff // 16 bits non signés dans le jeu
      if (diff < MASTER_BERRIES.length) berry -= MASTER_BERRIES.length // la baie du joueur est une des leurs : le jeu précédent
    }
    out.push(berry)
  }
  return out
}

// Gestes d'un adversaire pendant une image où la flèche est dans sa zone. Rend le score tiré, ou 'wait' (rien, le geste est
// compté comme fait), ou 'miss-later' (raté après 5 images).
export type Gesture = Score | 'none' | 'miss-later'

const u8 = (n: number): number => n & 0xff

// Adversaire 1 : le jeu écrase le « parfait » aux petites vitesses (erreur de l'original gardée)
export function gestureOpponent1(speed: number, rnd: () => number): Gesture {
  const rand = u8(Math.floor(rnd() / 655))
  if (speed < 500) return 'good'
  if (speed < 1500) {
    if (rand > 80) return 'best'
    if (u8(rand - 21) < 60) return 'good'
    return rand < 10 ? 'miss-later' : 'none'
  }
  if (rand <= 90) {
    if (u8(rand - 71) < 20) return 'good'
    return rand < 30 ? 'miss-later' : 'none'
  }
  return 'best'
}

export function gestureOpponent2(speed: number, rnd: () => number): Gesture {
  const rand = u8(Math.floor(rnd() / 655))
  if (speed < 500) return rand > 66 ? 'best' : 'good'
  let out: Gesture = 'none'
  if (rand > 65) out = 'best'
  if (rand > 40 && rand <= 65) out = 'good'
  if (rand < 10) out = 'miss-later'
  return out
}

export function gestureOpponent3(speed: number, rnd: () => number): Gesture {
  const rand = u8(Math.floor(rnd() / 655))
  if (speed < 500) return rand > 88 ? 'best' : 'good'
  let out: Gesture = 'none'
  if (rand > 60) out = 'best'
  else if (rand > 55 && rand <= 60) out = 'good'
  if (rand < 5) out = 'miss-later'
  return out
}
