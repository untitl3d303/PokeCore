// Réglage automatique des décors 3D côté fenêtre : la machine est regardée une fois par lancement, et seules les
// pièces vraiment dessinées sont chronométrées, jusqu'au résultat. Rien dans la boucle d'affichage.
import { autoCheck, autoMeasure, type Machine } from '@shared/decorAuto'
import { sharpName, sharpWorkers, type SharpOptions } from '@shared/sharpDecor'
import { getDisplay, saveDisplay } from '../settings/displayStore'

function graphics(): Pick<Machine, 'software' | 'maxTexture' | 'gpu'> {
  const gl = document.createElement('canvas').getContext('webgl')
  if (!gl) return { software: true, maxTexture: 0, gpu: '' }
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  const gpu = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
  const maxTexture = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE))
  gl.getExtension('WEBGL_lose_context')?.loseContext()
  return { software: /swiftshader|llvmpipe|software|basic render/i.test(gpu), maxTexture, gpu }
}

const machine = (): Machine => ({
  ...graphics(),
  memory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8,
  screen: `${window.screen.width}x${window.screen.height}@${window.devicePixelRatio || 1}`
})

let checked = false

/** Au premier besoin du lancement, et seulement en « Automatique ». */
export function ensureDecorAuto(): void {
  const d = getDisplay()
  if (checked || d.decor !== 'auto') return
  checked = true
  const result = autoCheck(d.decorAuto, machine())
  if (result !== d.decorAuto) saveDisplay({ ...d, decorAuto: result })
}

let times: number[] = []
let timed = -1 // marche des durées gardées

/** Une pièce vient d'être dessinée en `ms` avec les réglages `sig`. */
export function noteDrawn(ms: number, sig: string, current: () => SharpOptions | null, visible: () => number): void {
  const d = getDisplay()
  if (d.decor !== 'auto' || !d.decorAuto || d.decorAuto.done) return
  const now = current()
  if (!now || sharpName(now) !== sig) return // demandée avant un changement de réglage
  if (timed !== d.decorAuto.step) times = []
  timed = d.decorAuto.step
  times.push(ms)
  const next = autoMeasure(d.decorAuto, times, visible(), sharpWorkers(navigator.hardwareConcurrency || 2))
  if (!next) return
  times = []
  saveDisplay({ ...d, decorAuto: next })
}
