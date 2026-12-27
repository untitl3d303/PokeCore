// Discours d'ouverture de HeartGold : fonds, personnages, créature, répliques et sons, lus dans la ROM du joueur.
// `rom` = la vue rendue par asGen4. La forme de l'archive est vérifiée avant toute lecture.
import { unpacked, type NdsRom } from '../ndsRom'
import type { Img } from '../../../shared/dsImg'
import { JOHTO_LINES, type JohtoScene, type JohtoStep } from '../../../shared/johtoIntro'
import type { RowanArt } from '../../../shared/rowanIntro'
import { readNanr, readNanrMoves, sheetOf, type CellMove } from '../gen4/gen4MoveGfx'
import { openGen4Sound } from '../gen4/gen4Sound'
import { canvas, chars, drawScreen, fill, palette, readScreen } from '../gen4/gen4UiGfx'
import { hgssIntroTexts } from './hgssStart'

const ARCHIVE = 'a/1/2/0'
const MEMBERS = 67
/** Créature qui sort de la Ball. */
const CREATURE = 183

// Rangs des fichiers de l'archive : des rangs fixes, la signature de chaque type est vérifiée.
const BACK = { chars: 0, pal: 1, menu: 4, oak: 3, adventure: 8 }
const PIC_MAP = 9
const OAK = [10, 11]
const BOY = { full: 12, pal: 16, shrink: [22, 23, 24, 25] }
const GIRL = { full: 17, pal: 21, shrink: [26, 27, 28, 29] }
const BEAST = { chars: 64, pal: 63, cells: 65, anims: 66 }
/** Séquences de la créature : apparition, saut, Ball ; banque de couleurs de la Ball. */
const SEQ = { appear: 1, hop: 2, ball: 3, ballBank: 1 }

export interface JohtoAssets {
  art: RowanArt<Img>
  scene: Omit<JohtoScene, 'rival'>
  texts: string[]
  sounds: { bgm: number; oak: number; select: number; open: number; shrink: number }
  creature: number
}

function introArchive(rom: NdsRom): Buffer[] {
  const arc = rom.narc(ARCHIVE)
  if (arc.length !== MEMBERS) throw new Error('archive du discours inattendue')
  const kinds: [string, number[]][] = [
    ['RGCN', [BACK.chars, OAK[0], BOY.full, GIRL.full, ...BOY.shrink, ...GIRL.shrink, BEAST.chars]],
    ['RLCN', [BACK.pal, OAK[1], BOY.pal, GIRL.pal, BEAST.pal]],
    ['RCSN', [BACK.menu, BACK.oak, BACK.adventure, PIC_MAP]],
    ['RECN', [BEAST.cells]],
    ['RNAN', [BEAST.anims]]
  ]
  for (const [kind, list] of kinds)
    for (const n of list) if (unpacked(arc[n]).toString('latin1', 0, 4) !== kind) throw new Error(`fichier inattendu dans le discours : ${n}`)
  return arc
}

/** Au-dessus de la Ball : le bas des cellules est l'origine, placée là sur la console. */
const ORIGIN = { x: 160, y: 80 }

function readArt(rom: NdsRom): Pick<JohtoAssets, 'art' | 'scene'> {
  const arc = introArchive(rom)
  const file = (n: number): Buffer => unpacked(arc[n])
  const back = (map: number): Img => {
    const pal = palette(file(BACK.pal))
    const out = canvas(256, 192)
    fill(out, 0, 0, 256, 192, pal.subarray(0, 3))
    return drawScreen(out, readScreen(file(map)), { chars: chars(file(BACK.chars)), pal })
  }
  // une couche de personnage : la carte commune, avec ses tuiles et sa palette à lui
  const pic = (tiles: number, pal: number): Img =>
    drawScreen(canvas(256, 192), readScreen(file(PIC_MAP)), { chars: chars(file(tiles)), pal: palette(file(pal)), bank: 0 })

  const sheet = (bank: number) => sheetOf(file(BEAST.chars), file(BEAST.pal), file(BEAST.cells), file(BEAST.anims), bank)
  const anims = readNanr(file(BEAST.anims))
  if (anims.length <= SEQ.ball) throw new Error('séquences du discours absentes')
  const own = sheet(0)
  const poses = [
    own.cells[anims[SEQ.appear].frames[0].cell],
    own.cells[anims[SEQ.hop].frames[0].cell],
    sheet(SEQ.ballBank).cells[anims[SEQ.ball].frames[0].cell]
  ]
  // chaque image de la séquence : la pose, posée par rapport à l'origine de la créature
  const step = (frame: number, m: CellMove): JohtoStep => ({
    frame, sx: m.sx, sy: m.sy, time: m.time,
    x: Math.round(ORIGIN.x + m.x + poses[frame].x * m.sx),
    y: Math.round(ORIGIN.y + m.y + poses[frame].y * m.sy)
  })
  const steps = (s: number): JohtoStep[] => readNanrMoves(file(BEAST.anims), s).map((m) => step(m.cell === anims[SEQ.appear].frames[0].cell ? 0 : 1, m))
  const black = canvas(256, 192)
  fill(black, 0, 0, 256, 192, [0, 0, 0])
  const none = canvas(1, 1)
  const oak = pic(OAK[0], OAK[1])
  return {
    art: {
      top: [back(BACK.menu), back(BACK.oak), back(BACK.adventure), black],
      ballBack: none,
      ball: [],
      professor: oak,
      rival: none,
      boy: [pic(BOY.full, BOY.pal)],
      girl: [pic(GIRL.full, GIRL.pal)],
      boyShrink: BOY.shrink.map((t) => pic(t, BOY.pal)),
      girlShrink: GIRL.shrink.map((t) => pic(t, GIRL.pal)),
      creature: poses[0],
      creatures: poses
    },
    scene: {
      ball: step(2, readNanrMoves(file(BEAST.anims), SEQ.ball)[0]),
      leap: steps(SEQ.appear),
      idle: steps(SEQ.hop)
    }
  }
}

/** null si la ROM n'a pas cette scène : la question « garçon ou fille » reste alors posée dans la chambre. */
export function buildJohtoIntro(rom: NdsRom): JohtoAssets | null {
  try {
    const texts = hgssIntroTexts(rom)
    if (!texts || texts.length !== JOHTO_LINES) return null
    const sound = openGen4Sound(rom)
    const id = (name: string): number => sound?.id(name) ?? -1
    return {
      ...readArt(rom),
      texts,
      sounds: {
        bgm: id('SEQ_GS_STARTING'),
        oak: id('SEQ_GS_STARTING2'),
        select: id('SEQ_SE_DP_SELECT'),
        open: id('SEQ_SE_DP_BOWA2'),
        shrink: id('SEQ_SE_GS_HERO_SHUKUSHOU')
      },
      creature: CREATURE
    }
  } catch (e) {
    console.warn('discours d’ouverture de HeartGold illisible', e)
    return null
  }
}
