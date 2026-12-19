import type { Direction } from '@shared/maps'
import { bites, DOT_FRAMES, dotsRequired, FISH_WAIT_FRAMES, fishFrame, type FishTexts, type Rod } from '@shared/fishing'
import { runFishingEmerald } from './fishingEm'
import { withWords } from '@shared/lang/words'

// Ce dont la pêche a besoin sur la carte (fourni par MapScene).
export interface FishHost {
  wait: (frames: number) => Promise<void> // images à 60 Hz
  pose: (frame: number | null) => void // image de la planche « pêche » ; null = pose normale
  show: (text: string) => void // boîte de texte immédiate, sans attente (les points)
  say: (text: string) => Promise<void> // texte qui attend une touche
  sayAuto: (text: string) => Promise<void> // texte écrit puis enchaîné sans touche
  fish: (rod: Rod, roll: boolean) => Promise<{ ok: boolean; texts: FishTexts }>
  encounter: () => void
  waitOrA?: (frames: number) => Promise<boolean> // Émeraude : attend n images ; vrai si la touche A est pressée avant
}

// Point affiché par la tâche de pêche (0x8355D08 : 0xAF 0xFF).
const DOT = '·'
const CAST_TICK = 4 // RECONSTITUTION : images par étape du lancer (dans l'attente de 60 images de la ROM)

// Déroulé de la ROM FR (étapes 0x8355CBC) : canne sortie, 60 images, points toutes les 20 images,
// une chance sur deux que ça morde (si l'eau de la carte a des monstres), puis « monstre pris » et combat.
export async function runFishing(host: FishHost, dir: Direction, rod: Rod, rand: (n: number) => number): Promise<void> {
  if (host.waitOrA) return runFishingEmerald({ ...host, waitOrA: host.waitOrA }, dir, rod, rand)
  const first = await host.fish(rod, false)
  for (let k = 0; k < 4; k++) {
    host.pose(fishFrame(dir, k))
    await host.wait(CAST_TICK)
  }
  await host.wait(FISH_WAIT_FRAMES - 4 * CAST_TICK)
  const dots = dotsRequired(rand)
  let line = ''
  host.show(line)
  for (let i = 0; i < dots; i++) {
    await host.wait(DOT_FRAMES)
    line += DOT
    host.show(line)
  }
  await host.wait(DOT_FRAMES)
  const hooked = bites(first.ok, rand) ? await host.fish(rod, true) : null
  if (!hooked?.ok) {
    host.pose(fishFrame(dir, 0))
    await host.say(first.texts.nibble)
    host.pose(null)
    return
  }
  host.pose(fishFrame(dir, 3))
  await host.sayAuto(withWords(hooked.texts.hooked))
  host.pose(null)
  host.encounter()
}
