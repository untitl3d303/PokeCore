// Après la cuisson : le résultat, le Poffin rangé dans la boîte, puis « continuer ? ».
import { tr } from '@shared/lang/tr'
import type { CookArt, CookDone } from '@shared/sinnohPoffinBox'
import { audio } from '../audio'
import type MapScene from './MapScene'
import type { CookPics } from './sinnohPoffinCook'
import type { PotRun } from './sinnohPoffinPot'
import { clock } from './sinnohPoffinPotDraw'
import type { Pen } from './sinnohSealsDraw'
import { screen, type SealFont, type View } from './sinnohSealsScreen'

/** Coupe un message en lignes de `width` lettres au plus. */
export function wrap(text: string, width = 36): string[] {
  const lines = ['']
  for (const w of text.split(' ')) {
    if ((lines[lines.length - 1] + ' ' + w).length > width) lines.push(w)
    else lines[lines.length - 1] = (lines[lines.length - 1] + ' ' + w).trim()
  }
  return lines
}

function message(pen: Pen, x: number, text: string): void {
  pen.panel(x + 4, 140, 248, 48)
  wrap(text).slice(0, 2).forEach((l, i) => pen.text(l, x + 12, 147 + i * 17))
}

/** Un message seul, à fermer. */
export async function say(scene: MapScene, font: SealFont, text: string): Promise<void> {
  await screen(scene, (close) => ({
    spots: () => [{ id: 'ok', x: 4, y: 140, w: 248, h: 48 }],
    paint: (pen) => message(pen, 0, text),
    act: close,
    back: close,
    click: () => (close(), true)
  }), font, { help: tr('Clic ou A : continuer.', 'Click or A: go on.') })
}

/** Vrai : cuisiner encore. */
export async function playResult(
  scene: MapScene,
  r: { art: CookArt; pics: CookPics; font: SealFont; done: CookDone; run: PotRun; name: string; player: string }
): Promise<boolean> {
  const { art, done, run } = r
  const t = art.texts
  const lines = [done.stored ? t.stored.replace('{j}', r.player) : t.full]
  if (done.stored) lines.push(done.full ? t.full : done.berries ? t.again : t.noBerry)
  const ask = done.stored && !done.full && done.berries
  let step = 0 // 0 : tableau ; puis les messages
  let again = false
  if (art.sounds.result >= 0) void audio.playSe(art.sounds.result)
  await screen(scene, (close) => {
    const next = (): void => {
      if (++step > lines.length) close()
    }
    const asking = (): boolean => ask && step === lines.length
    const view: View = {
      spots: () => (asking() ? [{ id: 'yes', x: 396, y: 164, w: 50, h: 24 }, { id: 'no', x: 454, y: 164, w: 50, h: 24 }] : [{ id: 'next', x: 4, y: 140, w: 248, h: 48 }]),
      paint: (pen) => {
        pen.g.drawImage(r.pics.back, 0, 0)
        pen.g.drawImage(r.pics.cloth, 256, 0)
        pen.g.drawImage(r.pics.pot, 256, 0)
        pen.panel(16, 4, 224, 130)
        pen.text(t.result, 128, 10, 1)
        const rows: [string, string][] = [
          [t.time, clock(run.frames)],
          [t.spilled, t.times.replace('{n}', String(run.spills))],
          [t.burnt, t.times.replace('{n}', String(run.burns))],
          [t.count, done.stored ? '1' : '0']
        ]
        rows.forEach(([k, v], i) => {
          pen.text(k, 28, 32 + i * 18)
          pen.text(v, 228, 32 + i * 18, 2)
        })
        pen.text(t.line.replace('{p}', r.name).replace('{l}', String(done.level)).replace('{c}', '1'), 128, 112, 1)
        const cake = r.pics.cakes[done.poffin.type]
        if (cake.width) pen.g.drawImage(cake, 384 - cake.width, 96 - cake.height, cake.width * 2, cake.height * 2)
        pen.panel(260, 4, 248, 18)
        pen.text(r.name, 384, 5, 1)
        if (step) message(pen, 0, lines[step - 1])
        else {
          pen.panel(96, 166, 64, 20, '#fff0f8', '#c05890')
          pen.text('OK', 128, 168, 1)
        }
        if (asking()) {
          for (const [x, label] of [[396, tr('OUI', 'YES')], [454, tr('NON', 'NO')]] as const) {
            pen.panel(x, 164, 50, 24, '#fff0f8', '#c05890')
            pen.text(label, x + 25, 168, 1)
          }
        }
      },
      act: (id) => {
        if (id === 'yes' || id === 'no') {
          again = id === 'yes'
          close()
        } else next()
      },
      back: () => (asking() ? close() : next()),
      click: () => (asking() ? false : (next(), true))
    }
    return view
  }, r.font, { width: 512, help: tr('Clic ou A : continuer.', 'Click or A: go on.') })
  return again
}
