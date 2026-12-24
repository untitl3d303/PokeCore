// Cuisson des Poffins : point d'entrée unique, appelé par les scripts de la maison des Poffins.
// Choix de la baie dans le vrai Sac, marmite, résultat, puis « encore ? ». À plusieurs : laissé de côté.
import { tr } from '@shared/lang/tr'
import type { CookArt, CookDone, CookOpen } from '@shared/sinnohPoffinBox'
import { audio } from '../audio'
import type MapScene from './MapScene'
import { loadImage } from './gameText'
import { playPot } from './sinnohPoffinPot'
import { playResult, say } from './sinnohPoffinResult'
import { dsFont } from './sinnohSealsScreen'

const BERRY_POCKET = 5

export interface CookDeps {
  bagPick?: (pocket: number) => Promise<number | null>
  here: { group: number; index: number } | null // carte dont la musique reprend
}

export type CookPics = Awaited<ReturnType<typeof loadPics>>

// une image absente ou abîmée laisse un vide
const blank = (): HTMLImageElement => new Image()
const load = (src: string): Promise<HTMLImageElement> => (src ? loadImage(src).catch(blank) : Promise.resolve(blank()))

async function loadPics(a: CookArt, poffins: string[]) {
  const many = (l: string[]): Promise<HTMLImageElement[]> => Promise.all(l.map(load))
  const [back, cloth, pot, go, done, spoon, flames, batters, digits, arrows, bubbles, smoke, cakes] = await Promise.all([
    load(a.back), load(a.cloth), load(a.pot), load(a.go), load(a.done), load(a.spoon),
    many(a.flames), many(a.batters), many(a.digits), many(a.arrows), many(a.bubbles), many(a.smoke), many(poffins)
  ])
  return { back, cloth, pot, go, done, spoon, flames, batters, digits, arrows, bubbles, smoke, cakes }
}

/** `group` : 0 seul, 1 à plusieurs. Renvoie vrai si des Poffins ont été cuits. */
export async function cookPoffins(scene: MapScene, group: number, deps: CookDeps): Promise<boolean> {
  const font = await dsFont()
  if (group) {
    await say(scene, font, tr('Personne n’est là pour cuisiner avec toi.', 'There is nobody here to cook with you.'))
    return false
  }
  const first: CookOpen | null = await window.api.sinnohPoffins({ kind: 'cookOpen' })
  if (!first?.ok) {
    if (first) await say(scene, font, first.message)
    return false
  }
  const { art, names, player } = first
  const pics = await loadPics(art, first.poffins)
  let cooked = false
  let music = false
  try {
    for (;;) {
      const berry = (await deps.bagPick?.(BERRY_POCKET)) ?? null
      if (berry === null) break
      await new Promise((r) => setTimeout(r, 100)) // le Sac finit de se fermer (il rend les commandes)
      if (art.sounds.music >= 0) {
        music = true
        void audio.playSong(art.sounds.music, { loop: true })
      }
      const run = await playPot(scene, { art, pics, font, start: () => window.api.sinnohPoffins({ kind: 'cookStart', berry }).then((ok) => !!ok) })
      if (!run) break
      const done: CookDone | null = await window.api.sinnohPoffins({ kind: 'cookEnd', ...run })
      if (!done) break
      cooked ||= done.stored
      const again = await playResult(scene, { art, pics, font, done, run, name: names[done.poffin.type], player })
      if (!again) break
    }
  } finally {
    if (music && deps.here) void audio.restoreMapMusic(deps.here.group, deps.here.index)
  }
  return cooked
}
