import type { Direction } from '@shared/maps'
import { bites, DOT_FRAMES, EM_REEL_FRAMES, emDotsRequired, emMinRounds, emMoreRounds, FISH_WAIT_FRAMES, fishFrame, putAwayAnim, type Rod } from '@shared/fishing'
import { withWords } from '@shared/lang/words'
import type { FishHost } from './fishingRun'

const DOT = '·'
const OUT_TICK = 4 // images par étape de la sortie de canne (ANIMCMD_FRAME(n, 4))

// Pêche d'Émeraude (tâche de field_player_avatar.c) : canne sortie, 1 s, tours de points (A = on a tout raté),
// « Ça mord! » puis A dans le délai pour ferrer ; plusieurs tours possibles ; « un monstre à l'hameçon ! » puis combat.
export async function runFishingEmerald(host: FishHost & { waitOrA: (frames: number) => Promise<boolean> }, dir: Direction, rod: Rod, rand: (n: number) => number): Promise<void> {
  const first = await host.fish(rod, false)
  for (let k = 0; k < 4; k++) {
    host.pose(fishFrame(dir, k))
    await host.wait(OUT_TICK)
  }
  await host.wait(FISH_WAIT_FRAMES - 4 * OUT_TICK)
  const minRounds = emMinRounds(rod, rand)
  let played = 0
  let line = ''
  // fin ratée : remontée de la canne pendant que le texte attend une touche
  const giveUp = async (text: string): Promise<void> => {
    const anim = (async () => {
      for (const [f, d] of putAwayAnim(dir)) {
        host.pose(f)
        await host.wait(d)
      }
    })()
    await host.say(text)
    await anim
    host.pose(null)
  }
  for (;;) {
    const required = emDotsRequired(played, rand)
    let n = 0
    line = ''
    host.show(line)
    for (;;) {
      if (await host.waitOrA(DOT_FRAMES)) return giveUp(played === 0 ? first.texts.nibble : first.texts.away) // A pendant les points
      if (n >= required) break
      line += DOT
      host.show(line)
      n++
    }
    // 1er tour : une chance sur deux (et seulement si l'eau a des monstres) ; tours suivants : ça mord toujours
    if (played === 0 && !bites(first.ok, rand)) return giveUp(first.texts.nibble)
    played++
    // la canne plie (images 2 / 3 en alternance) pendant « Ça mord! »
    host.show(`${line}\n${first.texts.bite ?? ''}`)
    let pressed = false
    let left = EM_REEL_FRAMES[rod]
    for (let i = 0; left > 0 && !pressed; i++) {
      host.pose(fishFrame(dir, 2 + (i % 2)))
      const step = Math.min(6, left)
      pressed = await host.waitOrA(step)
      left -= step
    }
    if (!pressed) return giveUp(first.texts.away)
    if (!emMoreRounds(rod, played, minRounds, rand)) break
  }
  const hooked = await host.fish(rod, true)
  if (!hooked.ok) return giveUp(first.texts.nibble)
  host.pose(fishFrame(dir, 3))
  await host.say(withWords(hooked.texts.hooked)) // « {PAUSE_UNTIL_PRESS} » : attend une touche
  host.pose(null)
  host.encounter()
}
