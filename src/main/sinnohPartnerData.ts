// Sinnoh : équipe, nom et image de dos du personnage qui combat à côté du joueur, lus dans la ROM Platine.
import type { StoredMon } from '@shared/mon'
import type { NdsRom } from './nds/ndsRom'
import type { NdsImage } from './nds/gen4/gen4Gfx'
import { readDsTrainers } from './nds/gen4/gen4TrainerData'
import { trainerBackFrames, trainerImage } from './nds/gen4/gen4Trainers'
import { encodePngRgba } from './pngRgba'
import { sinnohTrainerSetup } from './sinnohTrainers'
import { hgssBackIndex } from './nds/hgss/hgssBacks'
import { isHgss } from './nds/hgss/hgssRom'

const FRAMES = 5 // l'écran de combat attend une bande de cinq poses
const SIZE = 80
// Dresseur DS dont la classe désigne chaque vue de dos (ordre de la ROM : héros, héroïne, rival, cinq partenaires).
// Ce sont les numéros de partenaire que posent les scripts de la ROM.
const BACK_OF: readonly number[] = [613, 616, 248, 608, 609, 610, 611, 612]

export async function sinnohAlly(rom: NdsRom, trainer: number, rivalName?: string): Promise<{ name: string; mons: StoredMon[] } | null> {
  const setup = await sinnohTrainerSetup(rom, trainer, { rivalName })
  return setup ? { name: setup.name, mons: setup.foes.map((m, i) => ({ ...m, uid: `ally-${i}` })) } : null
}

/** Numéro de la vue de dos d'un partenaire ; -1 = aucune. */
export function sinnohBackIndex(rom: NdsRom, trainer: number): number {
  const { trainers } = readDsTrainers(rom)
  const cls = trainers[trainer]?.cls
  if (isHgss(rom)) return cls === undefined ? -1 : hgssBackIndex(cls)
  return cls === undefined ? -1 : BACK_OF.findIndex((id) => trainers[id]?.cls === cls)
}

/** Bande de cinq poses (PNG base64) : vue de dos, sinon le portrait de face répété ; null si ni l'un ni l'autre. */
export function sinnohAllyBack(rom: NdsRom, trainer: number): string | null {
  return backStrip(rom, sinnohBackIndex(rom, trainer), trainer)
}

/** Même bande à partir du rang de la vue de dos (`trainer` ne sert qu'au portrait de secours). */
export function backStrip(rom: NdsRom, back: number, trainer = -1): string | null {
  let frames: NdsImage[] = back < 0 ? [] : trainerBackFrames(rom, back).slice(0, FRAMES)
  if (frames.length < FRAMES) {
    const front = trainerImage(rom, readDsTrainers(rom).trainers[trainer]?.cls ?? -1)
    if (!front) return null
    frames = Array.from({ length: FRAMES }, () => front)
  }
  const strip = Buffer.alloc(SIZE * FRAMES * SIZE * 4)
  frames.forEach((img, n) => {
    for (let y = 0; y < SIZE; y++) Buffer.from(img.rgba).copy(strip, (y * SIZE * FRAMES + n * SIZE) * 4, y * SIZE * 4, (y + 1) * SIZE * 4)
  })
  return encodePngRgba(SIZE * FRAMES, SIZE, strip).toString('base64')
}
