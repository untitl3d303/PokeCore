// Dessin d'une image de la machine à sous de Rouge Feu / Vert Feuille (240x160), dans l'ordre de la console : couleur de
// fond, symboles (rétrécis et assombris en haut et en bas comme un cylindre), meuble, chiffres, Mélofées, fiche des gains.
import type { KantoSlotGfx } from '@shared/kantoSlotTypes'
import type { KantoGame } from '@shared/kantoSlotGame'
import { REEL_LENGTH } from '@shared/kantoSlot'

export interface KantoImages {
  symbols: HTMLImageElement
  digits: HTMLImageElement
  fairy: HTMLImageElement
  help: HTMLImageElement
}

const SQUEEZE_TOP = 43 // 1re rangée d'écran déformée

const rgb = (c: number): [number, number, number] => [Math.round(((c & 31) * 255) / 31), Math.round((((c >> 5) & 31) * 255) / 31), Math.round((((c >> 10) & 31) * 255) / 31)]
const darken = (c: number, k: number): number => {
  const f = (v: number): number => v - ((v * k) >> 4)
  return f(c & 31) | (f((c >> 5) & 31) << 5) | (f((c >> 10) & 31) << 10)
}
const decode = (s: string): Uint8Array => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

// Meuble : redessiné seulement quand les lignes, les boutons ou les couleurs changent.
export class KantoMachineLayer {
  private readonly tiles: Uint8Array
  private readonly map: Uint16Array
  private readonly canvas = document.createElement('canvas')
  private key = ''

  constructor(private readonly gfx: KantoSlotGfx) {
    this.tiles = decode(gfx.tiles)
    const raw = decode(gfx.map)
    this.map = new Uint16Array(32 * 20)
    for (let i = 0; i < this.map.length; i++) this.map[i] = raw[i * 2] | (raw[i * 2 + 1] << 8)
    this.canvas.width = 240
    this.canvas.height = 160
  }

  draw(g: KantoGame): HTMLCanvasElement {
    const winning = g.phase === 'winWait' || g.phase === 'pay' || g.phase === 'winEnd'
    const won = winning && g.result ? g.result.lines : []
    const light = winning ? [0, 1, 2, 1][Math.floor(g.winT / 9) % 4] : -1
    const blend = winning ? Math.floor(256 * Math.sin((((8 * (g.winT + 1)) & 0x7f) * Math.PI) / 128)) >> 5 : 0
    const key = [g.lit, won.join(''), light, blend, g.pressed.join()].join('|')
    if (key === this.key) return this.canvas
    this.key = key
    const map = this.map.slice()
    const paint = (line: number, pal: number): void => {
      for (const c of this.gfx.lineCells[line]) map[c] = (map[c] & 0x0fff) | (pal << 12)
    }
    g.rules.lines.forEach((l, i) => paint(i, g.lit >= l.bet ? 5 : 4))
    for (const i of won) paint(i, 6)
    g.pressed.forEach((down, reel) => {
      if (down) this.gfx.buttons[reel].forEach((c, j) => (map[c] = 0xc0 + j))
    })
    const pal = this.gfx.pal.slice()
    if (light >= 0) this.gfx.lights[light].forEach((c, i) => (pal[16 + i] = c))
    // lignes gagnantes : la palette des lignes misées, assombrie par vagues sauf ses couleurs 2 et 4
    for (let i = 0; i < 16; i++) pal[0x60 + i] = darken(this.gfx.pal[0x50 + i] ?? 0, i === 2 || i === 4 ? 0 : blend)

    const ctx = this.canvas.getContext('2d')!
    const img = ctx.createImageData(240, 160)
    for (let ty = 0; ty < 20; ty++)
      for (let tx = 0; tx < 30; tx++) {
        const e = map[ty * 32 + tx]
        for (let y = 0; y < 8; y++)
          for (let x = 0; x < 8; x++) {
            const sx = e & 0x400 ? 7 - x : x
            const sy = e & 0x800 ? 7 - y : y
            const b = this.tiles[(e & 0x3ff) * 32 + sy * 4 + (sx >> 1)] ?? 0
            const ci = sx & 1 ? b >> 4 : b & 15
            if (ci) img.data.set([...rgb(pal[(e >> 12) * 16 + ci] ?? 0), 255], ((ty * 8 + y) * 240 + tx * 8 + x) * 4)
          }
      }
    ctx.putImageData(img, 0, 0)
    return this.canvas
  }
}

function fairyFrame(gfx: KantoSlotGfx, anim: number, t: number): number {
  const frames = gfx.fairyAnims[anim]
  const total = frames.reduce((n, f) => n + f.dur, 0)
  let at = total ? t % total : 0
  for (const f of frames) {
    if (at < f.dur) return f.frame
    at -= f.dur
  }
  return frames[0]?.frame ?? 0
}

export function drawKanto(ctx: CanvasRenderingContext2D, g: KantoGame, gfx: KantoSlotGfx, im: KantoImages, machine: KantoMachineLayer): void {
  ctx.imageSmoothingEnabled = false
  ctx.fillStyle = `rgb(${rgb(gfx.backdrop).join()})`
  ctx.fillRect(0, 0, 240, 160)
  for (let reel = 0; reel < 3; reel++) {
    gfx.reelY.forEach((cy, j) => {
      const sym = g.rules.reels[reel][(g.pos[reel] + j) % REEL_LENGTH]
      const top = cy + g.sub[reel] * 8 - 16
      for (let row = 0; row < 32; row++) {
        const w = (32 * 256) / (gfx.squeeze[top + row - SQUEEZE_TOP] ?? 256)
        ctx.drawImage(im.symbols, sym * 32, row, 32, 1, gfx.reelX[reel] - w / 2, top + row, w, 1)
      }
    })
  }
  gfx.shade.forEach((k, i) => {
    if (!k || i >= 84) return
    ctx.fillStyle = `rgba(0,0,0,${k / 16})`
    ctx.fillRect(0, SQUEEZE_TOP + i, 240, 1)
  })
  ctx.drawImage(machine.draw(g), 0, 0)
  const number = (xs: number[], n: number): void => {
    const s = String(n).padStart(xs.length, '0')
    xs.forEach((x, i) => ctx.drawImage(im.digits, Number(s[i]) * 8, 0, 8, 16, x - 4, gfx.digitY - 8, 8, 16))
  }
  number(gfx.credit, g.coins)
  number(gfx.payout, g.payout)
  const frame = fairyFrame(gfx, g.fairy, g.fairyT)
  gfx.fairies.forEach((p, i) => {
    ctx.save()
    ctx.translate(p.x, p.y)
    if (i === 1) ctx.scale(-1, 1)
    ctx.drawImage(im.fairy, frame * 32, 0, 32, 32, -16, -16, 32, 32)
    ctx.restore()
  })
  // fiche des gains : elle glisse depuis la gauche
  if (g.phase === 'help' && g.slide > 0) {
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 0, Math.min(240, g.slide), 160)
    ctx.clip()
    ctx.drawImage(im.help, g.slide - 256, 0)
    ctx.restore()
  }
}
