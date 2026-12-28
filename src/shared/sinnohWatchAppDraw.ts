// Montre de Sinnoh : dessin des applis en plus, avec les images de la ROM. Code pur.
import { blit, fill, type Img } from './dsImg'
import type { WatchApp } from './sinnohWatchApps'
import type { WatchArt, WatchSprite, WatchState } from './sinnohWatchArt'
import { CANVAS_H, CANVAS_W, DOT_H, DOT_W, dotsOf, kitchenLeft, LINK_SEARCH_MS, monthShape, watchMoreStart } from './sinnohWatchAppState'

const put = (dst: Img, s: WatchSprite | undefined, x: number, y: number): void => {
  if (s) blit(dst, s.img, x + s.x, y + s.y)
}

/** Sprite tourné autour de son centre de pose (degrés, sens des aiguilles). */
function turned(dst: Img, s: WatchSprite, cx: number, cy: number, deg: number): void {
  const a = (deg * Math.PI) / 180
  const cos = Math.cos(a)
  const sin = Math.sin(a)
  const r = Math.ceil(Math.hypot(Math.max(-s.x, s.img.width + s.x), Math.max(-s.y, s.img.height + s.y)))
  for (let y = -r; y <= r; y++)
    for (let x = -r; x <= r; x++) {
      const sx = Math.floor(x * cos + y * sin) - s.x
      const sy = Math.floor(-x * sin + y * cos) - s.y
      const dx = cx + x
      const dy = cy + y
      if (sx < 0 || sy < 0 || sx >= s.img.width || sy >= s.img.height || dx < 0 || dy < 0 || dx >= dst.width || dy >= dst.height) continue
      const i = (sy * s.img.width + sx) * 4
      if (s.img.rgba[i + 3]) dst.rgba.set(s.img.rgba.subarray(i, i + 4), (dy * dst.width + dx) * 4)
    }
}

function canvasOn(dst: Img, pixels: Uint8Array, ink: number[]): void {
  for (let y = 0; y < CANVAS_H; y++)
    for (let x = 0; x < CANVAS_W; x++) if (pixels[y * CANVAS_W + x]) fill(dst, 16 + x, 16 + y, 1, 1, ink)
}

export function drawWatchMore(screen: Img, art: WatchArt, app: WatchApp, s: WatchState): void {
  const a = art.more
  const m = s.more ?? watchMoreStart()
  const prefs = s.data.prefs ?? {}
  if (app === 'analog') {
    turned(screen, a.hands[1], 116, 100, (s.hours % 12) * 30 + Math.floor(s.minutes / 2))
    turned(screen, a.hands[0], 116, 100, s.minutes * 6)
  }
  if (app === 'counter') {
    put(screen, a.counter[m.pressed ? 1 : 0], 114, 128)
    ;[...String(m.counter).padStart(4, '0')].forEach((d, i) => put(screen, art.small[Number(d)], 88 + 16 * i, 64))
  }
  if (app === 'coin') {
    const cell = m.coin.flying ? [0, 1, 2, 1][Math.floor(m.coin.t / 4) % 4] : m.coin.heads ? 0 : 2
    put(screen, a.coin[cell], 112, Math.round(m.coin.y))
  }
  if (app === 'memo') {
    canvasOn(screen, m.memo, art.dark)
    put(screen, a.memo[m.eraser ? 2 : 0], 192, 56)
    put(screen, a.memo[m.eraser ? 1 : 3], 192, 136)
  }
  if (app === 'roulette') {
    canvasOn(screen, m.wheel, art.dark)
    turned(screen, a.roulette[0], 96, 96, (m.spin.angle * 360) / 0x10000)
    put(screen, a.roulette[m.spin.mode === 'draw' ? 1 : 2], 187, 50)
    put(screen, a.roulette[m.spin.mode === 'spin' ? 3 : 4], 187, 96)
    put(screen, a.roulette[m.spin.mode === 'draw' ? 5 : 6], 187, 142)
  }
  if (app === 'kitchen') {
    const k = m.kitchen
    const left = kitchenLeft(k, Date.now())
    const digits = k.mode === 'edit' ? k.digits : [...String(Math.floor(left / 60)).padStart(2, '0'), ...String(left % 60).padStart(2, '0')].map(Number)
    digits.forEach((d, i) => put(screen, art.small[d], [80, 96, 128, 144][i], 112))
    if (k.mode === 'edit')
      for (const x of [80, 96, 128, 144]) {
        put(screen, a.kitchen[4], x, 88)
        put(screen, a.kitchen[5], x, 136)
      }
    // les bras battent pendant le compte à rebours
    const beat = (k.mode === 'run' || k.mode === 'ring') && Math.floor(Date.now() / (k.mode === 'ring' ? 150 : 500)) % 2 === 1
    put(screen, a.kitchen[beat ? 3 : 2], 48, 56)
    put(screen, a.kitchen[beat ? 1 : 0], 176, 56)
    put(screen, a.kitchen[k.mode === 'run' ? 7 : 6], 48, 160)
    put(screen, a.kitchen[k.mode === 'pause' ? 9 : 8], 112, 160)
    put(screen, a.kitchen[10], 176, 160)
  }
  if (app === 'color') put(screen, a.slider, 56 + 16 * (prefs.color ?? 0), 148)
  if (app === 'link') {
    put(screen, a.link[10], 112, 150)
    if (m.link) {
      const flick = Math.floor(m.link.t / 250) % 2
      put(screen, a.link[m.link.t < LINK_SEARCH_MS ? [7, 9][flick] : [8, 9][flick]], 112, 102)
    }
  }
  if (app === 'dotart') {
    const tones = [art.back, art.ink, art.mid, art.dark]
    dotsOf(prefs).forEach((v, i) => fill(screen, 16 + 8 * (i % DOT_W), 16 + 8 * ((i / DOT_W) | 0), 8, 8, tones[v]))
    void DOT_H
  }
  if (app === 'calendar') {
    const now = new Date()
    const month = now.getMonth() + 1
    const { first, days } = monthShape(now)
    blit(screen, a.calendar.months[month - 1], 96, 16)
    for (let day = 1; day <= days; day++) {
      const cell = first + day - 1
      const x = 32 + 24 * (cell % 7)
      const y = 40 + 24 * Math.floor(cell / 7)
      blit(screen, prefs.marks?.includes(`${month}-${day}`) ? a.calendar.marked : a.calendar.unmarked, x, y)
      const set = a.calendar.digits[cell % 7 === 0 ? 1 : 0]
      if (day >= 10) blit(screen, set[Math.floor(day / 10)], x, y)
      blit(screen, set[day % 10], x + 8, y)
    }
    const today = first + now.getDate() - 1
    put(screen, a.calendar.box, 40 + 24 * (today % 7), 48 + 24 * Math.floor(today / 7))
  }
}
