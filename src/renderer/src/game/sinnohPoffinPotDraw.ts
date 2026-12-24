// Dessin de la cuisson : à gauche le four, le temps et les messages ; à droite la marmite.
import { tr } from '@shared/lang/tr'
import { STIR_FAST, STIR_SLOW } from '@shared/sinnohPoffin'
import type { CookArt } from '@shared/sinnohPoffinBox'
import { PHASE_TURNS, TICK_MS, batterFade, swell, type Pot } from '@shared/sinnohPoffinStir'
import type { CookPics } from './sinnohPoffinCook'
import type { Pen } from './sinnohSealsDraw'

const R = 256
export const CENTER = { x: R + 128, y: 96 }

export interface Effect {
  kind: 'spill' | 'burn' | 'smoke'
  phase: number
  age: number
}

export interface PotScene {
  art: CookArt
  pics: CookPics
  pot: Pot
  count: number // images du décompte ; -1 : on cuit
  over: boolean
  effects: Effect[]
  message: string
  spoon: number | null
  asking: boolean
}

export const clock = (frames: number): string => {
  const cs = Math.floor((frames * TICK_MS) / 10)
  return `${Math.floor(cs / 6000)}:${String(Math.floor(cs / 100) % 60).padStart(2, '0')}:${String(cs % 100).padStart(2, '0')}`
}

function centered(pen: Pen, img: HTMLImageElement, x: number, y: number, scale = 1, turn = 0, alpha = 1): void {
  if (!img.width) return
  const { g } = pen
  g.save()
  g.globalAlpha = alpha
  g.translate(x, y)
  g.rotate(turn)
  g.drawImage(img, (-img.width * scale) / 2, (-img.height * scale) / 2, img.width * scale, img.height * scale)
  g.restore()
}

function kitchen(pen: Pen, s: PotScene): void {
  const { pot, art } = s
  pen.g.drawImage(s.pics.back, 0, 0)
  pen.panel(4, 4, 72, 40)
  pen.text(art.texts.time, 40, 6, 1)
  pen.text(clock(pot.frames), 40, 23, 1)
  const phase = Math.min(3, pot.phase + 1)
  pen.panel(180, 4, 72, 40)
  pen.text(`${tr('Temps', 'Stage')} ${phase}/3`, 216, 6, 1)
  pen.text(`${tr('Tours', 'Turns')} ${pot.turns}/${PHASE_TURNS}`, 216, 23, 1)
  pen.panel(4, 48, 72, 40)
  pen.text(`${art.texts.spilled} ${pot.stir.spills}`, 40, 50, 1)
  pen.text(`${art.texts.burnt} ${pot.stir.burns}`, 40, 67, 1)
  // jauge de vitesse : la bande verte est la bonne allure
  const x = (v: number): number => 24 + Math.round((v / STIR_FAST) * 208)
  pen.panel(20, 132, 216, 14)
  pen.g.fillStyle = '#80d860'
  pen.g.fillRect(x(STIR_SLOW), 134, x(STIR_FAST) - x(STIR_SLOW) - 6, 10)
  pen.g.fillStyle = '#e84828'
  pen.g.fillRect(x(STIR_FAST) - 6, 134, 6, 10)
  pen.g.fillStyle = '#303030'
  pen.g.fillRect(Math.min(230, x(Math.abs(pot.speed))) - 1, 129, 3, 20)
  if (s.message) {
    pen.panel(24, 152, 208, 22)
    pen.text(s.message, 128, 155, 1)
  }
  pen.panel(4, 176, 62, 14, '#fff0f8', '#c05890')
  pen.text(tr('Quitter', 'Quit'), 35, 175, 1)
}

function stove(pen: Pen, s: PotScene): void {
  const { pot, pics } = s
  const { g } = pen
  const phase = Math.min(2, pot.phase)
  g.save()
  g.beginPath()
  g.rect(R, 0, 256, 192)
  g.clip()
  g.drawImage(pics.cloth, R, 0)
  centered(pen, pics.flames[phase], CENTER.x, CENTER.y + 32, 0.97 + 0.03 * Math.abs(Math.sin(pot.frames / 4))) // centre de l'image : (128, 96)
  const turn = pot.angle * ((Math.PI * 2) / 0x10000)
  const grow = swell(pot)
  if (phase < 2) centered(pen, pics.batters[phase + 1], CENTER.x, CENTER.y, grow, turn)
  centered(pen, pics.batters[phase], CENTER.x, CENTER.y, grow, turn, phase < 2 ? batterFade(pot) : 1)
  g.drawImage(pics.pot, R, 0)
  for (const e of s.effects) {
    const fade = 1 - e.age / 30
    for (let i = 0; i < 4; i++) {
      const a = i * 1.57 + 0.7 + e.phase
      const d = e.kind === 'spill' ? 62 + e.age / 2 : 34
      const img = e.kind === 'spill' ? pics.bubbles[e.phase] : pics.smoke[e.kind === 'burn' ? 1 : 0]
      centered(pen, img, CENTER.x + Math.cos(a) * d, CENTER.y + Math.sin(a) * d - (e.kind === 'spill' ? 0 : e.age), 1, 0, fade)
    }
  }
  const at = s.spoon ?? -0.8
  if (s.count < 0 && !s.over) {
    centered(pen, pics.spoon, CENTER.x + Math.cos(at) * 44, CENTER.y + Math.sin(at) * 44 - 16)
    centered(pen, pics.arrows[pot.dir], CENTER.x, CENTER.y - 8, 1, 0, 0.85)
  }
  if (s.count >= 0) {
    const img = s.count < 90 ? pics.digits[2 - Math.floor(s.count / 30)] : pics.go
    centered(pen, img, CENTER.x, CENTER.y)
  } else if (pot.frames < 20) centered(pen, pics.go, CENTER.x, CENTER.y)
  if (s.over) centered(pen, pics.done, CENTER.x, CENTER.y)
  g.restore()
}

export function paintPot(pen: Pen, s: PotScene): void {
  kitchen(pen, s)
  stove(pen, s)
  if (!s.asking) return
  pen.panel(30, 60, 196, 84)
  pen.text(tr('Abandonner la cuisson ?', 'Give up cooking?'), 128, 68, 1)
  pen.text(tr('La Baie sera perdue.', 'The Berry will be lost.'), 128, 86, 1)
  for (const [x, label] of [[64, tr('OUI', 'YES')], [136, tr('NON', 'NO')]] as const) {
    pen.panel(x, 110, 56, 22, '#fff0f8', '#c05890')
    pen.text(label, x + 28, 113, 1)
  }
}
