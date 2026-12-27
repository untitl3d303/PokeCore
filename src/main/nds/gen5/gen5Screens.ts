// Images des écrans de menu de Blanc 2 (menu du bas, équipe, fiche, Sac, bandeau du lieu), lues dans sa ROM et
// composées comme le jeu : cartes de tuiles (NSCR), tuiles (NCGR), couleurs (NCLR) et poses (NCER).
import { unpacked, type NdsRom } from '../ndsRom'
import { canvas, cellImage, chars, cut, drawScreen, palette, readScreen, type Img } from '../gen4/gen4UiGfx'
import type { UnysArt } from '../../../shared/unysMenus'
import { TYPE_COLOR } from '../../../shared/battle'
import { gen5FontFile } from './gen5UiFont'
import { cell } from './gen5Cells'
import { gen5SheetArt } from './gen5SheetArt'
import { gen5BagArt } from './gen5BagArt'
import { gen5MoreArt } from './gen5MenuArt'
import { gen5BattleArt } from './gen5BattleArt'
import { gen5PlaceArt } from './gen5PlaceArt'

const MENU = 'a/0/7/0'
const PARTY = 'a/0/7/5'
const COMMON = 'a/0/8/2'

export function files(rom: NdsRom, path: string, count: number): Buffer[] {
  const arc = rom.narc(path)
  if (arc.length !== count) throw new Error(`archive inattendue : ${path}`)
  return arc.map(unpacked)
}

/** Un écran de 256x192 : des couches (carte, tuiles) l'une sur l'autre, avec la palette `pal`. */
export function layers(arc: Buffer[], pal: number, list: [screen: number, chars: number][], bank = 0): Img {
  const out = canvas(256, 192)
  const colors = palette(arc[pal]).subarray(bank * 64)
  for (let i = 0; i < 256 * 192; i++) out.rgba.set([colors[0], colors[1], colors[2], 255], i * 4)
  for (const [s, c] of list) drawScreen(out, readScreen(arc[s]), { chars: chars(arc[c]), pal: colors })
  return out
}

/** Une plaque de l'équipe (16x6 tuiles) découpée dans la carte des plaques, dans la banque de couleurs voulue. */
function plate(arc: Buffer[], sx: number, sy: number, bank?: number): Img {
  const out = canvas(128, 48)
  drawScreen(out, readScreen(arc[18]), { chars: chars(arc[12]), pal: palette(arc[6]), bank }, sx, sy, 16, 6)
  return out
}

/** Les icônes des 17 types : la banque de couleurs de chacune est celle qui donne la couleur de son type. */
function typeIcons(common: Buffer[]): Record<string, Img> {
  // ordre des numéros de type du jeu (5e génération)
  const names = ['Normal', 'Fighting', 'Flying', 'Poison', 'Ground', 'Rock', 'Bug', 'Ghost', 'Steel', 'Fire', 'Water', 'Grass', 'Electric', 'Psychic', 'Ice', 'Dragon', 'Dark']
  const pal = palette(common[33])
  return Object.fromEntries(
    names.map((name, t) => {
      const want = [1, 3, 5].map((i) => parseInt(TYPE_COLOR[name].slice(i, i + 2), 16))
      const shots = [0, 1, 2].map((bank) => cellImage(common[59], common[34 + t], pal, 0, bank))
      // distance de la couleur la plus répandue de l'icône (son fond) à la couleur attendue
      const off = (img: Img): number => {
        const count = new Map<string, number>()
        for (let i = 0; i < img.rgba.length; i += 4) {
          if (!img.rgba[i + 3]) continue
          const key = img.rgba.subarray(i, i + 3).join()
          count.set(key, (count.get(key) ?? 0) + 1)
        }
        const main = [...count].sort((a, b) => b[1] - a[1])[0]?.[0].split(',').map(Number) ?? [0, 0, 0]
        return main.reduce((s, v, k) => s + (v - want[k]) ** 2, 0)
      }
      return [name, shots.sort((a, b) => off(a) - off(b))[0]]
    })
  )
}

/** `arc` : les fichiers d'une archive, vérifiée par leur nombre. */
export function buildGen5Screens(rom: NdsRom): UnysArt<Img> {
  const menu = files(rom, MENU, 43)
  const party = files(rom, PARTY, 35)
  const common = files(rom, COMMON, 182)
  const text = palette(gen5FontFile(rom, 5))
  const css = (i: number): string => '#' + [0, 1, 2].map((k) => text[i * 4 + k].toString(16).padStart(2, '0')).join('')
  const ink = (a: number, b: number) => ({ ink: css(a), shadow: css(b), paper: null })
  // icônes du menu : équipe, Dex, Sac, carte dresseur, sauver, options (tuiles, pose) et leur banque de couleurs
  const icon = (c: number, cell: number) => placed(cellImage(menu[cell], menu[c], palette(menu[2]), 0, cellBank(menu[cell])))
  const icons = ([[9, 25], [13, 29], [7, 23], [12, 28], [10, 26], [6, 22]] as const).map(([c, cell]) => icon(c, cell))
  const light = palette(gen5FontFile(rom, 7))
  const lightCss = (i: number): string => '#' + [0, 1, 2].map((k) => light[i * 4 + k].toString(16).padStart(2, '0')).join('')
  const own = palette(party[0])
  const ownCss = (i: number): string => '#' + [0, 1, 2].map((k) => own[i * 4 + k].toString(16).padStart(2, '0')).join('')
  const partyInk = (a: number, b: number) => ({ ink: ownCss(a), shadow: ownCss(b), paper: null })
  return {
    ink: ink(1, 2),
    light: { ink: lightCss(1), shadow: lightCss(2), paper: null },
    male: ink(5, 6),
    female: ink(3, 4),
    menu: { bg: layers(menu, 0, [[16, 4], [18, 3]]), icons, cursor: icon(15, 31) },
    party: {
      bg: layers(party, 6, [[20, 15]]),
      // couleurs du texte et de la jauge : la palette de l'écran (fichier 0)
      ink: partyInk(1, 2),
      male: partyInk(5, 6),
      female: partyInk(3, 4),
      // [première, autre, vide] x [ordinaire, K.O., choisie, choisie et K.O.]
      plates: [3, 4, 6, 7].map((bank) => [plate(party, 0, 1, bank), plate(party, 16, 2, bank), plate(party, 0, 19)]),
      // marque « tient un objet » (dessins communs, fichier 65)
      held: cell(common[67], common[65], common[66]),
      hpFrame: placed(cellImage(common[5], common[2], palette(common[0]))),
      hp: [[10, 11], [12, 13], [14, 15]].map(([top, bottom]) => [partyInk(top, bottom).ink, partyInk(top, bottom).shadow])
    },
    ...gen5SheetArt(rom, common),
    ...gen5BagArt(rom, common),
    more: gen5MoreArt(rom),
    battle: gen5BattleArt(rom),
    place: gen5PlaceArt(rom),
    status: Object.fromEntries(Object.entries(STATUS_CELL).map(([id, at]) => [id, placed(cellImage(common[13], common[12], palette(common[11]), at, cellBank(common[13], at)))])),
    types: typeIcons(common)
  }
}

/** Pose de l'icône de statut : l'ordre des images du jeu (paralysie, gel, sommeil, poison, brûlure). */
const STATUS_CELL: Record<string, number> = { par: 1, frz: 2, slp: 3, psn: 4, brn: 5 }

const placed = (c: Img & { x: number; y: number }) => ({ img: { width: c.width, height: c.height, rgba: c.rgba }, x: c.x, y: c.y })

/** Banque de couleurs écrite dans la première pièce d'une pose (bits 12 à 15 de son 3e attribut). */
function cellBank(ncer: Buffer, index = 0): number {
  const count = ncer.readUInt16LE(24)
  const stride = ncer.readUInt16LE(26) & 1 ? 16 : 8
  const table = 24 + ncer.readUInt32LE(28)
  const oam = table + count * stride + ncer.readUInt32LE(table + index * stride + 4)
  return oam + 6 <= ncer.length ? ncer.readUInt16LE(oam + 4) >> 12 : 0
}
