// Roulette (Émeraude) : sprites (billes, icônes de la roue, jetons, en-têtes, champignon / oiseau et ombres) dessinés point par
// point depuis la feuille de la ROM. Ordre de la console : priorité (0 devant), puis sous-priorité (petite = devant).
import { BALL_SEQ, DUMMY_SEQ, SHROOM_SEQ, TAILLOW_SEQ, imgOf } from '@shared/rouletteAnim'
import type { RSprite, RouletteGame } from '@shared/rouletteSimTypes'
import type { RouletteTemplate } from '@shared/rouletteTypes'
import { SCREEN_H, SCREEN_W, type RouletteRes } from './rouletteDrawBg'

export interface DrawSpr {
  tpl: number
  img: number
  cx: number // centre à l'écran
  cy: number
  pri: number
  sub: number
  order: number
  angle?: number // degrés, sens des aiguilles d'une montre
  sx?: number // échelle (256 = normale)
  sy?: number
  alpha?: { eva: number; evb: number } // mélange : devant x eva/16 + dessous x evb/16
}

const firstImg = (t: RouletteTemplate): number => t.anims[0]?.[0]?.img ?? Number(Object.keys(t.cells)[0] ?? 0)
const frame = (t: RouletteTemplate, i: number): number => t.anims[0]?.[i]?.img ?? firstImg(t)

// Position écran d'un sprite de la console (la roue décale ses sprites « suivants »).
function pos(g: RouletteGame, s: RSprite): [number, number] {
  return [s.x + s.x2 + (s.follow ? g.coordX : 0), s.y + s.y2 + (s.follow ? g.coordY : 0)]
}

// Grille de mise : numéro d'image du multiplicateur (comme la console : selon les touches déjà faites).
function multiplierFrame(g: RouletteGame): number {
  const sel = g.phase === 'select' || g.phase === 'selectFirst' ? g.sel : g.betSel
  const s = g.rules.selections[sel]
  if (!s) return 0
  if (s.baseMultiplier === 3) return g.colorHits[sel / 5 - 1] > 3 ? 0 : g.colorHits[sel / 5 - 1] + 1
  if (s.baseMultiplier === 4) return g.pokeHits[sel - 1] > 2 ? 0 : g.pokeHits[sel - 1] + 2
  return g.hitFlags & s.flag ? 0 : 4
}

export function collectSprites(g: RouletteGame, res: RouletteRes): DrawSpr[] {
  const m = res.meta
  const out: DrawSpr[] = []
  const seen: Record<string, number> = {}
  const left = Math.max(0, 6 - g.ballNum)
  const t0 = g.minBet === 1 ? 2 : 0
  const add = (d: Omit<DrawSpr, 'order'>): void => void out.push({ ...d, order: out.length })
  m.sprites.forEach((s) => {
    const t = m.templates[s.tpl]
    const n = (seen[t.role] = (seen[t.role] ?? -1) + 1)
    const base = { tpl: s.tpl, cx: s.x, cy: s.y, pri: t.priority, sub: s.sub }
    const grid = g.gridX
    const img = firstImg(t)
    switch (t.role) {
      case 'ball': {
        if (n < 6) {
          const b = g.balls[n].spr
          if (b.visible) add({ ...base, img: imgOf(b.anim, BALL_SEQ), cx: pos(g, b)[0], cy: pos(g, b)[1] })
        } else {
          const sq = g.hitSquares[n - 6]
          const sel = g.rules.selections[sq]
          if (sq && sel) add({ ...base, img: BALL_SEQ[8].f[0][0], cx: (sel.x + 1) * 8 + 4 + grid, cy: (sel.y + 1) * 8 + 3, pri: 1 })
        }
        break
      }
      case 'wheelCenter': add({ ...base, img, cx: 116 + g.coordX, cy: 80 + g.coordY, angle: g.wheelAngle }); break
      case 'wheelIcon': {
        if (g.iconHidden[n]) break
        const a = (((g.wheelAngle + 15 + 30 * n) % 360) * Math.PI) / 180
        add({ ...base, img, cx: Math.round(116 + g.coordX + 40 * Math.sin(a)), cy: Math.round(80 + g.coordY - 40 * Math.cos(a)), angle: g.wheelAngle })
        break
      }
      case 'creditDigit': {
        const digits = String(Math.min(9999, g.coins)).padStart(4, '0')
        const first = digits.search(/[1-9]/)
        if (n >= (first < 0 ? 3 : first)) add({ ...base, img: frame(t, Number(digits[n])) })
        break
      }
      case 'multiplier': add({ ...base, img: frame(t, multiplierFrame(g)), cx: s.x + grid }); break
      case 'ballCounter': {
        const k = Math.max(0, Math.min(2, left - 2 * n))
        add({ ...base, img: frame(t, k === 2 ? 0 : t0 + (k === 1 ? 1 : 2)) })
        break
      }
      case 'cursor': {
        const sel = g.rules.selections[g.winSquare]
        if (g.showCursor && sel) add({ ...base, img, cx: (sel.x + 2) * 8 + grid, cy: (sel.y + 2) * 8 })
        break
      }
      case 'gridIcon': {
        const slot = g.rules.slots[n]
        const hit = slot && g.hitFlags & slot.flag
        if (!hit || (g.showCursor && slot.square === g.winSquare)) add({ ...base, img, cx: s.x + grid })
        break
      }
      case 'pokeHeader': add({ ...base, img: frame(t, g.headerLit === n ? 1 : 0), cx: s.x + grid }); break
      case 'colorHeader': add({ ...base, img, cx: s.x + grid }); break
      default: add({ ...base, img })
    }
  })
  // champignon / oiseau : sous-priorités de la console (monstre 50, ombre 51, ombre de la bille 59)
  const mon = g.mon
  if (mon) {
    const tplOf = (role: string, k = 0): number => m.templates.map((t, i) => (t.role === role ? i : -1)).filter((i) => i >= 0)[k]
    const part = (p: { spr: RSprite } | null, tpl: number, sub: number, seq: typeof DUMMY_SEQ | null): void => {
      if (!p || !p.spr.visible || tpl === undefined) return
      const [cx, cy] = pos(g, p.spr)
      const t = m.templates[tpl]
      add({
        tpl, img: seq ? imgOf(p.spr.anim, seq) : firstImg(t), cx, cy, pri: t.priority, sub, sx: p.spr.scaleX, sy: p.spr.scaleY,
        alpha: p.spr.blend ? (g.blendAlpha ?? { eva: 10, evb: 6 }) : undefined
      })
    }
    if (mon.kind === 'shroomish') {
      part(mon.mon, tplOf('shroomish'), 50, SHROOM_SEQ)
      part(mon.ballShadow, tplOf('shroomishShadow', 0), 59, null)
      part(mon.shadow, tplOf('shroomishShadow', 1), 51, null)
    } else {
      part(mon.mon, tplOf('taillow'), 50, TAILLOW_SEQ)
      part(mon.shadow, tplOf('taillowShadow'), 51, null)
    }
  }
  return out
}

// Un sprite sur le tampon (copie directe, ou avec rotation / échelle / mélange).
export function blit(out: Uint8ClampedArray, res: RouletteRes, d: DrawSpr): void {
  const t = res.meta.templates[d.tpl]
  const cell = t.cells[d.img]
  if (!cell) return
  const { atlas } = res
  const [sx, sy] = [(d.sx ?? 256) / 256, (d.sy ?? 256) / 256]
  const rot = d.angle !== undefined && d.angle % 360 !== 0
  const a = ((d.angle ?? 0) * Math.PI) / 180
  const [cos, sin] = [Math.cos(a), Math.sin(a)]
  const r = Math.ceil((Math.hypot(t.w, t.h) / 2) * Math.max(sx, sy)) + 1
  const plain = !rot && sx === 1 && sy === 1
  const [x0, y0] = plain ? [d.cx - (t.w >> 1), d.cy - (t.h >> 1)] : [d.cx - r, d.cy - r]
  const [bw, bh] = plain ? [t.w, t.h] : [2 * r + 1, 2 * r + 1]
  for (let j = 0; j < bh; j++)
    for (let i = 0; i < bw; i++) {
      const x = x0 + i
      const y = y0 + j
      if (x < 0 || y < 0 || x >= SCREEN_W || y >= SCREEN_H) continue
      let u = i
      let v = j
      if (!plain) {
        const dx = (x - d.cx) / sx
        const dy = (y - d.cy) / sy
        u = Math.floor(dx * cos + dy * sin + t.w / 2)
        v = Math.floor(-dx * sin + dy * cos + t.h / 2)
        if (u < 0 || v < 0 || u >= t.w || v >= t.h) continue
      }
      const s = ((cell.y + v) * atlas.w + cell.x + u) * 4
      if (!atlas.px[s + 3]) continue
      const o = (y * SCREEN_W + x) * 4
      for (let c = 0; c < 3; c++) out[o + c] = d.alpha ? Math.min(255, (atlas.px[s + c] * d.alpha.eva + out[o + c] * d.alpha.evb) / 16) : atlas.px[s + c]
    }
}

export function drawSprites(out: Uint8ClampedArray, res: RouletteRes, list: DrawSpr[], pri: number): void {
  list
    .filter((d) => d.pri === pri)
    .sort((a, b) => b.sub - a.sub || b.order - a.order) // le plus au fond d'abord
    .forEach((d) => blit(out, res, d))
}
