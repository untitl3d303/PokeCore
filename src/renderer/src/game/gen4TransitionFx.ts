// Effets d'écran des transitions de Sinnoh qui ne viennent d'aucune image de la ROM : reconstitués.
export function drawEffect(g: CanvasRenderingContext2D, op: string, p: number, W: number, H: number, logo?: HTMLImageElement): void {
  g.fillStyle = '#000'
  const rect = (x: number, y: number, w: number, h: number): void => g.fillRect(Math.floor(x), Math.floor(y), Math.ceil(w), Math.ceil(h))
  const redraw = (dx: number, dy: number, w: number, h: number): void => {
    g.drawImage(g.canvas, 0, 0, W, H, dx, dy, w, h)
  }
  switch (op) {
    case 'tranches-horizontales':
      for (let i = 0; i < 12; i++) rect(i % 2 ? W * (1 - p) : 0, (i * H) / 12, W * p, H / 12)
      return
    case 'balls-traversent':
      for (let i = 0; i < 3; i++) {
        const right = i % 2 === 0
        const x = right ? -16 + (W + 32) * p : W + 16 - (W + 32) * p
        const y = (i + 0.5) * (H / 3)
        rect(right ? 0 : x, y - H / 6, right ? x : W - x, H / 3)
        for (const [color, from, to] of [['#e83838', Math.PI, 2 * Math.PI], ['#f8f8f8', 0, Math.PI]] as const) {
          g.fillStyle = color
          g.beginPath()
          g.arc(x, y, 14, from, to)
          g.fill()
        }
        g.fillStyle = '#000'
        rect(x - 14, y - 1, 28, 2)
        rect(x - 3, y - 3, 6, 6)
      }
      return
    case 'vagues':
      for (let y = 0; y < H; y += 2) g.drawImage(g.canvas, 0, y, W, 2, Math.round(Math.sin(y / 9 + p * 12) * 14 * p), y, W, 2)
      rect(0, H * (1 - p), W, H * p)
      return
    case 'zoom-et-fondu':
    case 'camera-avance':
    case 'camera-recule': {
      const k = op === 'camera-recule' ? 1 - 0.3 * p : 1 + (op === 'zoom-et-fondu' ? 1.5 : 0.6) * p
      if (op === 'camera-recule') rect(0, 0, W, H * 0.15 * p)
      redraw((W * (1 - k)) / 2, (H * (1 - k)) / 2, W * k, H * k)
      return
    }
    case 'sigle-galaxie-grossit': {
      g.globalAlpha = Math.min(0.85, p * 2)
      rect(0, 0, W, H)
      g.globalAlpha = 1
      if (logo) g.drawImage(logo, (W - logo.width * 2 * p) / 2, (H - logo.height * 2 * p) / 2, logo.width * 2 * p, logo.height * 2 * p)
      return
    }
    case 'damier-se-referme':
      for (let y = 0; y < 8; y++)
        for (let x = 0; x * 24 < W; x++) {
          const k = Math.max(0, Math.min(1, p * 2 - ((x + y) % 2)))
          rect(x * 24 + 12 * (1 - k), y * 24 + 12 * (1 - k), 24 * k, 24 * k)
        }
      return
    case 'ecran-se-coupe':
      redraw(-W * p, 0, W, H)
      rect(W * (1 - p), 0, W * p, H / 2)
      rect(0, H / 2, W * p, H / 2)
      return
    case 'bandes-croisees':
      for (let i = 0; i < 8; i++) rect((i % 2 ? 1 - p : p - 1) * W, (i * H) / 8, W, H / 8)
      return
    default: // particules et ondes des créatures légendaires : anneaux
      g.strokeStyle = '#f8f8f8'
      g.lineWidth = 3
      for (let i = 0; i < 5; i++) {
        g.beginPath()
        g.arc(W / 2, H / 2, ((p * 2 + i / 5) % 1) * W * 0.6, 0, 2 * Math.PI)
        g.stroke()
      }
  }
}
