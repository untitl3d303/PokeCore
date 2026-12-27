// Une séquence 3D courte d'Unys (commandes 411 et 557 : badge, objet...) par-dessus le terrain. Sans 3D, sans WebGL2
// ou à la moindre panne, le script continue aussitôt.
import type { CutinData } from '@shared/unysCutin'
import { CUTIN_FPS, UnysCutinGl } from './unysCutinGl'
import { unys3dWanted } from './unysFieldSetting'

const FADE = 8 // images d'éclair blanc à l'arrivée et au départ

function play(data: CutinData): Promise<void> {
  const root = document.createElement('div')
  root.style.cssText = `position:fixed;inset:0;z-index:2000;display:flex;align-items:center;justify-content:center;background:${data.dim ? 'rgba(0,0,0,.45)' : 'transparent'}`
  const canvas = document.createElement('canvas')
  canvas.style.cssText = 'width:min(100vw,133.333vh);aspect-ratio:4/3'
  const veil = document.createElement('div')
  veil.style.cssText = 'position:absolute;inset:0;background:#fff;opacity:1'
  root.append(canvas, veil)
  document.body.append(root)
  const width = Math.min(1024, Math.max(256, Math.round(canvas.clientWidth * window.devicePixelRatio)))
  canvas.width = width
  canvas.height = Math.round((width * 3) / 4)
  let gl: UnysCutinGl | null = null
  let start = 0
  let raf = 0
  return new Promise<void>((resolve) => {
    const finish = (): void => {
      cancelAnimationFrame(raf)
      clearTimeout(guard)
      resolve()
    }
    const guard = setTimeout(finish, 25000) // fenêtre réduite : plus aucune image n'est demandée
    const step = (now: number): void => {
      start ||= now
      const f = Math.floor(((now - start) / 1000) * CUTIN_FPS)
      try {
        if (gl!.over(f)) return finish()
        gl!.draw(f)
        veil.style.opacity = String(Math.max(0, 1 - f / FADE, data.units.length ? 1 - (gl!.length - f) / FADE : 0) * (f < gl!.length ? 1 : 0))
      } catch (e) {
        console.error('[séquence 3D]', e)
        return finish()
      }
      raf = requestAnimationFrame(step)
    }
    try {
      gl = new UnysCutinGl(canvas, data)
      raf = requestAnimationFrame(step)
    } catch (e) {
      console.error('[séquence 3D]', e)
      finish()
    }
  }).finally(() => {
    gl?.dispose()
    root.remove()
  })
}

export async function unysCutin(id: number, byItem: boolean): Promise<number> {
  if (!unys3dWanted()) return 0
  try {
    const data = (await window.api.unysField(0, 0, null, ['cutin', String(id), byItem ? 'item' : ''])) as unknown as CutinData | null
    if (data) await play(data)
  } catch (e) {
    console.error('[séquence 3D]', e)
  }
  return 0
}
