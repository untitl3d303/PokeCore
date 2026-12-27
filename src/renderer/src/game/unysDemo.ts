// Une cinématique 3D d'Unys en plein écran (commande 340) : la scène au rythme de sa caméra, avec ses fondus, éclairs,
// sons, musiques et phrases. Sans 3D, sans WebGL2 ou à la moindre panne, le script continue aussitôt.
import { DEMO_CMD, type DemoCmd, type DemoData } from '@shared/unysDemo'
import { audio } from '../audio'
import { unys3dWanted } from './unysFieldSetting'
import { UnysDemoGl } from './unysDemoGl'
import type { demoText } from './unysDemoText'

let draw: typeof demoText | null = null // chargé avec la première cinématique

const SKIPPABLE = 1 // la seule scène que la console laisse passer d'une touche

const clamp = (v: number): number => Math.max(0, Math.min(1, v))
/** Niveau d'éclairage de la console : -16 noir, +16 blanc. */
export function demoShadeAt(cmds: DemoCmd[], f: number): number {
  let level = 0
  for (const c of cmds) {
    const from = Math.max(0, c.frame)
    if (f < from) continue
    const [, a, b, d] = c.params
    if (c.type === DEMO_CMD.brightness) level = a === 0 ? b : b + (d - b) * clamp((f - from) / a)
    else if (c.type === DEMO_CMD.flash) {
      const [, start, peak, end, rise, fall] = c.params
      const t = f - from
      level = t < rise ? start + (peak - start) * clamp(t / rise) : peak + (end - peak) * clamp((t - rise) / (fall || 1))
    }
  }
  return level
}

interface Screen {
  canvas: HTMLCanvasElement
  veil: HTMLDivElement
  text: HTMLDivElement
  box: HTMLCanvasElement // fenêtre et police de Blanc 2 (HUD de la ROM)
  close: () => void
}

function screen(): Screen {
  const el = (tag: string, css: string): HTMLElement => {
    const out = document.createElement(tag)
    out.style.cssText = css
    return out
  }
  const root = el('div', 'position:fixed;inset:0;z-index:2000;background:#000;display:flex;align-items:center;justify-content:center')
  const frame = el('div', 'position:relative;width:min(100vw,133.333vh);aspect-ratio:4/3')
  const canvas = el('canvas', 'width:100%;height:100%;display:block;image-rendering:pixelated') as HTMLCanvasElement
  const veil = el('div', 'position:absolute;inset:0;opacity:0') as HTMLDivElement
  const text = el('div', 'position:absolute;display:none;box-sizing:border-box;padding:.3em .8em;background:#fff;color:#222;border:2px solid #555;border-radius:6px;white-space:pre-line;overflow:hidden;font-size:min(2.6vw,3.5vh)') as HTMLDivElement
  const box = el('canvas', 'position:absolute;inset:0;width:100%;height:100%;display:none;image-rendering:pixelated') as HTMLCanvasElement
  box.width = 256
  box.height = 192
  frame.append(canvas, veil, text, box)
  root.append(frame)
  document.body.append(root)
  const width = Math.min(1024, Math.max(256, Math.round(frame.clientWidth * window.devicePixelRatio)))
  canvas.width = width
  canvas.height = Math.round((width * 3) / 4)
  return { canvas, veil, text, box, close: () => root.remove() }
}

// La phrase : dans la fenêtre et la police du jeu (place du script, en cases) ; en HUD moderne, bulle ordinaire.
function showText(view: Screen, message: DemoCmd | undefined): void {
  const [, , , , x = 0, y = 0, w = 0, h = 0] = message?.params ?? []
  const skin = message ? draw?.skin() : null
  view.box.style.display = message && skin ? 'block' : 'none'
  view.text.style.display = message && !skin ? 'block' : 'none'
  if (!message) return
  if (skin) {
    const out = draw!.text(skin, message.text!, x, y, w, h)
    view.box.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(out.rgba), out.width, out.height), 0, 0)
  } else {
    Object.assign(view.text.style, { left: `${x / 0.32}%`, top: `${y / 0.24}%`, width: `${w / 0.32}%`, height: `${h / 0.24}%` })
    view.text.textContent = message.text!
  }
}

/** Sons et musiques d'une commande ; vrai si la musique de la scène a changé. */
function sound(c: DemoCmd, fps: number): boolean {
  const [a, b, d] = c.params
  const ms = (frames: number): number => (frames * 1000) / fps
  if (c.type === DEMO_CMD.se) void audio.playSe(a, c.params[2] > 0 ? Math.max(-1, Math.min(1, (c.params[2] - 64) / 64)) : 0, b >= 0 ? b / 127 : 1)
  else if (c.type === DEMO_CMD.bgmPlay) void audio.playSong(a, { loop: true })
  else if (c.type === DEMO_CMD.bgmStop) audio.stopSong(0)
  else if (c.type === DEMO_CMD.bgmFade && a === 1) audio.stopSong(ms(b))
  else if (c.type === DEMO_CMD.bgmChange) void audio.playSong(a, { loop: true, fadeMs: ms(d) })
  else return false
  return true
}

function run(id: number, demo: DemoData, view: Screen, gl: UnysDemoGl): Promise<boolean> {
  const frames = gl.curve.frames
  const half = 60 / demo.fps // les durées de fondu sont comptées en images de la caméra
  let music = false
  let done = -2
  let start = 0
  let raf = 0
  return new Promise((resolve) => {
    const finish = (): void => {
      cancelAnimationFrame(raf)
      clearTimeout(guard)
      window.removeEventListener('keydown', skip, true)
      for (const c of demo.endCmds) music = sound(c, demo.fps) || music
      resolve(music)
    }
    const skip = (e: KeyboardEvent): void => {
      e.stopImmediatePropagation()
      e.preventDefault()
      if (id === SKIPPABLE && ['Enter', ' ', 'Escape', 'x'].includes(e.key)) finish()
    }
    // fenêtre réduite : plus aucune image n'est demandée, la scène finit quand même
    const guard = setTimeout(finish, (frames / demo.fps) * 1000 + 3000)
    window.addEventListener('keydown', skip, true)
    const step = (now: number): void => {
      start ||= now
      const f = Math.floor(((now - start) / 1000) * demo.fps)
      if (f >= frames) return finish()
      try {
        for (const c of demo.cmds) {
          if (c.frame > f || c.frame <= done) continue
          music = sound(c, demo.fps) || music
          if (c.type === DEMO_CMD.camera && c.params[0] > 0) gl.fovy = c.params[0] / 4096
        }
        done = f
        gl.draw(f)
        const message = demo.cmds.find((c) => c.type === DEMO_CMD.message && c.text?.trim() && f >= c.frame && f < c.frame + c.params[3])
        showText(view, message)
        const level = demoShadeAt(demo.cmds, f)
        const into = demo.fadeIn.frames ? 1 - clamp((f * half) / demo.fadeIn.frames) : 0
        const out = demo.fadeOut.frames ? 1 - clamp(((frames - f) * half) / demo.fadeOut.frames) : 0
        const [fade, white] = into > out ? [into, demo.fadeIn.white] : [out, demo.fadeOut.white]
        const shade = Math.abs(level) / 16
        view.veil.style.opacity = String(Math.max(fade, shade))
        view.veil.style.background = (fade > shade ? white : level > 0) ? '#fff' : '#000'
      } catch (e) {
        console.error(`[cinématique ${id}]`, e)
        return finish()
      }
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
  })
}

/** Joue la scène `id` ; rend la main à la fin, avec la musique de la carte si la scène en avait changé. */
export async function unysDemo(id: number, param: number, here: { group: number; index: number } | null): Promise<number> {
  if (!unys3dWanted()) return 0
  let view: Screen | null = null
  let gl: UnysDemoGl | null = null
  try {
    const demo = (await window.api.unysField(0, 0, null, ['demo', String(id), String(param)])) as unknown as DemoData | null
    if (!demo) return 0
    draw = await import('./unysDemoText').then((m) => m.demoText, () => null)
    view = screen()
    gl = new UnysDemoGl(view.canvas, demo)
    if ((await run(id, demo, view, gl)) && here) void audio.restoreMapMusic(here.group, here.index)
  } catch (e) {
    console.error(`[cinématique ${id}]`, e)
  } finally {
    gl?.dispose()
    view?.close()
  }
  return 0
}
