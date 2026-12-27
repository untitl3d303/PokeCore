// HeartGold, Champions d'Arène (effets 12 à 27) : la même mise en scène qu'à Sinnoh, avec leurs images, et le sigle
// « VS » qui tremble. Les nombres viennent des tables de la ROM.
import { leader } from '../leader'
import type { Film } from '../tasks'
import type { HgTables, Scene } from '../types'

/** Un dresseur à portrait : où il s'arrête, et les fichiers de l'archive (portrait et bandeau). */
export interface HgFace {
  x: number
  trainer: number
  face: number[] // palette, tuiles, poses, animation
  banner: number[] // palette, tuiles, carte
}

/** Conseil 4 et Maître : premier fichier du portrait, palette du bandeau, images du tremblement des visages. */
export interface HgLeagueEntry {
  face: number
  band: number
  shake: number
  trainer: number
}

export interface HgVsTables extends HgTables {
  leaders: HgFace[]
  rival: HgFace
  league: HgLeagueEntry[]
  /** Décalages successifs du sigle plein, deux images chacun. */
  vsShake: { x: number; y: number }[]
  /** Décalage horizontal de chaque pose des deux bandeaux de la Ligue. */
  bandShift: number[][]
  /** Images de jeu avant que les premières particules de la Ligue aient fini. */
  burst: number
}

export function* shaken(film: Film, shake: HgVsTables['vsShake']): Film {
  let age = 0
  for (const frame of film) {
    const at = shake[Math.floor(age++ / 2) % shake.length]
    for (const p of frame.sprites)
      if (p.img === 'vs') (p.x += at.x), (p.y += at.y)
    yield frame
  }
}

export function* leaderHg(s: Scene, effect: number, tables: HgTables): Film {
  const t = tables as HgVsTables
  const who = effect === 28 ? t.rival : t.leaders[effect - 12]
  yield* shaken(leader(s, who.x), t.vsShake)
}
