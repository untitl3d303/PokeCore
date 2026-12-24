// Boîte à Poffins (Platine) : à gauche la liste (ou l'équipe), à droite le détail ; donner à manger, jeter.
import { tr } from '@shared/lang/tr'
import { poffinLevel, type Poffin } from '@shared/sinnohPoffin'
import type { PoffinData, PoffinMon } from '@shared/sinnohPoffinBox'
import type MapScene from './MapScene'
import { loadImage } from './gameText'
import { pentagon } from './sinnohPoffinDraw'
import type { Pen, Spot } from './sinnohSealsDraw'
import { dsFont, screen, type View } from './sinnohSealsScreen'

const ROWS = 6
const R = 256 // bord gauche de l'écran de droite
// les cinq pastilles du fond, dans l'ordre des saveurs
const DOTS: [number, number][] = [[40, 156], [54, 165], [49, 180], [31, 180], [26, 165]]
const COND = ['cool', 'beauty', 'cute', 'smart', 'tough'] as const

export async function playPoffinBox(scene: MapScene): Promise<void> {
  const data: PoffinData | null = await window.api.sinnohPoffins({ kind: 'open' })
  if (!data) return
  const { art } = data
  const t = art.texts
  let { box, team } = data
  const [list, detail, eat, poffins, font] = await Promise.all([loadImage(art.list), loadImage(art.detail), loadImage(art.eat), Promise.all(art.poffins.map(loadImage)), dsFont()])
  const icons = new Map<string, HTMLImageElement>()
  const fronts = new Map<string, HTMLImageElement>()
  await Promise.all(team.map(async (m) => {
    icons.set(m.uid, await loadImage(m.icon))
    if (m.front) fronts.set(m.uid, await loadImage(m.front))
  }))
  let filter = -1 // saveur affichée ; -1 : toutes
  let page = 0
  let at = 0 // rang du Poffin choisi dans la boîte
  let timer = 0

  /** Rangs montrés : tous, ou ceux qui ont la saveur, les plus forts d'abord. */
  const shown = (): number[] => {
    const all = box.map((_, i) => i)
    return filter < 0 ? all : all.filter((i) => box[i].flavors[filter]).sort((a, b) => box[b].flavors[filter] - box[a].flavors[filter])
  }
  const pages = (): number => Math.max(1, Math.ceil(shown().length / ROWS))
  const rows = (): number[] => shown().slice(page * ROWS, (page + 1) * ROWS)
  const select = (): void => {
    page = Math.min(page, pages() - 1)
    if (!shown().includes(at)) at = rows()[0] ?? -1
  }
  const flavorName = (i: number): string => t.flavors[i]

  const backdrop = (pen: Pen, left: HTMLImageElement): void => {
    pen.g.drawImage(left, 0, 0)
    pen.g.drawImage(detail, R, 0)
  }
  const poffinSide = (pen: Pen, p: Poffin | undefined): void => {
    if (!p) return
    pen.text(art.names[p.type], R + 128, 3, 1)
    pen.g.drawImage(poffins[p.type], R + 8, 28)
    pentagon(pen, R, p.flavors, 99, t.flavors)
    pen.text(`${t.smooth}: ${p.smoothness}`, R + 128, 176, 1)
  }
  const monSide = (pen: Pen, m: PoffinMon | undefined): void => {
    if (!m) return
    pen.text(m.name, R + 128, 3, 1)
    // les qualités suivent l'ordre des saveurs : chaque saveur monte la sienne
    pentagon(pen, R, COND.map((k) => m.cond[k]), 255, [tr('Sang-froid', 'Cool'), tr('Beauté', 'Beauty'), tr('Grâce', 'Cute'), tr('Intellig.', 'Smart'), tr('Robustesse', 'Tough')])
    pen.text(`${tr('Lustre', 'Sheen')}: ${m.cond.sheen}`, R + 128, 176, 1)
  }
  const button = (pen: Pen, s: Spot, label: string): void => {
    pen.panel(s.x, s.y, s.w, s.h, '#fff0f8', '#c05890')
    pen.text(label, s.x + s.w / 2, s.y + Math.floor((s.h - 16) / 2), 1)
  }
  const message = (pen: Pen, text: string): void => {
    pen.panel(4, 146, 248, 42)
    const words = text.split(' ')
    const lines = ['']
    for (const w of words) {
      if ((lines[lines.length - 1] + ' ' + w).length > 38) lines.push(w)
      else lines[lines.length - 1] = (lines[lines.length - 1] + ' ' + w).trim()
    }
    lines.slice(0, 2).forEach((l, i) => pen.text(l, 12, 151 + i * 16))
  }

  await screen(scene, (close, go, redraw) => {
    const home = (): void => {
      window.clearInterval(timer)
      select()
      go(main)
    }
    const rowSpot = (i: number): Spot => ({ id: `r${i}`, x: 15, y: 29 + i * 17, w: 181, h: 17 })
    const main: View = {
      spots: () => [
        ...rows().map((_, i) => rowSpot(i)),
        ...(box[at] ? [{ id: 'give', x: 207, y: 48, w: 46, h: 22 }, { id: 'trash', x: 207, y: 74, w: 46, h: 22 }] : []),
        ...(pages() > 1 ? [{ id: 'up', x: 218, y: 22, w: 24, h: 20 }, { id: 'down', x: 218, y: 122, w: 24, h: 20 }] : []),
        ...DOTS.map(([x, y], i) => ({ id: `f${i}`, x: x - 7, y: y - 7, w: 14, h: 14 })),
        { id: 'close', x: 82, y: 158, w: 94, h: 22 }
      ],
      paint: (pen) => {
        backdrop(pen, list)
        pen.text(filter < 0 ? t.title : `${t.title} - ${flavorName(filter)}`, 128, 1, 1)
        rows().forEach((n, i) => {
          const s = rowSpot(i)
          if (n === at) {
            pen.g.fillStyle = '#ffe0a0'
            pen.g.fillRect(s.x, s.y, 122, s.h)
          }
          pen.text(art.names[box[n].type], 18, s.y)
          pen.text(`N.${poffinLevel(box[n])}`, 172, s.y, 1)
        })
        if (!box.length) pen.text(tr('Aucun Poffin.', 'No Poffins.'), 75, 72, 1)
        if (box[at]) {
          button(pen, { id: '', x: 207, y: 48, w: 46, h: 22 }, t.give)
          button(pen, { id: '', x: 207, y: 74, w: 46, h: 22 }, t.trash)
        }
        if (pages() > 1) {
          pen.text(`${page + 1}/${pages()}`, 230, 100, 1)
          for (const [y, d] of [[32, -1], [132, 1]] as const) {
            pen.g.fillStyle = '#c05890'
            for (let i = 0; i < 7; i++) pen.g.fillRect(230 - i, y + d * (3 - i), 2 * i + 1, 1)
          }
        }
        if (filter >= 0) pen.frame({ id: '', x: DOTS[filter][0] - 7, y: DOTS[filter][1] - 7, w: 14, h: 14 }, '#404040')
        pen.text(t.close, 129, 160, 1)
        poffinSide(pen, box[at])
      },
      act: (id) => {
        if (id === 'close') close()
        else if (id === 'give') go(give())
        else if (id === 'trash') go(confirm())
        else if (id === 'up' || id === 'down') {
          page = (page + (id === 'up' ? pages() - 1 : 1)) % pages()
          at = rows()[0] ?? -1
        } else if (id[0] === 'f') {
          filter = filter === Number(id.slice(1)) ? -1 : Number(id.slice(1))
          page = 0
          at = -1
          select()
        } else at = rows()[Number(id.slice(1))] ?? at
      },
      back: () => close()
    }

    const confirm = (): View => ({
      spots: () => [{ id: 'yes', x: 207, y: 96, w: 46, h: 22 }, { id: 'no', x: 207, y: 120, w: 46, h: 22 }],
      paint: (pen) => {
        backdrop(pen, list)
        pen.text(t.title, 128, 1, 1)
        rows().forEach((n, i) => pen.text(art.names[box[n].type], 18, 29 + i * 17))
        message(pen, t.ask.replace('{p}', art.names[box[at].type]))
        button(pen, { id: '', x: 207, y: 96, w: 46, h: 22 }, t.yes)
        button(pen, { id: '', x: 207, y: 120, w: 46, h: 22 }, t.no)
        poffinSide(pen, box[at])
      },
      act: async (id) => {
        if (id === 'yes') {
          const name = art.names[box[at].type]
          const left = await window.api.sinnohPoffins({ kind: 'trash', at })
          if (left) {
            box = left
            return go(say([t.trashed.replace('{p}', name)], (pen) => backdrop(pen, list)))
          }
        }
        home()
      },
      back: home
    })

    /** Messages à la suite, un par clic, puis retour à la liste. */
    const say = (lines: string[], under: (pen: Pen) => void): View => {
      let i = 0
      const next = (): void => {
        if (++i >= lines.length) home()
      }
      return {
        spots: () => [{ id: 'next', x: 4, y: 146, w: 248, h: 42 }],
        paint: (pen) => {
          under(pen)
          message(pen, lines[Math.min(i, lines.length - 1)])
        },
        act: next,
        back: next,
        click: () => (next(), true)
      }
    }

    const give = (): View => {
      let over = 0
      const cell = (i: number): Spot => ({ id: `m${i}`, x: 4 + (i % 2) * 125, y: 24 + Math.floor(i / 2) * 46, w: 122, h: 42 })
      return {
        spots: () => [...team.map((_, i) => cell(i)), { id: 'back', x: 180, y: 166, w: 72, h: 22 }],
        paint: (pen) => {
          backdrop(pen, list)
          pen.g.drawImage(eat, 0, 0)
          pen.text(`${t.give} ${art.names[box[at].type]}`, 128, 3, 1)
          team.forEach((m, i) => {
            const c = cell(i)
            pen.panel(c.x, c.y, c.w, c.h, i === over ? '#fff0c0' : '#f8f8f8', '#c05890')
            pen.g.drawImage(icons.get(m.uid)!, 0, 0, 32, 32, c.x + 3, c.y + 4, 32, 32)
            pen.text(m.name, c.x + 36, c.y + 5)
            pen.text(`${tr('Lustre', 'Sheen')} ${m.cond.sheen}`, c.x + 36, c.y + 21)
          })
          button(pen, { id: '', x: 180, y: 166, w: 72, h: 22 }, t.back)
          monSide(pen, team[over])
        },
        move: (x, y) => {
          const i = team.findIndex((_, n) => x >= cell(n).x && x < cell(n).x + 122 && y >= cell(n).y && y < cell(n).y + 42)
          if (i >= 0) over = i
        },
        act: async (id) => {
          if (id === 'back') return home()
          over = Number(id.slice(1))
          const mon = team[over]
          const poffin = box[at]
          const fed = await window.api.sinnohPoffins({ kind: 'feed', at, uid: mon.uid })
          if (!fed) return home()
          box = fed.box
          team = fed.team
          if (!fed.refused) return go(munch(mon.uid, poffin, fed.lines, over))
          go(say(fed.lines, (pen) => (backdrop(pen, eat), monster(pen, mon.uid), monSide(pen, team[over]))))
        },
        back: home
      }
    }

    const monster = (pen: Pen, uid: string): void => {
      const img = fronts.get(uid)
      if (img) pen.g.drawImage(img, Math.round(128 - img.width / 2), Math.round(70 - img.height / 2))
    }

    /** Le Poffin tombe devant le {#Mon} et se fait manger, puis les messages. */
    const munch = (uid: string, p: Poffin, lines: string[], slot: number): View => {
      let step = 0
      const done = (): void => {
        window.clearInterval(timer)
        go(say(lines, (pen) => (backdrop(pen, eat), monster(pen, uid), monSide(pen, team[slot]))))
        redraw()
      }
      timer = window.setInterval(() => {
        if (++step >= 48) done()
        else redraw()
      }, 1000 / 30)
      return {
        spots: () => [],
        paint: (pen) => {
          backdrop(pen, eat)
          monster(pen, uid)
          const size = step < 18 ? 1 : Math.max(0, 1 - Math.floor((step - 18) / 7) * 0.28) // croqué par bouchées
          const y = step < 14 ? 40 + step * 7 : 138
          const img = poffins[p.type]
          if (size > 0) pen.g.drawImage(img, 128 - (img.width * size) / 2, y - (img.height * size) / 2, img.width * size, img.height * size)
          monSide(pen, team[slot])
        },
        act: () => {},
        back: done,
        click: () => (done(), true)
      }
    }

    select()
    return main
  }, font, { width: 512, help: tr('Souris : cliquer ; les pastilles trient par saveur. Clavier : flèches, A valider, Retour.', 'Mouse: click; the dots sort by flavour. Keys: arrows, A, Back.') })
  window.clearInterval(timer)
}
