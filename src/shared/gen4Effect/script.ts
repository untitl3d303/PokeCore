// Script d'animation de combat Platine : suite de mots de 4 octets signés (numéro de commande puis arguments).
// Les sauts sont relatifs au mot qui porte le décalage, en mots (logique pure).

export const OP = {
  delay: 0, waitTasks: 1, beginLoop: 2, endLoop: 3, end: 4, se: 5, blend: 8, blendDefault: 9, call: 10, ret: 11,
  setVar: 12, jumpChanceOdd: 13, jumpChance: 14, jump: 15, switchBg: 16, setBgVar: 17, restoreBg: 18, waitBgPart: 19,
  waitBg: 20, setBg: 21, sePan: 22, panSe: 23, seMove: 24, seLoop: 25, seDelay: 26, waitSe: 29, jumpIfEqual: 30,
  monToBg: 31, monFromBg: 32, switchBgSides: 34, seMoveRaw: 35, seMove2: 36, stopSe: 44, func: 45, emitter: 46,
  emitterEx: 47, emitterForMove: 48, emitterFriendly: 49, waitEmitters: 50, loadParticles: 51, unloadParticles: 53,
  extra: 55, addMonSprite: 58, removeMonSprite: 60, projection: 62, cameraFlip: 63, jumpIfSide: 64, cry: 65,
  waitCry: 66, resetVars: 67, jumpIfWeather: 70, jumpIfContest: 71, jumpIfFriendly: 72, spriteManager: 73,
  loadChar: 74, loadPltt: 75, loadCell: 76, loadAnim: 77, addSpriteFunc: 78, addSprite: 79, freeSprites: 80,
  monSpriteVisible: 81, waitButtons: 84,
  // HeartGold seul : luminosité, changement de fond à trois arguments, saut selon un mode du combat
  brightness: 85, switchBgExtra: 86, jumpIfMode: 87
} as const

/** Nombre d'arguments fixes par numéro ; -1 : longueur variable (func, extra, addSpriteFunc). */
const ARGS: readonly number[] = [
  1, 0, 1, 0, 0, 1, 0, 0, 2, 0, 1, 0, 2, 2, 2, 1, 2, 2, 2, 0, // 0-19
  0, 1, 2, 1, 5, 4, 3, 0, 0, 0, 3, 2, 1, 1, 3, 5, 5, 0, 0, 0, // 20-39
  0, 0, 0, 0, 1, -1, 3, 4, 8, 6, 0, 2, 3, 1, 0, -1, 0, 1, 4, 0, // 40-59
  1, 1, 2, 2, 3, 3, 1, 0, 1, 1, 5, 1, 1, 8, 2, 3, 2, 2, -1, 8, // 60-79
  1, 2, 3, 1, 0, 1, 3, 1 // 80-87 (85 à 87 : HeartGold)
]

/** Commandes de saut : positions des arguments qui sont des décalages. */
const JUMPS: Record<number, number[]> = { 10: [0], 13: [0, 1], 15: [0], 30: [2], 64: [1, 2], 70: [0, 1, 2, 3, 4], 71: [0], 72: [0] }

export interface G4Cmd {
  at: number // position en mots
  op: number
  args: number[]
  next: number // position de la commande suivante
}

export function wordsOf(b: Uint8Array): Int32Array {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength)
  const out = new Int32Array(b.byteLength >> 2)
  for (let i = 0; i < out.length; i++) out[i] = dv.getInt32(i * 4, true)
  return out
}

/** Commande à la position `at` ; erreur si le numéro est inconnu ou la commande coupée. */
export function readCmd(w: Int32Array, at: number): G4Cmd {
  if (at < 0 || at >= w.length) throw new Error(`script : position ${at} hors fichier`)
  const op = w[at]
  let n = ARGS[op]
  if (n === undefined) throw new Error(`script : commande inconnue ${op} à ${at}`)
  if (op === OP.func) n = 2 + w[at + 2]
  else if (op === OP.extra) n = 1 + w[at + 1]
  else if (op === OP.addSpriteFunc) n = 9 + w[at + 9]
  if (!(n >= 0) || at + 1 + n > w.length) throw new Error(`script : commande ${op} coupée à ${at}`)
  return { at, op, args: Array.from(w.subarray(at + 1, at + 1 + n)), next: at + 1 + n }
}

/** Position visée par le saut de rang `arg`. */
export const jumpTarget = (c: G4Cmd, arg: number): number => c.at + 1 + arg + c.args[arg]

/** Toutes les commandes atteignables depuis le début (contrôle et relevé des fichiers nécessaires). */
export function allCommands(w: Int32Array): G4Cmd[] {
  const seen = new Map<number, G4Cmd>()
  const todo = [0]
  while (todo.length) {
    let at = todo.pop()!
    while (at < w.length && !seen.has(at)) {
      const c = readCmd(w, at)
      seen.set(at, c)
      for (const j of JUMPS[c.op] ?? []) todo.push(jumpTarget(c, j))
      if (c.op === OP.end || c.op === OP.ret || c.op === OP.jump || c.op === OP.jumpIfSide || c.op === OP.jumpChanceOdd) break
      at = c.next
    }
  }
  return [...seen.values()].sort((a, b) => a.at - b.at)
}
