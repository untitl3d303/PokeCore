// Le stade du tournoi mondial : ce que chaque commande de ses scripts montre, cache et anime. Morceaux 0 à 14 : ceux du
// stade (écrans 0 à 4, entrée 5 et 6, lumières 7 à 10, foule 11 à 14) ; 15 et 16 : les effets d'entrée d'un combattant.
// Les numéros de commandes sont ceux des scripts (module 7). Sans image ni fenêtre : voir unysFieldStadium.
import type { Img } from './dsImg'

export const STADIUM_ZONE = 193
export const STADIUM_FPS = 30
export const STADIUM_KEY = 10 // clé du morceau 0 parmi les mécanismes de la vue en 3D
export const STADIUM_FX = 15
export const STADIUM_BOARD = 1047
export const STADIUM_NAMES = 1060
export const STADIUM_PORTRAITS = 1052
export const STADIUM_ENTRY = 1053
export const STADIUM_INTRO = 1054
export const STADIUM_LIGHTS = 1055
export const STADIUM_CROWD = 1056

const WIPE = 60 // images de l'ouverture de l'écran avant que les noms paraissent
const CROWD = [[11], [12], [11, 12, 13], [14]]
const LIGHTS = [[7, 9], [8, 10]]
const CHAMPION = 20 // cette entrée-là se joue en deux temps

export interface StageShown {
  start: number // ms
  until?: number
}
export type Stage = Map<number, StageShown>

/** Images de l'animation d'un morceau à montrer à `ms`, rangées en `poses` poses ; -1 : rien à montrer. */
export function stagePose(play: { frames: number; from: number; start?: number; until?: number }, poses: number, ms: number): number {
  const start = play.start ?? 0
  if (ms < start || (play.until !== undefined && ms >= play.until)) return -1
  let f = Math.floor(((ms - start) * STADIUM_FPS) / 1000)
  if (f >= play.frames) f = play.from < play.frames ? play.from + ((f - play.from) % (play.frames - play.from)) : play.frames - 1
  return Math.min(poses - 1, Math.floor((f * poses) / play.frames))
}

/** Applique une commande à l'instant `now`. `frames` : durée en images d'un morceau chargé. */
export function stageCommand(stage: Stage, cmd: number, a: number, b: number, now: number, frames: (part: number) => number): void {
  const ms = (f: number): number => (f * 1000) / STADIUM_FPS
  const show = (part: number, start = now, until?: number): void => void stage.set(part, { start, until })
  const clear = (...parts: number[]): void => parts.forEach((p) => stage.delete(p))
  switch (cmd) {
    case STADIUM_NAMES: clear(0, 1, 2, 3); return // les plaques sont écrites, elles paraîtront avec les visages
    case STADIUM_PORTRAITS: { // 0 les deux, 1 le joueur, 2 l'adversaire ; sinon l'écran d'attente
      clear(0, 1, 2, 3)
      const idle = stage.get(4)
      if (a === 0) {
        show(0)
        show(1, now + ms(WIPE))
        if (idle) idle.until = now + ms(WIPE)
      } else if (a === 1 || a === 2) {
        show(2)
        show(3, now + ms(WIPE))
        clear(4)
      } else show(4)
      return
    }
    case STADIUM_ENTRY: // place (type montré, 20 : un champion), côté
      clear(STADIUM_FX, STADIUM_FX + 1)
      show(STADIUM_FX)
      if (a === CHAMPION) show(STADIUM_FX + 1, now + ms(frames(STADIUM_FX)))
      return
    case STADIUM_INTRO:
      show(5, now, now + ms(frames(5)))
      show(6, now + ms(frames(5)))
      return
    case STADIUM_LIGHTS: { // laquelle des deux, quelle paire
      const pair = LIGHTS[b === 0 ? 0 : 1]
      show(pair[a === 0 ? 1 : 0])
      clear(pair[a === 0 ? 0 : 1])
      return
    }
    case STADIUM_CROWD: for (const p of CROWD[a] ?? []) show(p)
  }
}

/** Le tableau des matchs : le fond, les colonnes de plaques de gauche et de droite (elles glissent), puis les cases. */
export interface BoardData {
  base: Img
  left: Img
  right: Img
  top: Img
}
