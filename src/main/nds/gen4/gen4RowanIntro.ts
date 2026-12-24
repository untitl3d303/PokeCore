// Discours d'ouverture de Platine : images, répliques et sons, lus dans la ROM du joueur au moment de jouer.
import { unpacked, type NdsRom } from '../ndsRom'
import type { Img } from '../../../shared/dsImg'
import { ROWAN_LINES, type RowanArt } from '../../../shared/rowanIntro'
import type { RowanTvArt } from '../../../shared/rowanTv'
import { monFrames } from './gen4BattleMons'
import { buildRowanTv } from './gen4RowanTv'
import { openGen4Sound } from './gen4Sound'
import { sinnohIntroLines } from './sinnohNewGame'
import { canvas, chars, drawScreen, fill, palette, readScreen } from './gen4UiGfx'

const ARCHIVE = 'demo/intro/intro.narc'
const MEMBERS = 50
/** Créature qui sort de la Ball. */
const CREATURE = 427

// Rangs des fichiers de l'archive (même famille que l'archive de l'œuf : des rangs fixes, la forme est vérifiée).
const MAIN = { chars: 0, pal: 3, maps: [4, 5, 6, 7, 8] }
const SUB = { chars: 24, pal: 27, ball: 31 } // écran du bas : seul le fond de la Ball sert
const SPRITE_MAP = 23
const PROFESSOR = [19, 20]
const RIVAL = [21, 22]
const BOY = { run: [9, 10, 11, 12], shrink: [42, 43, 44, 45], pal: 13 }
const GIRL = { run: [14, 15, 16, 17], shrink: [46, 47, 48, 49], pal: 18 }
const BALL = { map: 40, pal: 41, chars: [32, 33, 34] }
/** La carte de la Ball vise des tuiles à partir de la 32e ; ses trois banques sont posées à la 7e, la 3e est la bonne. */
const BALL_BASE = 32
const BALL_BANK = 7
const BALL_SHOWN = BALL_BANK + 2

export interface RowanAssets {
  art: RowanArt<Img>
  texts: string[]
  sounds: { bgm: number; select: number; open: number }
  creature: number
  tv: (RowanTvArt<Img> & { bgm: number }) | null
}

function readArt(rom: NdsRom): RowanArt<Img> {
  const arc = rom.narc(ARCHIVE)
  if (arc.length < MEMBERS) throw new Error('archive du discours incomplète')
  const file = (n: number): Buffer => unpacked(arc[n])

  const background = (set: { chars: number; pal: number }, map: number, bank?: number): Img => {
    const pal = palette(file(set.pal))
    const out = canvas(256, 192)
    fill(out, 0, 0, 256, 192, pal.subarray(0, 3))
    return drawScreen(out, readScreen(file(map)), { chars: chars(file(set.chars)), pal, bank })
  }
  // une couche de personnage : la carte commune, avec ses tuiles et sa palette à lui
  const layer = (tiles: number, pal: number): Img =>
    drawScreen(canvas(256, 192), readScreen(file(SPRITE_MAP)), { chars: chars(file(tiles)), pal: palette(file(pal)), bank: 0 })

  const ball = (tiles: number): Img => {
    const own = chars(file(tiles))
    const at = Buffer.alloc(BALL_BASE * 32 + own.length)
    own.copy(at, BALL_BASE * 32)
    const src = palette(file(BALL.pal))
    const pal = new Uint8Array(16 * 16 * 4)
    pal.set(src.subarray(0, 3 * 16 * 4), BALL_BANK * 16 * 4)
    return drawScreen(canvas(256, 192), readScreen(file(BALL.map)), { chars: at, pal, bank: BALL_SHOWN })
  }

  const creature = monFrames(rom, CREATURE, false)
  if (!creature) throw new Error('créature du discours absente')
  return {
    top: MAIN.maps.map((m) => background(MAIN, m)),
    ballBack: background(SUB, SUB.ball),
    professor: layer(PROFESSOR[0], PROFESSOR[1]),
    rival: layer(RIVAL[0], RIVAL[1]),
    boy: BOY.run.map((t) => layer(t, BOY.pal)),
    girl: GIRL.run.map((t) => layer(t, GIRL.pal)),
    boyShrink: BOY.shrink.map((t) => layer(t, BOY.pal)),
    girlShrink: GIRL.shrink.map((t) => layer(t, GIRL.pal)),
    ball: BALL.chars.map(ball),
    creature: creature[0]
  }
}

/** null si la ROM n'a pas cette scène : la partie commence alors directement dans la chambre. */
export function buildRowanIntro(rom: NdsRom): RowanAssets | null {
  try {
    const texts = sinnohIntroLines(rom)
    if (!texts || texts.length !== ROWAN_LINES) return null
    const sound = openGen4Sound(rom)
    const id = (name: string): number => sound?.id(name) ?? -1
    const tv = buildRowanTv(rom)
    return {
      tv: tv && { ...tv, bgm: id('SEQ_TV_HOUSOU') },
      art: readArt(rom),
      texts,
      sounds: { bgm: id('SEQ_OPENING'), select: id('SEQ_SE_DP_SELECT'), open: id('SEQ_SE_DP_SLOT01') },
      creature: CREATURE
    }
  } catch (e) {
    console.warn('discours d’ouverture illisible', e)
    return null
  }
}
