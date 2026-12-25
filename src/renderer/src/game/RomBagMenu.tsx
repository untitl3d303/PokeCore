import { useEffect, useRef, useState } from 'react'
import { textWidth, type BattleUi } from '@shared/battleUi'
import type { MenuScreens } from '@shared/menuScreens'
import { tr } from '@shared/lang/tr'
import { audio } from '../audio'
import { isBackKey } from './controls'
import { isConfirmKey, menuDirection } from './menuNav'
import { gbaUpper, wrapGameText } from './gameText'
import { useUserFrame } from './userFrames'
import RomScreen, { backdrop, blit, img, S, text, windowFrame, WIN_INK, type Ctx, type Hit, type View } from './RomScreen'

// Écran Sac de la ROM pendant un combat : poches Objets et Balls (seulement ce qui sert en combat).
interface Row { key: string; name: string; count: number }
interface Props {
  ui: BattleUi
  menus: MenuScreens
  balls: Row[]
  items: Row[]
  onUse: (key: string) => void
  onBack: () => void
}

type Pair = [string, string]
const WHITE: Pair = ['#ffffff', '#636363']
// Places (pixels console) des éléments de l'écran, par région.
const LAYOUT = {
  kanto: { list: { x: 88, y: 10, w: 144, rows: 6, text: 9 }, cursor: 1, qty: 131, desc: { x: 40, y: 115, w: 200 }, title: { x: 8, y: 9, w: 72 }, bag: { x: 8, y: 36 }, icon: { x: 8, y: 124 }, frames: [2, 1], side: [[8, 72], [72, 72]], up: [160, 8], down: [160, 104] },
  hoenn: { list: { x: 112, y: 17, w: 120, rows: 8, text: 8 }, cursor: 0, qty: 119, desc: { x: 3, y: 105, w: 110 }, title: { x: 32, y: 9, w: 64 }, bag: { x: 36, y: 34 }, icon: { x: 8, y: 72 }, frames: [1, 3], side: [[28, 16], [100, 16]], up: [172, 12], down: [172, 148] }
}
let lastPocket: 0 | 1 = 0 // le jeu rouvre le Sac sur la dernière poche

export default function RomBagMenu({ ui, menus, balls, items, onUse, onBack }: Props) {
  const { images, info } = menus
  const L = LAYOUT[info.bag.kind]
  const [pocket, setPocketRaw] = useState<0 | 1>(lastPocket)
  const [cursor, setCursor] = useState(0)
  const [scroll, setScroll] = useState(0)
  const [asking, setAsking] = useState<0 | 1 | null>(null) // fenêtre UTILISER / RETOUR
  const [details, setDetails] = useState<Record<string, { num: number; desc?: string }>>({})
  const [icon, setIcon] = useState<string | null>(null)
  const menuFrame = useUserFrame(ui.menu)
  const small = ui.font!
  const normal = ui.fontNormal!
  const rows = pocket === 0 ? items : balls
  const total = rows.length + 1 // + RETOUR
  const cur = Math.min(cursor, total - 1)
  const row = rows[cur] as Row | undefined
  const detail = row ? details[row.key] : undefined
  const listInk: Pair = info.bag.text ?? WIN_INK
  const descInk: Pair = info.bag.text ?? WHITE
  const actions = [tr('UTILISER', 'USE'), tr('RETOUR', 'CANCEL')]
  const swapAt = useRef(0) // image où la poche a changé : le sac retombe de 5 pixels
  const frameNow = useRef(0)

  useEffect(() => {
    let alive = true
    void window.api.getBag().then((all) => alive && setDetails(Object.fromEntries(all.map((e) => [e.id, { num: e.num, desc: e.desc }]))))
    return () => {
      alive = false
    }
  }, [])
  useEffect(() => {
    let alive = true
    setIcon(null)
    if (detail) void window.api.getItemIcon(detail.num).then((s) => alive && setIcon(s))
    return () => {
      alive = false
    }
  }, [detail])

  const move = (to: number): void => {
    const n = Math.max(0, Math.min(total - 1, to))
    if (n === cur) return
    audio.se('select')
    setCursor(n)
    setScroll((s) => Math.max(0, Math.min(Math.max(0, total - L.list.rows), n < s + 1 ? n - 1 : n > s + L.list.rows - 2 ? n - L.list.rows + 2 : s)))
  }
  const setPocket = (p: 0 | 1): void => {
    if (p === pocket) return
    audio.se('select')
    lastPocket = p
    swapAt.current = frameNow.current
    setPocketRaw(p)
    setCursor(0)
    setScroll(0)
  }
  const pick = (i: number): void => (i >= rows.length ? onBack() : setAsking(0))
  const doAction = (a: 0 | 1): void => {
    setAsking(null)
    if (a === 0 && row) onUse(row.key)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const dir = menuDirection(e.keyCode)
      if (isBackKey(e)) {
        if (e.repeat) return
        if (asking !== null) setAsking(null)
        else onBack()
      } else if (dir) {
        e.preventDefault()
        if (asking !== null) {
          audio.se('select')
          setAsking(asking === 0 ? 1 : 0)
        } else if (dir === 'left' || dir === 'right') setPocket(dir === 'left' ? 0 : 1)
        else move(cur + (dir === 'down' ? 1 : -1))
      } else if (isConfirmKey(e.keyCode)) {
        e.preventDefault()
        if (e.repeat) return
        audio.se('select')
        if (asking !== null) doAction(asking)
        else pick(cur)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const shown = Array.from({ length: Math.min(L.list.rows, total - scroll) }, (_, i) => scroll + i)
  const lineY = (i: number): number => L.list.y + (i - scroll) * 16

  const base = (g: Ctx, v: View): void => {
    backdrop(g, img(images['bag-bg']), v, info.bag.kind === 'hoenn')
    const title = pocket === 0 ? tr('OBJETS', 'ITEMS') : tr('{#BALL}S', '{#BALL}S')
    const tw = textWidth(normal, title)
    const q = Math.min(1, L.title.w / tw)
    text(g, normal, title, L.title.x + (L.title.w - tw * q) / 2, L.title.y, info.bag.title ?? WHITE, q)
    if (info.bag.kind === 'hoenn') blit(g, img(images['bag-dot']), 0, 0, 8, 8, (5 + pocket) * 8, 24)
    for (const i of shown) {
      const r = rows[i] as Row | undefined
      const y = lineY(i)
      if (i === cur) text(g, normal, '▶', L.list.x + L.cursor, y, listInk)
      const name = r ? gbaUpper(r.name) : tr('RETOUR', 'CANCEL')
      const room = L.qty - 22 - L.list.text
      text(g, normal, name, L.list.x + L.list.text, y, listInk, Math.min(1, room / textWidth(normal, name)))
      if (r) {
        const n = String(r.count)
        const right = L.list.x + L.qty
        text(g, small, '×', right - textWidth(small, '×000'), y, listInk)
        text(g, small, n, right - textWidth(small, n), y, listInk)
      }
    }
    const desc = row ? (detail?.desc ?? '') : tr('FERMER LE SAC', 'CLOSE BAG')
    wrapGameText(normal, desc, L.desc.w).slice(0, 3).forEach((l, i) => text(g, normal, l, L.desc.x, L.desc.y + i * (info.bag.kind === 'kanto' ? 14 : 16), descInk))
    blit(g, img(icon), 0, 0, 24, 24, L.icon.x, L.icon.y)
  }

  const sprites = (g: Ctx, f: number): void => {
    frameNow.current = f
    const drop = swapAt.current ? Math.min(0, f - swapAt.current - 5) : 0
    blit(g, img(images.bag), 0, (drop < 0 ? 0 : L.frames[pocket]) * 64, 64, 64, L.bag.x, L.bag.y + drop)
    if (asking !== null) return
    const a = img(images['menu-arrows'])
    const wave = Math.round(Math.sin((f * Math.PI) / 16) * 2)
    // planche : gauche, haut, droite
    if (pocket === 1) blit(g, a, 0, 0, 16, 16, L.side[0][0] - 8 + wave, L.side[0][1] - 8)
    else blit(g, a, 0, 32, 16, 16, L.side[1][0] - 8 - wave, L.side[1][1] - 8)
    if (scroll > 0) blit(g, a, 0, 16, 16, 16, L.up[0] - 8, L.up[1] - 8 + wave)
    if (scroll + L.list.rows < total && a) {
      g.save()
      g.translate(0, (L.down[1] - wave) * 2 * S)
      g.scale(1, -1)
      blit(g, a, 0, 16, 16, 16, L.down[0] - 8, L.down[1] - 8 - wave)
      g.restore()
    }
  }

  const top = (g: Ctx): void => {
    if (asking === null || !row) return
    const frame = img(menuFrame)
    windowFrame(g, frame, 48, 120, 112, 32)
    const name = gbaUpper(row.name)
    text(g, normal, name, 48, 121, WIN_INK, Math.min(1, 112 / textWidth(normal, name)))
    text(g, normal, tr('est sélectionné.', 'is selected.'), 48, 137, WIN_INK)
    windowFrame(g, frame, 176, 120, 56, 32)
    actions.forEach((a, i) => {
      if (i === asking) text(g, normal, '▶', 176, 121 + i * 16, WIN_INK)
      text(g, normal, a, 184, 121 + i * 16, WIN_INK, Math.min(1, 48 / textWidth(normal, a)))
    })
  }

  const hits: Hit[] =
    asking !== null
      ? [
          { label: tr('Retour', 'Back'), x: 0, y: 0, w: 240, h: 160, onPick: () => setAsking(null) },
          ...actions.map((a, i) => ({ label: a, x: 176, y: 120 + i * 16, w: 56, h: 16, onHover: () => setAsking(i as 0 | 1), onPick: () => doAction(i as 0 | 1) }))
        ]
      : [
          ...shown.map((i) => ({
            label: rows[i]?.name ?? tr('Retour', 'Back'),
            x: L.list.x,
            y: lineY(i),
            w: L.list.w,
            h: 16,
            onHover: () => setCursor(i), // la souris ne fait pas défiler la liste
            onPick: () => {
              setCursor(i)
              pick(i)
            }
          })),
          ...L.side.map(([x, y], i) => ({ label: i ? tr('Poche suivante', 'Next pocket') : tr('Poche précédente', 'Previous pocket'), x: x - 10, y: y - 10, w: 20, h: 20, onPick: () => setPocket(i as 0 | 1) })),
          ...(scroll > 0 ? [{ label: tr('Monter', 'Up'), x: L.up[0] - 10, y: L.up[1] - 8, w: 20, h: 10, onPick: () => move(scroll - 1) }] : []),
          ...(scroll + L.list.rows < total ? [{ label: tr('Descendre', 'Down'), x: L.down[0] - 10, y: L.down[1] - 2, w: 20, h: 10, onPick: () => move(scroll + L.list.rows) }] : [])
        ]

  return (
    <div className="contents" onWheel={(e) => asking === null && move(cur + (e.deltaY > 0 ? 1 : -1))}>
      <RomScreen drawKey={JSON.stringify([pocket, cur, scroll, asking, rows, detail, icon, menuFrame])} base={base} sprites={sprites} top={top} hits={() => hits} />
    </div>
  )
}
