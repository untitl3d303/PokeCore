import { useEffect, useMemo, useRef, useState } from 'react'
import { stage, type DsScene } from '@shared/dsMenus'
import type { Img } from '@shared/dsImg'
import { snapTo } from '@shared/pixelFit'
import { isBackKey } from './controls'
import { isConfirmKey, menuDirection } from './menuNav'
import { loadImage } from './gameText'
import DsCanvas from './DsCanvas'
import { usePixelBox } from './usePixelBox'
import type { Dir } from '@shared/dsMenus'

// Écran du bas de la DS posé sur tout l'écran de combat : agrandissement entier, fond prolongé autour.
export function dsFit(width: number, height: number, dpr: number): { k: number; cols: number; rows: number } {
  const k = Math.max(1, Math.floor(Math.min((width * dpr) / 256, (height * dpr) / 192) + 0.001))
  return { k, cols: Math.max(256, Math.ceil((width * dpr) / k - 0.01)), rows: Math.max(192, Math.ceil((height * dpr) / k - 0.01)) }
}

export default function DsScreen({ scene, labels, onHover, onPick, onAny }: {
  scene: DsScene
  labels: string[] // un nom par zone, pour la souris et les lecteurs d'écran
  onHover: (i: number) => void
  onPick: (i: number) => void
  onAny?: () => void // message affiché : un appui n'importe où le ferme
}) {
  const [area, setArea] = useState<HTMLDivElement | null>(null)
  const box = usePixelBox(
    area,
    (r, dpr) => {
      const f = dsFit(r.width, r.height, dpr)
      const x = (r.width - (f.cols * f.k) / dpr) / 2
      const y = (r.height - (f.rows * f.k) / dpr) / 2
      return { k: f.k, x: x + snapTo(r.left + x, dpr), y: y + snapTo(r.top + y, dpr) }
    },
    'ds-screen'
  )
  const size = box ? dsFit(box.width, box.height, box.dpr) : null
  const shot = useMemo(() => (size ? stage(scene, size.cols, size.rows) : null), [scene, size?.cols, size?.rows])
  return (
    <div ref={setArea} className="absolute inset-0 z-20 overflow-hidden bg-black">
      {box && shot && (
        <div className="absolute" style={{ left: box.x, top: box.y, width: (shot.img.width * box.k) / box.dpr, height: (shot.img.height * box.k) / box.dpr }}>
          <DsCanvas img={shot.img} k={box.k} dpr={box.dpr} />
          {onAny ? (
            <button type="button" tabIndex={-1} aria-label={labels[0]} className="absolute inset-0 cursor-pointer bg-transparent" onClick={onAny} />
          ) : (
            scene.boxes.map(
              (b, i) =>
                b && (
                  <button
                    key={i}
                    type="button"
                    tabIndex={-1}
                    aria-label={labels[i]}
                    className="absolute cursor-pointer bg-transparent"
                    style={{
                      left: `${((shot.x + b.x) / shot.img.width) * 100}%`,
                      top: `${((shot.y + b.y) / shot.img.height) * 100}%`,
                      width: `${(b.w / shot.img.width) * 100}%`,
                      height: `${(b.h / shot.img.height) * 100}%`
                    }}
                    onMouseMove={() => onHover(i)}
                    onClick={(e) => {
                      e.currentTarget.blur()
                      onPick(i)
                    }}
                  />
                )
            )
          )}
        </div>
      )}
    </div>
  )
}

/** Clavier commun : flèches, valider, revenir ; les chiffres choisissent directement. */
export function useDsKeys(on: { dir: (d: Dir) => void; confirm: () => void; back: () => void; digit?: (n: number) => void }): void {
  const ref = useRef(on)
  ref.current = on
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const dir = menuDirection(e.keyCode)
      if (isBackKey(e)) {
        if (!e.repeat) ref.current.back()
      } else if (dir) {
        e.preventDefault()
        ref.current.dir(dir)
      } else if (isConfirmKey(e.keyCode)) {
        e.preventDefault()
        if (!e.repeat) ref.current.confirm()
      } else if (Number(e.key) >= 1) ref.current.digit?.(Number(e.key))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}

const pixels = new Map<string, Img | null>()
async function decode(url: string): Promise<Img> {
  const im = await loadImage(url)
  const c = document.createElement('canvas')
  c.width = im.width
  c.height = im.height
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.drawImage(im, 0, 0)
  return { width: c.width, height: c.height, rgba: new Uint8Array(g.getImageData(0, 0, c.width, c.height).data.buffer) }
}

/** Images (data URL) décodées en pixels ; une image manquante reste absente. */
export function useImages(urls: (string | null | undefined)[]): (Img | null)[] {
  const [, setTick] = useState(0)
  const key = urls.join()
  useEffect(() => {
    let alive = true
    for (const u of urls)
      if (u && !pixels.has(u)) {
        pixels.set(u, null)
        void decode(u).then((i) => {
          pixels.set(u, i)
          window.dispatchEvent(new Event('ds-image'))
        })
      }
    const redraw = (): void => void (alive && setTick((n) => n + 1))
    window.addEventListener('ds-image', redraw)
    redraw()
    return () => {
      alive = false
      window.removeEventListener('ds-image', redraw)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return urls.map((u) => (u ? (pixels.get(u) ?? null) : null))
}
