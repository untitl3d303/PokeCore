// Images du Vol à Platine et HeartGold : l'oiseau et le héros du vol, dans l'archive des bandeaux de CS
// (data/field_cutin.narc). Rangées pareil dans les deux jeux après les bandeaux (un à Platine, deux à
// HeartGold) et leurs palettes : la place de départ se trouve à la forme des fichiers.
import type { DsFlightArt, FlightImg } from '../../../shared/dsFlight'
import { dsPng } from '../dsSprites'
import { unpacked, type NdsRom } from '../ndsRom'
import { openSdat } from '../sdat'
import { readNanr } from './gen4BattleTrainers'
import { readNcer } from './gen4Gfx'
import { cellImage, palette } from './gen4UiGfx'

interface Set { chars: number; cell: number; pal: number }

// rangs comptés depuis la fin des palettes (supposé : décompilation)
const BIRD = 2
const BOY = 8
const GIRL = 11

/** Les fichiers décompressés et le rang de leurs palettes et de leurs images. */
export function flightFiles(rom: NdsRom): { arc: Buffer[]; bird: Set; boy: Set & { anim: number }; girl: Set & { anim: number } } {
  const path = [...rom.files.keys()].find((k) => k.endsWith('field_cutin.narc'))
  if (!path) throw new Error('archive des bandeaux de CS absente')
  const arc = rom.narc(path).map((b) => unpacked(b))
  const kind = (i: number): string => arc[i]?.toString('latin1', 0, 4) ?? ''
  let pals = 0
  while (kind(pals) === 'RGCN' && kind(pals + 1) === 'RCSN' && kind(pals + 2) === 'RLCN') pals += 3 // bandeaux
  let base = pals
  while (kind(base) === 'RLCN') base++
  const hero = (at: number, pal: number): Set & { anim: number } => ({ chars: base + at, cell: base + at + 1, anim: base + at + 2, pal })
  const files = { arc, bird: { chars: base + BIRD, cell: base + BIRD + 1, pal: pals }, boy: hero(BOY, pals), girl: hero(GIRL, pals + 1) }
  for (const s of [files.bird, files.boy, files.girl])
    if (kind(s.chars) !== 'RGCN' || kind(s.cell) !== 'RECN' || kind(s.pal) !== 'RLCN') throw new Error('archive des bandeaux de CS inattendue')
  if (kind(files.boy.anim) !== 'RNAN' || kind(files.girl.anim) !== 'RNAN') throw new Error('animations du Vol absentes')
  return files
}

/** Banque de sons du jeu : HeartGold garde aussi celle de Platine dans sa ROM. */
function seqNames(rom: NdsRom): string[] {
  const path = ['gs_sound_data.sdat', 'pl_sound_data.sdat'].flatMap((n) => [...rom.files.keys()].filter((k) => k.endsWith(n)))[0]
  return path ? openSdat(rom, path).names.seq : []
}

export function readFlightArt(rom: NdsRom, girl: boolean): DsFlightArt {
  const files = flightFiles(rom)
  const { arc } = files
  const image = (set: Set, index: number): FlightImg => {
    const img = cellImage(arc[set.cell], arc[set.chars], palette(arc[set.pal]), index)
    return { png: dsPng(img), x: img.x, y: img.y }
  }
  const hero = girl ? files.girl : files.boy
  let se = -1
  try {
    se = seqNames(rom).indexOf('SEQ_SE_DP_FW019')
  } catch (e) {
    console.error('[vol] son', e)
  }
  return {
    bird: image(files.bird, 0),
    hero: readNcer(arc[hero.cell]).cells.map((c, i) => (c.oams.length ? image(hero, i) : { png: '', x: 0, y: 0 })),
    anims: readNanr(arc[hero.anim]).map((s) => s.frames),
    se
  }
}
