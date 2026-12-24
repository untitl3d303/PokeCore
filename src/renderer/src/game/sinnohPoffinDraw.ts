// Écran de droite de la Boîte à Poffins : le pentagone des saveurs d'un Poffin ou des qualités d'un {#Mon}.
import type { Pen } from './sinnohSealsDraw'

/** Sommets du pentagone du fond de la ROM, dans l'ordre des saveurs (épicé, sec, sucré, amer, acide). */
const TOPS: [number, number][] = [[128, 47], [190, 93], [167, 167], [89, 167], [66, 93]]
const CENTER: [number, number] = [128, 112]
const LABELS: [number, number, number][] = [[128, 26, 1], [198, 84, 0], [174, 160, 0], [82, 160, 2], [66, 84, 2]] // x, y, alignement
const COLORS = ['#d83830', '#2870d8', '#d840a0', '#289838', '#b08800']

/** `values` sur `max`, `names` aux cinq pointes ; `dx` : bord gauche de l'écran. */
export function pentagon(pen: Pen, dx: number, values: number[], max: number, names: string[]): void {
  const { g } = pen
  g.beginPath()
  values.forEach((v, i) => {
    const k = Math.max(0.04, Math.min(1, v / max))
    g.lineTo(dx + CENTER[0] + (TOPS[i][0] - CENTER[0]) * k, CENTER[1] + (TOPS[i][1] - CENTER[1]) * k)
  })
  g.closePath()
  g.fillStyle = 'rgba(232,80,168,.55)'
  g.fill()
  g.strokeStyle = '#c02880'
  g.lineWidth = 1
  g.stroke()
  values.forEach((v, i) => {
    const [x, y, align] = LABELS[i]
    pen.text(names[i], dx + x, y, align, COLORS[i], '#f8f8f8')
    pen.text(String(v), dx + x, y + (i ? 12 : 11), align, '#404040', '#f8f8f8')
  })
}
