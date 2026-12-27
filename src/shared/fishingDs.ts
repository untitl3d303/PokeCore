// Pêche de Platine et HeartGold (30 tours par seconde), lue dans leur code : canne lancée (bruit au 10e tour, 34 tours),
// attente muette de 30 à 120 tours, « ! » au-dessus du héros, puis A dans le délai de la canne. Pas de points ni de « Ça mord ».
// A trop tôt : « ramené trop vite ». Ici tout est en tours ; la carte compte en images à 60 Hz (deux par tour).
import type { Direction } from './maps'
import type { Rod } from './fishing'

export const DS_FISH_SHEET = 4 // planche du héros qui pêche, dans les images de la carte
export const DS_NOTICE_SHEET = 1190 // bulle « ! » de la ROM (celle des dresseurs)
export const DS_CAST = { sound: 10, end: 34 }
export const DS_NO_FISH = 120
export const DS_REEL = [45, 30, 15] as const
export const DS_LANDED = 16 // canne tirée avant le message

export const dsFishDelay = (rand: (n: number) => number): number => (rand(4) + 1) * 30

/** « ! » : hauteur au-dessus de sa place à chaque tour (elle saute, puis reste). */
export const NOTICE_HOP = [6, 10, 12, 12, 10, 6, 0] as const

/** Pose de la canne au tour t : 0 à 3 (quatre tours par image). */
export type DsFishMove = 'cast' | 'bite' | 'reel'
export function dsFishPose(move: DsFishMove, t: number): number {
  if (move === 'cast') return Math.min(3, t >> 2)
  if (move === 'reel') return Math.max(0, 14 - t) >> 2
  // la canne plie : 15 -> 10 -> 15, puis trente tours sans bouger
  const k = t % 40
  return (k < 5 ? 14 - k : k < 10 ? 6 + k : 15) >> 2
}

const FIRST = { up: 0, down: 4, left: 8, right: 12 } as const
export const dsFishFrame = (dir: Direction, pose: number): number => FIRST[dir] + pose

/** Décalage du dessin, en pixels : le héros reste sur sa case quand la canne prend de la place. */
export function dsFishShift(dir: Direction, pose: number): [number, number] {
  if (dir === 'down') return [0, pose >= 2 ? 6 : 0]
  if (dir === 'left') return [pose < 2 ? 1 : -5, 0]
  if (dir === 'right') return [pose < 2 ? -1 : 5, 0]
  return [0, 0]
}

/** HeartGold, créature qui suit : chance (sur 100) que le « ! » soit au-dessus d'elle, selon son amitié. */
export const palNotice = (friendship: number): number => (friendship < 100 ? 0 : friendship < 150 ? 20 : friendship < 200 ? 30 : friendship < 250 ? 40 : 50)
/** Tours de plus pour ferrer quand elle suit (humeur ordinaire : la seule suivie par le jeu, supposé). */
export const PAL_EXTRA = [9, 6, 3] as const

export interface DsFishInfo {
  rate: number // chance que ça morde avec cette canne
  castSe: number
  noticeSe: number
  pal: number | null // HeartGold : chance du « ! » au-dessus de la créature qui suit
}
export type DsFishEnd = 'nothing' | 'early' | 'away' | 'landed'

export interface DsFishHost {
  wait: () => Promise<void> // un tour
  tick: () => Promise<boolean> // un tour ; vrai si A vient d'être pressée
  pose: (frame: number) => void
  sound: (id: number) => void
  notice: (onPal: boolean) => () => void // montre le « ! », renvoie de quoi l'enlever
  pal: boolean // une créature suit, à pied
}

/** Du lancer à la fin de l'attente ; le message et le combat viennent après. */
export async function fishDs(host: DsFishHost, info: DsFishInfo, dir: Direction, rod: Rod, rand: (n: number) => number): Promise<DsFishEnd> {
  const show = (move: DsFishMove, t: number): void => host.pose(dsFishFrame(dir, dsFishPose(move, t)))
  const caught = rand(100) < info.rate
  for (let t = 1; t <= DS_CAST.end; t++) {
    show('cast', t - 1)
    if (t === DS_CAST.sound) host.sound(info.castSe)
    await host.wait()
  }
  for (let left = caught ? dsFishDelay(rand) : DS_NO_FISH; left > 0; left--) if (await host.tick()) return 'early'
  if (!caught) return 'nothing'
  const pal = host.pal && info.pal !== null
  const hide = host.notice(pal && rand(100) < info.pal!)
  host.sound(info.noticeSe)
  try {
    const reel = DS_REEL[rod] + (pal ? PAL_EXTRA[rod] : 0)
    for (let t = 0; t < reel; t++) {
      show('bite', t)
      if (!(await host.tick())) continue
      hide()
      for (let k = 0; k < DS_LANDED; k++) {
        show('reel', k)
        await host.wait()
      }
      return 'landed'
    }
    return 'away'
  } finally {
    hide()
  }
}
