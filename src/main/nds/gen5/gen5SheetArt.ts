// Dessins de la fiche : fonds (a/0/7/7), onglets, plaques d'attaque, Balls, catégories et boutons du bas (a/0/8/2),
// avec les numéros de fichiers que le programme du jeu charge.
import { unpacked, type NdsRom } from '../ndsRom'
import { canvas, chars, cut, drawScreen, palette, readScreen, type Img } from '../gen4/gen4UiGfx'
import type { UnysArt } from '../../../shared/unysMenus'
import { readNdsNames } from '../ndsNames'
import { cell, firstCell } from './gen5Cells'
import { files, layers } from './gen5Screens'
import { gen5FontFile } from './gen5UiFont'

/** La barre du bas : lignes 21 à 23 de la carte commune. */
export function bottomBar(common: Buffer[]): Img {
  const out = canvas(256, 192)
  drawScreen(out, readScreen(common[29]), { chars: chars(common[28]), pal: palette(common[27]), bank: 0 })
  return cut(out, 0, 168, 256, 24)
}

/** Un bouton de la barre du bas (suite d'images du jeu : fermer 0, retour 1, bas 2, haut 3, gauche 4, droite 5). */
export const touchButton = (common: Buffer[], sequence: number) => cell(common[23], common[20], common[19], firstCell(common[26], sequence))

export function gen5SheetArt(rom: NdsRom, common: Buffer[]): Pick<UnysArt<Img>, 'sheet' | 'bar' | 'buttons' | 'expBar' | 'abilities' | 'moveDescs'> {
  const s = files(rom, 'a/0/7/7', 181)
  const names = readNdsNames(rom)
  const font = palette(gen5FontFile(rom, 5))
  const tab = (seq: number) => cell(s[80], s[13], s[5], firstCell(s[131], seq))
  const ball = (id: number) => cell(common[139], common[111 + id], common[86 + id])
  // fichiers 56 à 58 : statut, physique, spéciale (vus sur la ROM) ; rendus ici dans l'ordre physique, spéciale, statut
  const category = (i: number, bank: number): Img => cell(common[59], common[56 + i], common[33], 0, bank).img
  return {
    sheet: {
      info: layers(s, 0, [[72, 10], [65, 10]]),
      memo: layers(s, 2, [[73, 12], [66, 12]]),
      stats: layers(s, 2, [[73, 12], [75, 12]]),
      moves: layers(s, 0, [[72, 10], [74, 10]]),
      detail: layers(s, 2, [[73, 12], [76, 12]]),
      tabs: [0, 1, 2].map((i) => ({ off: tab(i), on: tab(i + 3) })),
      plates: [0, 1, 2, 3].map((slot) => cell(s[83], s[17], s[7], firstCell(s[134], slot))),
      cursor: cell(s[82], s[16], s[4], firstCell(s[133], 0)),
      balls: Object.fromEntries(Array.from({ length: 16 }, (_, i) => [i + 1, ball(i + 1)])),
      markings: [0, 2, 4, 6, 8, 10].map((seq) => cell(common[149], common[146], common[143], firstCell(common[152], seq))),
      shiny: cell(common[149], common[146], common[143], firstCell(common[152], 13)),
      categories: [category(1, 0), category(2, 1), category(0, 0)]
    },
    bar: bottomBar(common),
    buttons: { close: touchButton(common, 0), back: touchButton(common, 1), down: touchButton(common, 2), up: touchButton(common, 3), left: touchButton(common, 4), right: touchButton(common, 5) },
    // couleur que le jeu donne à la barre d'expérience (indice 5 de la police)
    expBar: '#' + [0, 1, 2].map((k) => font[5 * 4 + k].toString(16).padStart(2, '0')).join(''),
    abilities: Object.fromEntries(names.abilities.map((name, i) => [i, { name, desc: names.abilityDescs[i] ?? '' }])),
    moveDescs: Object.fromEntries(names.moveDescs.map((d, i) => [i, d]))
  }
}
