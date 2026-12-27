// L'écran d'un appel du Vokit : les visages côte à côte (ou en quatre), leurs noms, les yeux qui clignent et la bouche
// de celui qui parle. Le texte reste dans la boîte de dialogue habituelle.
import { useEffect, useRef, useSyncExternalStore } from 'react'
import type { CallData, CallFace, CallSprite } from '@shared/unysCall'
import { blit, canvas, write, type Img } from '@shared/dsImg'
import { useUnysKit } from './unysKit'

interface State { data: CallData; talker: number; until: number }
let state: State | null = null
const listeners = new Set<() => void>()
const set = (next: State | null): void => {
  state = next
  listeners.forEach((f) => f())
}

/** Ouvre l'appel n, ou ferme (0). Sans images, les phrases se lisent quand même. */
export async function unysCall(n: number): Promise<number> {
  if (!n) return (set(null), 0)
  const data = (await window.api.unysField(0, 0, null, ['call', String(n)]).catch(() => null)) as CallData | null
  set(data && { data, talker: -1, until: 0 })
  return 0
}

/** La personne à la place `face` dit une phrase de `length` caractères. */
export function unysCallFace(face: number, length: number): number {
  if (state) set({ ...state, talker: face, until: performance.now() + 300 + length * 35 })
  return 0
}

/** La pose d'une suite à l'instant `t` (en soixantièmes). */
const at = (list: CallSprite[], t: number): CallSprite | undefined => {
  const total = list.reduce((s, f) => s + f.duration, 0)
  let left = total ? t % total : 0
  return list.find((f) => (left -= f.duration) < 0) ?? list[0]
}

const FLIP = 80 // les deux images du visage alternent (en soixantièmes)
const BLINK = 200

function drawFace(face: CallFace, i: number, t: number, talking: boolean): Img {
  const img = canvas(face.frames[0].width, face.frames[0].height)
  blit(img, face.frames[Math.floor(t / FLIP + i) % face.frames.length], 0, 0)
  const length = face.eyes.reduce((s, f) => s + f.duration, 0)
  const wink = (t + i * 70) % BLINK
  const eyes = wink < length ? at(face.eyes, wink) : face.eyes[0]
  const mouth = talking ? at(face.mouth, t) : face.mouth[0]
  for (const s of [eyes, mouth]) if (s) blit(img, s.img, s.x, s.y)
  return img
}

export function UnysCallScreen(): React.ReactElement | null {
  const call = useSyncExternalStore((l) => (listeners.add(l), () => void listeners.delete(l)), () => state)
  const kit = useUnysKit()
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (!call) return
    let id = requestAnimationFrame(function step(now) {
      id = requestAnimationFrame(step)
      const g = ref.current?.getContext('2d')
      if (!g) return
      const t = Math.floor(now * 0.06)
      const out = canvas(256, 192)
      for (let p = 3; p < out.rgba.length; p += 4) out.rgba[p] = 255
      const rows = call.data.faces.length > 2
      call.data.faces.forEach((face, i) => {
        if (!face) return
        const [x, y] = [(i % 2) * 128, rows ? Math.floor(i / 2) * 96 : 0]
        blit(out, drawFace(face, i, t, call.talker === i && now < call.until), x, y)
        if (kit) write(out, kit.font, face.name, x + 16, y + 8, kit.art.light)
      })
      g.putImageData(new ImageData(new Uint8ClampedArray(out.rgba), 256, 192), 0, 0)
    })
    return () => cancelAnimationFrame(id)
  }, [call, kit])
  if (!call) return null
  return (
    <div className="absolute inset-0 z-[9] flex items-center justify-center bg-black">{/* sous la boîte de dialogue */}
      <canvas ref={ref} width={256} height={192} style={{ width: '100%', height: '100%', objectFit: 'contain', imageRendering: 'pixelated' }} />
    </div>
  )
}
