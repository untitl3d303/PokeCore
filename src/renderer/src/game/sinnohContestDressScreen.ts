// Habillage de l'épreuve visuelle : à gauche le thème et le temps, à droite l'écran tactile avec les
// accessoires possédés (par pages) et le {#Mon}. On glisse à la souris ; au clavier, A prend et pose.
import { tr } from '@shared/lang/tr'
import type { FontData } from '@shared/battleUi'
import { inBox, MON_BOX, MON_X, MON_Y, type Piece, type VisualOpen } from '@shared/sinnohContestVisualShow'
import { fit, put, wrap } from './sinnohContestScene'
import { giveUpSpots, piece, question, R, type VisualPics } from './sinnohContestVisualDraw'
import type { Pen, Spot } from './sinnohSealsDraw'
import type { View } from './sinnohSealsScreen'

const COLS = 3
const ROWS = 3
const CELL = { x: R + 9, y: 18, w: 37, h: 41 }
const STEP = 4 // pixels par appui au clavier

const BUTTONS: Spot[] = [
  { id: 'prev', x: R + 6, y: 148, w: 24, h: 20 },
  { id: 'next', x: R + 98, y: 148, w: 24, h: 20 },
  { id: 'front', x: R + 123, y: 148, w: 39, h: 20 },
  { id: 'behind', x: R + 163, y: 148, w: 53, h: 20 },
  { id: 'remove', x: R + 217, y: 148, w: 37, h: 20 },
  { id: 'quit', x: R + 6, y: 171, w: 62, h: 19 },
  { id: 'ok', x: R + 188, y: 171, w: 62, h: 19 }
]

interface Held { p: Piece; keys: boolean; from?: { at: number; p: Piece } } // p : repère de l'écran de droite

export interface DressDeps {
  open: VisualOpen
  pics: VisualPics
  font: FontData | null
  go: (v: View) => void
  finish: (items: Piece[]) => void // « terminé » ou temps écoulé
  quit: () => void
  sfx: () => void
  studio?: boolean // studio photo : ni consignes, ni thème, ni temps
}

export function dressPhase({ open, pics, font, go, finish, quit, sfx, studio }: DressDeps): { view: View; tick: () => void } {
  const off = open.yOffsets[0]
  const placed: Piece[] = []
  let held: Held | null = null
  let selected: Piece | null = null
  let page = 0
  let intro = studio ? -1 : 0 // page de consignes ; -1 : l'habillage est commencé
  let since = performance.now()
  let deadline = studio ? Infinity : 0
  let asking: 'quit' | 'ok' | null = null
  let over = false
  let dragged = false
  let down = false
  const pages = Math.max(1, Math.ceil(open.owned.length / (COLS * ROWS)))

  const left = (id: number): number => (open.owned.find((a) => a.id === id)?.count ?? 0) - placed.filter((p) => p.id === id).length - (held?.p.id === id ? 1 : 0)
  const full = (): boolean => placed.length >= open.limit
  const onPage = () => open.owned.slice(page * COLS * ROWS, (page + 1) * COLS * ROWS)
  const cell = (k: number): Spot => ({ id: `c${onPage()[k].id}`, x: CELL.x + (k % COLS) * CELL.w, y: CELL.y + Math.floor(k / COLS) * CELL.h, w: CELL.w, h: CELL.h })
  const box = (p: Piece, i: number): Spot => {
    const img = pics.accessories[p.id]
    const w = Math.max(10, img?.width ?? 0)
    const h = Math.max(10, img?.height ?? 0)
    return { id: `p${i}`, x: R + p.x - w / 2, y: p.y - h / 2, w, h }
  }

  const start = (): void => {
    intro = -1
    deadline = performance.now() + open.seconds * 1000
    sfx()
  }
  const advance = (): void => {
    if (performance.now() - since < 120) return
    since = performance.now()
    if (++intro >= open.intro.length) start()
  }

  const release = (): void => {
    if (!held) return
    // hors du cadre : l'accessoire retourne dans la boîte
    if (inBox(held.p.x, held.p.y)) {
      placed.push(held.p)
      selected = held.p
      sfx()
    }
    held = null
  }
  const cancel = (): void => {
    if (held?.from) placed.splice(held.from.at, 0, held.from.p)
    held = null
  }
  const takeFromCase = (id: number, keys: boolean, x = MON_X, y = MON_Y + off): boolean => {
    if (held || full() || left(id) <= 0) return false
    held = { p: { id, x, y }, keys }
    return true
  }
  const takePlaced = (i: number, keys: boolean): void => {
    const [p] = placed.splice(i, 1)
    held = { p: { ...p }, keys, from: { at: i, p } }
    selected = null
  }
  const remove = (p: Piece | null): void => {
    const i = p ? placed.indexOf(p) : -1
    if (i >= 0) placed.splice(i, 1)
    selected = null
  }
  const reorder = (front: boolean): void => {
    const i = selected ? placed.indexOf(selected) : -1
    if (i < 0) return
    const [p] = placed.splice(i, 1)
    if (front) placed.push(p)
    else placed.unshift(p)
  }

  const end = (): void => {
    if (over) return
    over = true
    release()
    finish(placed)
  }

  const act = (id: string): void => {
    if (intro >= 0) return advance()
    if (id[0] === 'c') void takeFromCase(Number(id.slice(1)), true)
    else if (id[0] === 'p' && id !== 'prev') takePlaced(Number(id.slice(1)), true)
    else if (id === 'prev') page = (page + pages - 1) % pages
    else if (id === 'next') page = (page + 1) % pages
    else if (id === 'front') reorder(true)
    else if (id === 'behind') reorder(false)
    else if (id === 'remove') remove(selected)
    else ask(id as 'ok' | 'quit')
  }

  const spots = (): Spot[] => (intro >= 0 || held ? [] : [...onPage().map((_, k) => cell(k)), ...BUTTONS.slice(0, 2), ...placed.map(box), ...BUTTONS.slice(2)])

  const count = (pen: Pen): void => {
    pen.panel(72, 112, 112, 20)
    pen.text(`${placed.length + (held ? 1 : 0)} / ${open.limit}`, 128, 114, 1, full() ? '#c01858' : undefined)
  }
  const paintTop = (pen: Pen): void => {
    const { g } = pen
    if (pics.top.width) g.drawImage(pics.top, 0, 0)
    else { g.fillStyle = '#f870d0'; g.fillRect(0, 0, 256, 192) }
    pen.panel(32, 10, 192, studio ? 24 : 40)
    fit(pen, font, open.labels.contest, 128, 14, 180, 1)
    if (studio) return void count(pen)
    fit(pen, font, `${open.labels.theme}${open.labels.themeName}`, 128, 30, 180, 1, '#c01858')
    const rest = intro >= 0 ? open.seconds : Math.max(0, Math.ceil((deadline - performance.now()) / 1000))
    pen.panel(96, 62, 64, 40)
    const tens = pics.digits[Math.floor(rest / 10)]
    if (tens?.width) {
      put(pen, tens, 115, 82)
      put(pen, pics.digits[rest % 10], 141, 82)
    } else pen.text(String(rest), 128, 74, 1)
    count(pen)
    if (intro >= 0) {
      pen.panel(4, 140, 248, 50)
      const lines = (open.intro[intro] ?? '').split('\n').flatMap((l) => wrap(font, l, 236)).slice(0, 3)
      lines.forEach((line, i) => fit(pen, font, line, 10, (lines.length > 2 ? 142 : 148) + i * (lines.length > 2 ? 15 : 17), 236))
    }
  }

  const paintTouch = (pen: Pen): void => {
    const { g } = pen
    if (pics.dress.width) g.drawImage(pics.dress, R, 0)
    else {
      g.fillStyle = '#f870d0'
      g.fillRect(R, 0, 256, 192)
      pen.panel(R + 8, 16, 112, 128)
      pen.panel(R + MON_BOX.x, MON_BOX.y, MON_BOX.w, MON_BOX.h)
    }
    onPage().forEach((a, k) => {
      const s = cell(k)
      const img = pics.accessories[a.id]
      const scale = img?.width ? Math.min(1, (s.w - 2) / img.width, (s.h - 2) / img.height) : 1
      const n = left(a.id)
      g.globalAlpha = n > 0 ? 1 : 0.2
      piece(pen, pics, a.id, s.x + s.w / 2, s.y + s.h / 2, scale)
      g.globalAlpha = 1
      if (a.count > 1) pen.text(String(n), s.x + s.w - 2, s.y + s.h - 15, 2)
    })
    if (!open.owned.length) [tr('Aucun', 'No'), tr('accessoire.', 'accessory.')].forEach((l, i) => pen.text(l, R + 64, 64 + i * 17, 1))
    put(pen, pics.fronts[0], R + MON_X, MON_Y + off)
    for (const p of placed) piece(pen, pics, p.id, R + p.x, p.y)
    if (selected && !held && placed.includes(selected)) pen.frame(box(selected, 0), '#40a0f0')
    const button = (s: Spot, label: string, fill?: string): void => {
      pen.panel(s.x, s.y, s.w, s.h, fill)
      fit(pen, font, label, s.x + s.w / 2, s.y + 2, s.w - 9, 1)
    }
    const [prev, next, front, behind, rem, stop, ok] = BUTTONS
    for (const [s, img, dir] of [[prev, pics.up, -1], [next, pics.down, 1]] as const) {
      if (img.width) put(pen, img, s.x + s.w / 2, s.y + s.h / 2, false, 0.75)
      else {
        pen.panel(s.x, s.y, s.w, s.h)
        pen.arrow(s.x + 12, s.y + 10, dir)
      }
    }
    pen.panel(R + 40, 149, 48, 18)
    pen.text(`${page + 1}/${pages}`, R + 64, 150, 1)
    button(front, tr('Devant', 'Front'))
    button(behind, tr('Derrière', 'Back'))
    button(rem, tr('Ôter', 'Off'))
    button(stop, open.labels.quit, '#e8e8e8')
    button(ok, tr('Terminé', 'Done'), '#c8f0c0')
    if (held) piece(pen, pics, held.p.id, R + held.p.x, held.p.y)
  }

  const paint = (pen: Pen): void => {
    pen.g.clearRect(0, 0, 512, 192)
    paintTop(pen)
    paintTouch(pen)
    if (asking === 'quit' && studio) question(pen, [tr('Sortir sans photo ?', 'Leave without a photo?')])
    else if (asking === 'quit') question(pen, [tr('Abandonner le concours ?', 'Give up the contest?'), tr('Rien ne sera perdu.', 'Nothing will be lost.'), tr('Le temps continue !', 'The clock keeps running!')])
    else if (asking === 'ok') question(pen, open.labels.done.split('\n').flatMap((l) => wrap(font, l, 210)), '#c8f0c0')
  }

  const view: View = {
    spots,
    paint,
    act,
    back: () => (intro >= 0 ? ask('quit') : held ? cancel() : ask('quit')),
    drop: (id) => {
      if (intro < 0 && !held && /^p\d+$/.test(id)) remove(placed[Number(id.slice(1))])
    },
    // objet tenu au clavier : les flèches le déplacent dans le cadre
    arrows: (dir) => {
      if (!held) return intro >= 0
      held.keys = true
      const p = held.p
      const dx = dir === 'left' ? -STEP : dir === 'right' ? STEP : 0
      const dy = dir === 'up' ? -STEP : dir === 'down' ? STEP : 0
      p.x = Math.min(MON_BOX.x + MON_BOX.w - 1, Math.max(MON_BOX.x, p.x + dx))
      p.y = Math.min(MON_BOX.y + MON_BOX.h - 1, Math.max(MON_BOX.y, p.y + dy))
      return true
    },
    move: (x, y) => {
      if (held && !held.keys) Object.assign(held.p, { x: x - R, y })
    },
    pointer: (x, y, isDown) => {
      if (isDown && !down) {
        dragged = false
        if (intro < 0) {
          const hit = [...placed.keys()].reverse().find((i) => {
            const s = box(placed[i], i)
            return x >= s.x && x < s.x + s.w && y >= s.y && y < s.y + s.h
          })
          const k = onPage().findIndex((_, i) => x >= cell(i).x && x < cell(i).x + CELL.w && y >= cell(i).y && y < cell(i).y + CELL.h)
          if (held) Object.assign(held, { keys: false })
          else if (hit !== undefined) takePlaced(hit, false)
          else if (k >= 0) takeFromCase(onPage()[k].id, false, x - R, y)
          if (held) dragged = true
        }
      }
      if (held && !held.keys) Object.assign(held.p, { x: x - R, y })
      if (!isDown && down && held && !held.keys) release()
      down = isDown
    },
    click: (x, y) => {
      if (Number.isNaN(x)) {
        if (intro >= 0) advance()
        else if (held) release()
        else return false
        return true
      }
      if (intro >= 0) advance()
      else if (!dragged) {
        const b = BUTTONS.find((s) => x >= s.x && x < s.x + s.w && y >= s.y && y < s.y + s.h)
        if (b) act(b.id)
      }
      return true
    }
  }

  const ask = (what: 'ok' | 'quit'): void => {
    asking = what
    if (held && !held.keys) cancel()
    const stay = (): void => {
      asking = null
      since = performance.now()
      go(view)
    }
    const yes = (): void => (what === 'quit' ? quit() : end())
    go({ spots: giveUpSpots, paint, act: (id) => (id === 'yes' ? yes() : stay()), back: stay })
  }

  const tick = (): void => {
    if (over) return
    if (intro >= 0) {
      if (!asking && performance.now() - since > 5000) advance()
    } else if (performance.now() >= deadline) {
      asking = null
      end()
    }
  }

  return { view, tick }
}
