// Toutes les entrées en combat de Platine : l'effet choisi donne la liste de ses images, à 30 par seconde.
import { double, boss, frontier, grunt } from './special'
import { hgFilm } from './hg'
import { leader } from './leader'
import { league } from './league'
import { legendary, mythical } from './legend'
import { newScene, type Film } from './tasks'
import { trainerCaveHigh, trainerCaveLow, trainerGrassHigh, trainerGrassLow, trainerWaterHigh, trainerWaterLow } from './trainer'
import type { EncounterSpec, Scene } from './types'
import { cave, grass, water } from './wild'

export * from './types'

/** Images de jeu par seconde sur la console, hors des combats comme pendant la transition. */
export const GAME_FPS = 30

function film(s: Scene, { id, tables, hg }: EncounterSpec): Film {
  if (hg) return hgFilm(s, hg.effect, hg.tables)
  switch (id) {
    case 'herbe-bas': return grass(s, false)
    case 'herbe-haut': return grass(s, true)
    case 'eau-bas': return water(s, false)
    case 'eau-haut': return water(s, true)
    case 'grotte-bas': return cave(s, false)
    case 'grotte-haut': return cave(s, true)
    case 'd-herbe-bas': return trainerGrassLow(s)
    case 'd-herbe-haut': return trainerGrassHigh(s)
    case 'd-eau-bas': return trainerWaterLow(s)
    case 'd-eau-haut': return trainerWaterHigh(s)
    case 'd-grotte-bas': return trainerCaveLow(s)
    case 'd-grotte-haut': return trainerCaveHigh(s, tables.columns)
    case 'champion': return leader(s)
    case 'conseil': return league(s, 32, tables)
    case 'maitre': return league(s, 9, tables)
    case 'galaxie-sbire': return grunt(s, tables.balls)
    case 'galaxie-chef': return boss(s, tables.fan)
    case 'mythe': return mythical(s, tables.camera)
    case 'legende': return legendary(s)
    case 'double': return double(s)
    case 'zone': return frontier(s)
  }
}

export const encounterFrames = (spec: EncounterSpec): Scene[] => [...film(newScene(), spec)]
