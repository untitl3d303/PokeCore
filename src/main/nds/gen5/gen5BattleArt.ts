// Images de l'écran de combat de Blanc 2 : cadres de PV, boîte de texte, montée de niveau, Balls d'équipe (a/0/1/1),
// écran du bas (a/0/1/1), Sac de combat (a/0/9/8) et Équipe de combat (a/0/9/9), avec les numéros que le programme charge.
import { unpacked, type NdsRom } from '../ndsRom'
import { blit, canvas, cellImage, chars, cssColor, cut, drawScreen, palette, paint, readScreen, tile4, type Img } from '../gen4/gen4UiGfx'
import { toFontData } from '../gen4/gen4UiFont'
import type { UnysBattleArt, UnysBattleTexts, UnysGaugeFrame } from '../../../shared/unysBattleArt'
import { cell, firstCell } from './gen5Cells'
import { gen5FontFile, readGen5Font } from './gen5UiFont'
import { gen5BattleBottom } from './gen5BattleBottom'
import { gen5LineText, readGen5Text } from './gen5Text'

export const BTL_ARCHIVE = 'a/0/1/1'
const GAUGE_PAL = 0x1ae // Blanche 2 (Noire 2 : le fichier suivant)

export function btlFiles(rom: NdsRom, path: string, count: number): Buffer[] {
  const arc = rom.narc(path)
  if (arc.length !== count) throw new Error(`archive inattendue : ${path}`)
  return arc.map(unpacked)
}

const placed = (c: Img & { x: number; y: number }) => ({ img: { width: c.width, height: c.height, rgba: c.rgba }, x: c.x, y: c.y })

/** Cadre de fenêtre de 8 tuiles (sans le centre) autour d'un intérieur uni. */
function frameBox(tiles: Buffer, pal: Uint8Array, cols: number, rows: number, fill: number): Img {
  const out = canvas(cols * 8, rows * 8)
  for (let i = 0; i < out.width * out.height; i++) out.rgba.set([pal[fill * 4], pal[fill * 4 + 1], pal[fill * 4 + 2], 255], i * 4)
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      const row = y === 0 ? 0 : y === rows - 1 ? 2 : 1
      const col = x === 0 ? 0 : x === cols - 1 ? 2 : 1
      if (row === 1 && col === 1) continue
      const n = row * 3 + col
      const t = paint(tile4(tiles, n > 4 ? n - 1 : n), 8, pal)
      for (let r = 0; r < 8; r++) out.rgba.set(t.rgba.subarray(r * 32, r * 32 + 32), ((y * 8 + r) * out.width + x * 8) * 4)
    }
  return out
}

function battleTexts(rom: NdsRom): UnysBattleTexts {
  const banks = rom.narc('a/0/0/2')
  const bank = (n: number): ((i: number) => string) => {
    const lines = readGen5Text(unpacked(banks[n]))
    // les jetons de nom ({0102:0}) deviennent {0}, les sauts de ligne des espaces
    return (i) => gen5LineText(lines[i]).replace(/\{01[0-9a-f]{2}:\d\}/g, '{0}').replace(/\n/g, ' ')
  }
  const bag = bank(1)
  const party = bank(2)
  const system = bank(20)
  const ability = gen5LineText(readGen5Text(unpacked(banks[17]))[103]).replace('{0106:1}', '{0}').replace('{0102:0}', '{1}')
  return {
    abilityOf: ability.split('\n'),
    pockets: { hp: [bag(0), bag(1)], status: [bag(2), bag(3)], balls: [bag(7)], battle: bag(6).split(' ') },
    last: bag(8),
    use: bag(31),
    shift: party(21),
    summary: party(24),
    moves: party(25),
    back: party(69),
    choose: party(6),
    useOn: party(7),
    active: party(86),
    fainted: party(87),
    cannot: party(88),
    noEffect: party(91),
    which: party(104),
    stats: [...system(16).matchAll(/\s*([^{}+]+)\{[^}]*\} \+ \{[^}]*\}/g)].map((m) => m[1].trim())
  }
}

export function gen5BattleArt(rom: NdsRom): UnysBattleArt<Img> {
  const a = btlFiles(rom, BTL_ARCHIVE, 572)
  const gaugePal = palette(a[GAUGE_PAL])
  const strip = chars(a[0x1b2])
  const tile = (n: number): Img => paint(tile4(strip, n), 8, gaugePal)
  const tall = (n: number): Img => {
    const out = canvas(8, 16)
    out.rgba.set(tile(n).rgba, 0)
    out.rgba.set(tile(n + 1).rgba, 256)
    return out
  }
  const obj = (c: number, t: number) => placed(cellImage(a[c], a[t], gaugePal, 0))
  // places écrites par le jeu dans les tuiles du cadre (le nom, le sexe, le niveau)
  const gauge = (c: number, t: number, foe: boolean): UnysGaugeFrame<Img> => ({
    frame: obj(c, t),
    name: { x: foe ? -48 : -56, y: -16 },
    sex: { x: foe ? 16 : 8, y: -16 },
    level: { x: foe ? 32 : 24, y: -16 }
  })
  const textPal = palette(a[0x165])
  const levelPal = palette(a[0x1e4]).subarray(32 * 4)
  const css = (p: Uint8Array, ink: number, shadow: number) => ({ ink: cssColor(p, ink), shadow: cssColor(p, shadow), paper: null })
  const ball = (seq: number) => cell(a[0x1cd], a[0x1cb], a[0x1cc], firstCell(a[0x1ce], seq))
  const balls = (seqs: number[]): Img[] => seqs.map((s) => ball(s).img)
  // fenêtre de talent : 18x4 tuiles par côté (fichier 0x1e3), couleurs 1 et 2 de 0x1e4
  const abilityChars = chars(a[0x1e3])
  const abilityWin = [0, 1].map((side) => {
    const pal = palette(a[0x1e4]).subarray((side + 1) * 64)
    const panel = canvas(144, 32)
    for (let i = 0; i < 72; i++) blit(panel, paint(tile4(abilityChars, side * 72 + i), 8, pal), (i % 18) * 8, Math.floor(i / 18) * 8)
    return { panel, ink: css(pal, 1, 2) }
  })
  return {
    texts: battleTexts(rom),
    ability: abilityWin,
    fonts: { small: toFontData(readGen5Font(gen5FontFile(rom, 2))).data },
    white: css(gaugePal, 1, 4),
    message: css(textPal, 1, 9),
    levelText: css(levelPal, 1, 9),
    gauge: {
      player: gauge(0x1b7, 0x1b6, false),
      foe: gauge(0x1b4, 0x1b3, true),
      playerMulti: gauge(0x1bd, 0x1bc, false),
      foeMulti: gauge(0x1ba, 0x1b9, true),
      hpBar: obj(0x1c0, 0x1bf),
      expBar: obj(0x1c6, 0x1c5),
      numbers: obj(0x1c9, 0x1c8),
      hp: [0, 9, 18].map((base) => Array.from({ length: 9 }, (_, i) => tile(base + i))),
      exp: Array.from({ length: 9 }, (_, i) => tile(32 + i)),
      digits: Array.from({ length: 10 }, (_, i) => tile(41 + i)),
      male: tall(28),
      female: tall(30),
      caught: tile(27)
    },
    msgBox: frameBox(chars(a[0x164]), textPal, 32, 6, 12),
    levelBox: frameBox(chars(a[0x1eb]), levelPal, 12, 14, 12),
    balls: {
      player: balls([9, 3, 5, 4]),
      foe: balls([9, 0, 2, 1]),
      playerFrame: ball(11),
      foeFrame: ball(10),
      cell: { x: ball(3).x, y: ball(3).y }
    },
    ...gen5BattleBottom(rom, a),
    ...battleMenus(rom)
  }
}

/** Sac et Équipe du combat : fonds et boutons des deux applications. */
function battleMenus(rom: NdsRom): Pick<UnysBattleArt<Img>, 'bag' | 'party'> {
  const bag = btlFiles(rom, 'a/0/9/8', 18)
  const bagPal = palette(bag[1]) // Blanche 2 (Noire 2 : fichier 2)
  const screen = (arc: Buffer[], id: number, tiles: number, pal: Uint8Array): Img => {
    const s = readScreen(arc[id])
    const out = canvas(s.width * 8, s.height * 8)
    return drawScreen(out, s, { chars: chars(arc[tiles]), pal }, 0, 0, s.width, s.height)
  }
  const piece = (id: number) => screen(bag, id, 0, bagPal)
  const party = btlFiles(rom, 'a/0/9/9', 21)
  const partyPal = palette(party[19])
  const sprites = screen(party, 16, 18, partyPal) // planche des plaques et des boutons
  return {
    bag: { background: piece(3), pockets: [5, 6, 7, 8].map(piece), item: piece(9), back: piece(12), prev: piece(10), next: piece(11), last: piece(13) },
    party: {
      background: screen(party, 0, 18, partyPal),
      plate: cut(sprites, 128, 0, 128, 48),
      plateOn: cut(sprites, 128, 48, 128, 48),
      plateKo: cut(sprites, 128, 144, 128, 48),
      cancel: cut(sprites, 0, 192, 256, 40),
      panel: screen(party, 1, 18, partyPal)
    }
  }
}
