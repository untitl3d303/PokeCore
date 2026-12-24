// Écran de location et d'échange de l'Usine de Combat, sur les images de la ROM : les Balls sur le tapis, la fiche
// d'une créature, le choix. Rend les rangs choisis : les trois prêts, ou [donnée, reçue] ; null = quitté.
import type { FactoryArt, FactoryMonView, FactoryOpen, FactoryState } from '@shared/sinnohFactory'
import { dsFill, type DsTowerAsk } from '@shared/sinnohFrontierFlow'
import { tr } from '@shared/lang/tr'
import { loadImage } from '../gameText'
import type { Pen, Spot } from '../sinnohSealsDraw'
import { dsFont, screen, type View } from '../sinnohSealsScreen'
import type { HostDeps } from './types'

type Ask = <T = number>(req: DsTowerAsk) => Promise<T>

const flat = (s: string): string => s.replace(/\s+/g, ' ').trim()

export async function factoryScreen(d: HostDeps, ask: Ask, open: FactoryOpen, state: FactoryState): Promise<number[] | null> {
  const scene = d.scene()
  const art = await ask<FactoryArt | null>({ op: 'factoryart' })
  if (!scene || !art) return null
  const [back, ball] = await Promise.all([art.back, art.ball].map(loadImage))
  const sprites = new Map<FactoryMonView, HTMLImageElement>()
  await Promise.all([...state.offers, ...state.team, ...state.others].map(async (m) => {
    const url = (await window.api.getBattleSprites(m.num, false, { female: m.female, form: m.form })).front
    if (url) sprites.set(m, await loadImage(url))
  }))
  const font = await dsFont()
  const { app } = open
  const rent = state.choose
  const help = tr('Souris : cliquer une Ball. Clavier : flèches, A valider, Retour.', 'Mouse: click a Ball. Keys: arrows, A, Back.')
  let result: number[] | null = null

  await screen(scene, (close, go, redraw) => {
    const chosen: number[] = []
    let give = -1
    let shown = 0 // créature montrée dans le panneau du haut
    const done = (r: number[] | null): void => {
      result = r
      close()
    }
    const mons = (): FactoryMonView[] => (rent ? state.offers : give < 0 ? state.team : state.others)
    const gender = (m: FactoryMonView): string => (m.gender === 'M' ? '♂' : m.gender === 'F' ? '♀' : '')

    const face = (pen: Pen, m: FactoryMonView, x: number, y: number): void => {
      const sprite = sprites.get(m)
      if (sprite) pen.g.drawImage(sprite, 0, 0, 80, 80, x, y, 80, 80)
    }

    const buttons = (pen: Pen, list: { id: string; label: string }[]): Spot[] =>
      list.map((b, i) => {
        const s = { id: b.id, x: 256 - (list.length - i) * 84, y: 171, w: 82, h: 20 }
        pen.panel(s.x, s.y, s.w, s.h)
        pen.text(flat(b.label), s.x + s.w / 2, s.y + 2, 1)
        return s
      })

    const prompt = (pen: Pen, text: string): void => {
      pen.panel(2, 137, 252, 33)
      const words = flat(text).split(' ')
      // deux lignes au plus, coupées au milieu
      const half = flat(text).length > 40 ? Math.ceil(words.length / 2) : words.length
      pen.text(words.slice(0, half).join(' '), 8, 138)
      pen.text(words.slice(half).join(' '), 8, 153)
    }

    /** Les créatures en Balls sur le tapis, avec la créature montrée au-dessus. */
    const list = (): View => {
      let spots: Spot[] = []
      return {
        help,
        spots: () => spots,
        paint: (pen) => {
          const all = mons()
          shown = Math.min(shown, all.length - 1)
          const m = all[shown]
          pen.g.drawImage(back, 0, 0)
          face(pen, m, 4, 4)
          pen.text(`${m.name} ${gender(m)}`, 90, 12)
          pen.text(`N.${m.level}`, 90, 28)
          pen.text(m.types.join(' / '), 90, 44)
          pen.text(m.item, 90, 60)
          const step = 256 / all.length
          const balls = all.map((_, i) => {
            const x = Math.round(step * i + (step - ball.width) / 2)
            const s = { id: `ball${i}`, x: x - 1, y: 89, w: ball.width + 2, h: ball.height + 4 }
            pen.g.drawImage(ball, x, 91)
            const rank = rent ? chosen.indexOf(i) : -1
            if (rank >= 0) {
              pen.panel(x + ball.width / 2 - 8, 72, 16, 18, '#f8e858')
              pen.text(String(rank + 1), x + ball.width / 2, 73, 1)
            }
            if (i === shown) pen.frame(s, '#f8b800')
            return s
          })
          prompt(pen, rent ? dsFill(app[0], chosen.length + 1) : app[give < 0 ? 9 : 13])
          spots = [...balls, ...buttons(pen, [{ id: 'back', label: rent || give < 0 ? app[7] : app[23] }])]
        },
        act: (id) => {
          if (id === 'back') return leave()
          shown = Number(id.slice(4))
          go(sheet())
        },
        back: () => leave()
      }
    }

    // Retour : défait le dernier choix, puis quitte (échange : après confirmation)
    const leave = (): void => {
      if (rent && chosen.length) chosen.pop()
      else if (!rent && give >= 0) give = -1
      else if (rent) done(null)
      else go(confirm(app[10], () => done(null), () => go(list())))
      redraw()
    }

    /** Fiche d'une créature : types, attaques, objet, nature, talent. */
    const sheet = (): View => {
      let spots: Spot[] = []
      const pick = chosen.indexOf(shown)
      return {
        help,
        spots: () => spots,
        paint: (pen) => {
          const m = mons()[shown]
          pen.g.drawImage(back, 0, 0)
          face(pen, m, 6, 4)
          pen.text(`${m.name} ${gender(m)}  N.${m.level}`, 92, 4)
          pen.text(m.types.join(' / '), 92, 20)
          pen.text(`${tr('Nature', 'Nature')} : ${m.nature}`, 92, 36)
          pen.text(`${tr('Talent', 'Ability')} : ${m.ability}`, 92, 52)
          pen.text(`${tr('Objet', 'Item')} : ${m.item}`, 92, 68)
          pen.panel(2, 92, 252, 72)
          m.moves.forEach((mv, i) => {
            pen.text(mv.name, 12, 96 + i * 16)
            pen.text(mv.type, 246, 96 + i * 16, 2)
          })
          spots = buttons(pen, [{ id: 'take', label: app[rent ? (pick < 0 ? 6 : 8) : 21] }, { id: 'back', label: app[23] }])
        },
        act: (id) => {
          if (id === 'back') return go(list())
          if (rent) {
            if (pick >= 0) chosen.splice(pick, 1)
            else chosen.push(shown)
            const back = (): void => {
              chosen.pop()
              go(list())
            }
            go(chosen.length === 3 ? confirm(dsFill(app[1], 3), () => done([...chosen]), back) : list())
          } else if (give < 0) {
            give = shown
            shown = 0
            go(list())
          } else go(confirm(app[14], () => done([give, shown]), () => go(list())))
        },
        back: () => go(list())
      }
    }

    const confirm = (question: string, yes: () => void, no: () => void): View => {
      let spots: Spot[] = []
      return {
        help,
        spots: () => spots,
        paint: (pen) => {
          pen.g.drawImage(back, 0, 0)
          const taken = rent ? chosen.map((i) => state.offers[i]) : give < 0 ? [] : [state.team[give], state.others[shown]]
          taken.forEach((m, i) => {
            const x = 128 - taken.length * 42 + i * 84
            face(pen, m, x, 6)
            pen.text(m.name, x + 40, 90, 1)
          })
          prompt(pen, question)
          spots = buttons(pen, [{ id: 'yes', label: app[3].trim() || tr('OUI', 'YES') }, { id: 'no', label: app[4].trim() || tr('NON', 'NO') }])
        },
        act: (id) => (id === 'yes' ? yes() : no()),
        back: () => no()
      }
    }

    return list()
  }, font, { help })
  return result
}
