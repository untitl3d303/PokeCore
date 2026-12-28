// Colonnes Lances à l'écran : la scène au rythme de la console (30 images par seconde), ses sons et ses phrases.
// Posée dans le cadre du jeu, sous la boîte de dialogue. À la moindre panne, le script continue aussitôt.
import { SE, SONG, SPEAR_FPS, SPEAR_LINES, SpearDemo, type SpearData, type SpearEvent } from '@shared/spearDemo'
import { audio } from '../audio'
import { DemoGl } from './demoGl'
import { SPEAR_CLEAR, SpearScene } from './spearDemoScene'

const MAX_TICKS = 6000 // images hors lecture : la scène en dure bien moins
const BLACK_MS = 4000 // voile gardé à la fin si la carte ne change pas
const FADE_MS = 200

const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms))

function sound(e: Exclude<SpearEvent, { kind: 'say' }>): void {
  if (e.kind === 'se') void audio.playSe(e.id, e.pan)
  else if (e.kind === 'cry') void audio.playCry(e.id, { pan: e.pan })
  else if (e.kind === 'music') void audio.playSong(e.id, { loop: true, fadeMs: 0 })
  else if (e.kind === 'fadeMusic') audio.stopSong((e.frames * 1000) / SPEAR_FPS)
}

function run(demo: SpearDemo, scene: SpearScene, gl: DemoGl, view: HTMLCanvasElement, kept: HTMLCanvasElement, say: (line: number) => Promise<void>): Promise<void> {
  const screen = view.getContext('2d')!
  const past = kept.getContext('2d')!
  return new Promise((resolve, reject) => {
    let last = 0
    let owed = 0
    let ticks = 0
    let over = false
    const step = (now: number): void => {
      if (over) return
      try {
        if (!view.isConnected || ticks > MAX_TICKS) return end()
        owed = Math.min(4, owed + (last ? ((now - last) / 1000) * SPEAR_FPS : 1))
        last = now
        let drawn = false
        for (; owed >= 1; owed--) {
          const more = demo.tick()
          if (!demo.talking) ticks++
          for (const e of demo.take()) {
            if (e.kind !== 'say') sound(e)
            else void say(e.line).finally(() => (demo.talking = false))
          }
          if (!more) return end()
          drawn = true
        }
        if (drawn) {
          const { view: camera, parts } = scene.parts(demo)
          gl.draw(parts, camera, SPEAR_CLEAR)
          // flou : un quart de la nouvelle image sur les trois quarts de la précédente
          past.globalAlpha = demo.blur ? 0.25 : 1
          past.drawImage(gl.canvas, 0, 0)
          screen.drawImage(kept, 0, 0)
          screen.globalAlpha = Math.min(1, Math.abs(demo.level) / 16)
          screen.fillStyle = demo.level > 0 ? '#fff' : '#000'
          screen.fillRect(0, 0, view.width, view.height)
          screen.globalAlpha = 1
        }
      } catch (e) {
        over = true
        return reject(e)
      }
      requestAnimationFrame(step)
    }
    const end = (): void => {
      over = true
      resolve()
    }
    gl.canvas.addEventListener('webglcontextlost', () => {
      over = true
      reject(new Error('contexte 3D perdu'))
    }, { once: true })
    requestAnimationFrame(step)
  })
}

/** Le voile noir reste jusqu'à la carte suivante. */
function release(root: HTMLElement, moved: () => boolean): void {
  const since = Date.now()
  const timer = setInterval(() => {
    if (!moved() && Date.now() - since < BLACK_MS) return
    clearInterval(timer)
    setTimeout(() => root.remove(), 300)
  }, 100)
}

export async function playSpear(data: SpearData, texts: string[], box: HTMLElement, here: () => string, message: (text: string) => Promise<void>): Promise<number> {
  const root = document.createElement('div')
  root.style.cssText = `position:absolute;inset:0;z-index:8;background:#000;opacity:0;transition:opacity ${FADE_MS}ms linear`
  const view = document.createElement('canvas')
  view.style.cssText = 'width:100%;height:100%;display:block;object-fit:contain;image-rendering:pixelated'
  let gl: DemoGl | null = null
  const from = here()
  try {
    const scene = new SpearScene(data)
    const demo = new SpearDemo(scene.lengths, data.girl)
    const [w, h] = [box.clientWidth, box.clientHeight]
    const width = Math.round(Math.min(1024, Math.max(256, Math.min(w, (h * 4) / 3) * window.devicePixelRatio)) / 4) * 4
    const canvases = [view, document.createElement('canvas'), document.createElement('canvas')]
    for (const c of canvases) Object.assign(c, { width, height: (width * 3) / 4 })
    gl = new DemoGl(canvases[2])
    // sons rendus d'avance (quelques secondes au plus) pour tomber à l'image
    await Promise.race([Promise.all([...Object.values(SE), ...Object.values(SONG)].map((id) => audio.warmSong(id).catch(() => {}))), wait(4000)])
    root.append(view)
    box.append(root)
    void root.offsetWidth // le fondu part de zéro
    root.style.opacity = '1'
    await wait(FADE_MS)
    await run(demo, scene, gl, view, canvases[1], (line) => message(texts[SPEAR_LINES.indexOf(line)] ?? ''))
    const screen = view.getContext('2d')!
    screen.fillStyle = '#000'
    screen.fillRect(0, 0, view.width, view.height)
    release(root, () => here() !== from)
  } catch (e) {
    console.error('[Colonnes Lances]', e)
    root.remove()
  } finally {
    gl?.dispose()
  }
  return 0
}
