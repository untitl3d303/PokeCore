// Images de créature pendant une partie de Sinnoh : toujours celles de Platine, avec ou sans ROM GBA.
import type { BattleSprites } from '@shared/battle'
import type { G4Mon, G4MonSide } from '@shared/gen4Scene'
import type { MonLook } from '@shared/monLook'
import { EGG_DEX } from '@shared/team'
import { arenaSprites } from './nds/dsStore'
import { dsMonIcon, dsPng } from './nds/dsSprites'
import { gen7Icon, gen7Sprites, isGen7Num } from './n3ds/stills'
import { creatureYOffset, eggImage, SPECIES_COUNT } from './nds/gen4/gen4Creatures'
import { gen4BattleSprites, monFrames, monShadowImage, substituteImage, type MonOptions } from './nds/gen4/gen4BattleMons'
import { monBattleData, monEntryAnim } from './nds/gen4/gen4MonAnim'
import { eggIcon } from './nds/gen4/gen4Icons'
import type { NdsRom } from './nds/ndsRom'
import { platinumRom } from './sinnohData'
import { isSinnoh } from './sinnohPlay'

// Le décalage du leurre est le vide sous son dessin (comme pour une créature : ses pieds touchent le même sol).
function dollOf(rom: NdsRom, back: boolean): G4MonSide['doll'] {
  const img = substituteImage(rom, back)
  let dy = 0
  while (dy < img.height && !img.rgba.subarray((img.height - 1 - dy) * img.width * 4, (img.height - dy) * img.width * 4).some((v, i) => i % 4 === 3 && v)) dy++
  return { src: dsPng(img), dy }
}

function sceneSide(rom: NdsRom, num: number, back: boolean, o: MonOptions): G4MonSide {
  const frames = monFrames(rom, num, back, o)
  if (!frames) throw new Error(`image absente : ${num}`)
  const data = monBattleData(rom, num)
  const shade = !back && data ? monShadowImage(rom, data.shadowSize) : null
  return {
    frames: [dsPng(frames[0]), dsPng(frames[1])],
    dy: (creatureYOffset(rom, num, { ...o, back }) ?? 0) - (back ? 0 : (data?.height ?? 0)),
    shadow: shade && data ? { src: dsPng(shade), dx: data.shadowX } : null,
    anim: monEntryAnim(rom, num, back)?.steps ?? [],
    doll: dollOf(rom, back)
  }
}

function sceneMon(rom: NdsRom, num: number, shiny: boolean, o: MonOptions): G4Mon {
  return { front: sceneSide(rom, num, false, { ...o, shiny }), back: sceneSide(rom, num, true, { ...o, shiny }) }
}

const known = (num: number): boolean => Number.isInteger(num) && ((num >= 1 && num <= SPECIES_COUNT) || num === EGG_DEX)

async function romFor(num: number): Promise<NdsRom | null> {
  return isSinnoh() && !arenaSprites() && known(num) ? platinumRom() : null
}

/** null = à traiter comme ailleurs (autre région, Arène, espèce plus récente). */
export async function sinnohBattleSprites(num: number, shiny: boolean, look: MonLook = {}): Promise<BattleSprites | null> {
  if (isGen7Num(num)) return gen7Sprites(null, num, shiny, look.female === true)
  const rom = await romFor(num)
  return rom ? gen4MonSprites(rom, num, shiny, look) : null
}

/** Images de cette ROM de 4e génération ; null si elle n'a pas ce monstre. */
export function gen4MonSprites(rom: NdsRom, num: number, shiny: boolean, look: MonLook = {}): BattleSprites | null {
  if (!known(num)) return null
  try {
    if (num === EGG_DEX) {
      const egg = eggImage(rom)
      const url = egg && dsPng(egg)
      return { front: url, back: url, frontSize: 80, backSize: 80 }
    }
    const o = { female: look.female === true, form: Number(look.form) || 0, personality: look.seed }
    const sprites = gen4BattleSprites(rom, num, shiny, o)
    return look.scene ? { ...sprites, frontSize: 80, backSize: 80, gen4: sceneMon(rom, num, shiny, o) } : sprites
  } catch (e) {
    console.error(`ROM Platine, image ${num} :`, e)
    return null
  }
}

export async function sinnohMonImageIcon(num: number, form = 0): Promise<string | null> {
  if (isGen7Num(num)) return gen7Icon(num)
  const rom = await romFor(num)
  if (!rom) return null
  if (num !== EGG_DEX) return dsMonIcon(rom, num, form)
  const frames = [eggIcon(rom), eggIcon(rom, false, 1)]
  return dsPng({ width: 32, height: 64, rgba: Buffer.concat(frames.map((f) => Buffer.from(f.rgba.buffer, f.rgba.byteOffset, f.rgba.byteLength))) })
}
