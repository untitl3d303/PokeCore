// Grille des types du Hall : écran de la ROM, à la souris, au clavier et à la manette.
import { HALL_GRID, HALL_MATRON, HALL_RANKS, type HallArt, type HallState } from '@shared/sinnohHall'
import { tr } from '@shared/lang/tr'
import { loadImage } from '../gameText'
import { dsFont, screen, type View } from '../sinnohSealsScreen'
import type { Spot } from '../sinnohSealsDraw'
import type MapScene from '../MapScene'

// Quatre colonnes de 64 ; rangées hautes de 40 et 32 en alternance
const ROWS = [0, 40, 72, 112, 144, 176]
const cell = (i: number, id: string): Spot => ({ id, x: (i % 4) * 64, y: ROWS[i >> 2], w: 64, h: ROWS[(i >> 2) + 1] - ROWS[i >> 2] })
const MATRON_AT = 19

/** Type choisi (17 = « ??? », la Meneuse) ; -1 = retour au menu. */
export async function hallGrid(scene: MapScene, art: HallArt, state: HallState): Promise<number> {
  const [grid, gray] = await Promise.all([art.grid, art.gray].map(loadImage))
  const font = await dsFont()
  const matron = state.brain !== null
  const open = (i: number): boolean => (matron ? i === MATRON_AT : i < HALL_GRID.length && state.types[i].rank < HALL_RANKS)
  const all = [...HALL_GRID.map((_, i) => i), MATRON_AT]
  let picked = -1
  let hover = -1
  await screen(
    scene,
    (close, _go, redraw) => {
      const spots = (): Spot[] => all.filter(open).map((i) => cell(i, String(i)))
      const view: View = {
        spots,
        move: (x, y) => {
          hover = spots().findIndex((s) => x >= s.x && x < s.x + s.w && y >= s.y && y < s.y + s.h)
          redraw()
        },
        paint: (pen) => {
          pen.g.drawImage(grid, 0, 0)
          for (const i of all) {
            const c = cell(i, '')
            if (!open(i)) pen.g.drawImage(gray, c.x, c.y, c.w, c.h, c.x, c.y, c.w, c.h)
            if (i === MATRON_AT) pen.text('???', c.x + 9, c.y + 16)
            else {
              pen.text(state.types[i].name, c.x + 9, c.y + 16)
              pen.text(String(Math.min(HALL_RANKS, state.types[i].rank + 1)), c.x + 26, c.y + 2)
            }
          }
          const s = spots()[hover]
          if (s) pen.frame(s)
        },
        act: (id) => {
          picked = Number(id) === MATRON_AT ? HALL_MATRON : state.types[Number(id)].type
          close()
        },
        back: () => close(),
        arrows: undefined
      }
      return view
    },
    font,
    { help: tr('Choisis un type : clic ou A. Retour : le menu.', 'Pick a type: click or A. Back: the menu.') }
  )
  return picked
}
