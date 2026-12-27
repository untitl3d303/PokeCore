// Dessins des autres écrans de menu de Blanc 2 (carte dresseur et badges, carte de la région, boutique, boîtes, Dex,
// évolution), avec les numéros de fichiers que le programme du jeu charge.
import { unpacked, type NdsRom } from '../ndsRom'
import { canvas, chars, cut, drawScreen, palette, readScreen, type Img } from '../gen4/gen4UiGfx'
import type { UnysMoreArt, UnysStageData } from '../../../shared/unysMoreArt'
import { cell, firstCell } from './gen5Cells'
import { files } from './gen5Screens'

/** Couches (carte, tuiles) l'une sur l'autre ; `pals` : palettes mises bout à bout [fichier, première banque]. */
function compose(arc: Buffer[], pals: [file: number, bank: number][], list: [screen: number, tiles: number, sy?: number][], width = 256, opaque = true): Img {
  const colors = new Uint8Array(256 * 4 * 2)
  for (const [f, bank] of pals) {
    const p = palette(arc[f])
    colors.set(p.subarray(0, colors.length - bank * 64), bank * 64)
  }
  const out = canvas(width, 192)
  for (let i = 0; opaque && i < width * 192; i++) out.rgba.set([colors[0], colors[1], colors[2], 255], i * 4)
  for (const [s, c, sy = 0] of list) drawScreen(out, readScreen(arc[s]), { chars: chars(arc[c]), pal: colors, eightBits: unpacked(arc[c]).readUInt32LE(28) === 4 }, 0, sy, width / 8, 24)
  return out
}

/** Un morceau d'écran à sa taille (cadre de l'équipe dans la boîte). */
function panel(arc: Buffer[], screen: number, tiles: number, pal: number): Img {
  const s = readScreen(arc[screen])
  return drawScreen(canvas(s.width * 8, s.height * 8), s, { chars: chars(arc[tiles]), pal: palette(arc[pal]) }, 0, 0, s.width, s.height)
}

/** Évolution (a/1/7/9) et éclosion (a/1/8/6) ont le même rangement : animations 6, 7 et 9, modèle 8, particules 10. */
function stageData(rom: NdsRom, path: string): UnysStageData {
  const arc = files(rom, path, 11)
  const [a6, a7, model, a9, spa] = [6, 7, 8, 9, 10].map((i) => new Uint8Array(unpacked(arc[i])))
  // nombre d'images du mouvement : après la marque « J\0AC »
  const at = Buffer.from(a6).indexOf('J\0AC', 0, 'latin1')
  return { spa, model, anims: [a9, a6, a7], frames: at < 0 ? 40 : a6[at + 4] | (a6[at + 5] << 8) }
}

export function gen5MoreArt(rom: NdsRom): UnysMoreArt<Img> {
  const card = files(rom, 'a/0/3/9', 68)
  const map = files(rom, 'a/0/8/4', 21)
  const shop = files(rom, 'a/0/5/3', 12)
  const box = files(rom, 'a/1/1/7', 95)
  const dex = files(rom, 'a/1/5/7', 131)
  // palettes du devant : une par nombre d'étoiles (fichiers 18 à 23)
  const front = (stars: number): Img => compose(card, [[18 + stars, 0]], [[47, 35], [49, 37]])
  const badges = compose(card, [[3, 0]], [[40, 29], [41, 30]])
  const boxCell = (seq: number) => cell(box[68], box[67], box[70], firstCell(box[69], seq))
  return {
    card: {
      front: [0, 1, 2, 3, 4, 5].map(front),
      // portrait du héros : les tuiles (21, 2) sur 10 x 11 de la carte 50 (garçon) ou 51 (fille), couleurs de la carte
      hero: [0, 1, 2, 3, 4, 5].map((stars) => [50, 51].map((screen) => drawScreen(canvas(80, 88), readScreen(card[screen]), { chars: chars(card[36]), pal: palette(card[18 + stars]), eightBits: unpacked(card[36]).readUInt32LE(28) === 4 }, 21, 2, 10, 11))),
      badges,
      leaders: compose(card, [[0, 0]], [[38, 28]]),
      // la suite d'images 0 à 7 des médailles : les huit badges du jeu
      icons: Array.from({ length: 8 }, (_, i) => cell(card[52], card[31], card[4], i))
    },
    region: { top: compose(map, [[1, 0]], [[15, 6]]) },
    shop: {
      bg: compose(shop, [[1, 0]], [[2, 0]]),
      // les lutins du programme : barre de choix, puis les flèches de la quantité (suites 0 et 1)
      cursor: cell(shop[9], shop[8], shop[11], firstCell(shop[10], 0)),
      up: cell(shop[6], shop[5], shop[11], firstCell(shop[7], 0)),
      down: cell(shop[6], shop[5], shop[11], firstCell(shop[7], 1))
    },
    box: {
      main: compose(box, [[4, 0]], [[0, 1], [2, 3]]),
      side: compose(box, [[7, 0]], [[5, 6]]),
      party: panel(box, 9, 12, 4),
      hand: boxCell(6),
      left: boxCell(1),
      right: boxCell(3),
      walls: Array.from({ length: 24 }, (_, i) => {
        const out = canvas(168, 160)
        const s = readScreen(box[13])
        drawScreen(out, { ...s, at: (x, y) => s.at(x, y) & 0x0fff }, { chars: chars(box[14 + i]), pal: palette(box[38 + i]) }, 0, 0, 21, 20)
        return cut(out, 0, 0, 168, 160)
      })
    },
    dex: {
      list: compose(dex, [[49, 0]], [[64, 58]]),
      side: compose(dex, [[51, 0]], [[65, 59]]),
      rows: [68, 69, 70].map((f) => cut(compose(dex, [[49, 0]], [[f, 60]], 256, false), 0, 0, 192, 24)),
      info: compose(dex, [[9, 0]], [[32, 26], [41, 26]]),
      habitat: compose(dex, [[49, 0], [50, 0]], [[115, 58], [128, 58]]),
      habitatSide: compose(dex, [[51, 0]], [[129, 59]], 256, false) // calque posé sur la carte de la région
    },
    fx: { evolution: stageData(rom, 'a/1/7/9'), hatch: stageData(rom, 'a/1/8/6') }
  }
}
