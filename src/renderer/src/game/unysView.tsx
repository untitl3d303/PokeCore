// Écrans d'Unys posés sur le jeu (agrandissement entier), leurs listes dans le cadre de la ROM et le bandeau du lieu.
import { useState } from 'react'
import { blit, canvas, textW, write } from '@shared/dsImg'
import type { UnysScene } from '@shared/unysMenus'
import { snapTo } from '@shared/pixelFit'
import DsCanvas from './DsCanvas'
import { usePixelBox } from './usePixelBox'
import { useUnysKit } from './unysKit'

interface Props {
  scene: UnysScene
  labels: string[] // un nom par zone, pour la souris et les lecteurs d'écran
  onPick: (i: number) => void
  onClose?: () => void // clic à côté, clic droit
  onContext?: (i: number) => void
  drag?: (i: number) => { type: string; data: string } | null
  onDrop?: (i: number, data: string) => void
  /** Image posée par-dessus, centrée en (x, y) sur `size` points de l'écran. */
  overlay?: { x: number; y: number; size: number; node: React.ReactNode }
}

export default function UnysView({ scene, labels, onPick, onClose, onContext, drag, onDrop, overlay }: Props) {
  const [area, setArea] = useState<HTMLDivElement | null>(null)
  const { width: w, height: h } = scene.img
  const fit = (width: number, height: number, dpr: number): number => Math.max(1, Math.floor(Math.min((width * dpr) / w, (height * dpr) / h) + 0.001))
  const box = usePixelBox(
    area,
    (r, dpr) => {
      const k = fit(r.width, r.height, dpr)
      return { k, x: snapTo(r.left + (r.width - (w * k) / dpr) / 2, dpr) - r.left, y: snapTo(r.top + (r.height - (h * k) / dpr) / 2, dpr) - r.top }
    },
    `unys ${w} ${h}`
  )
  return (
    <div ref={setArea} className="absolute inset-0 z-30 overflow-hidden bg-black/85" onClick={(e) => e.target === e.currentTarget && onClose?.()} onContextMenu={(e) => (e.preventDefault(), onClose?.())}>
      {box && (
        <div className="absolute" style={{ left: box.x, top: box.y, width: (w * box.k) / box.dpr, height: (h * box.k) / box.dpr }} onContextMenu={(e) => e.stopPropagation()}>
          <DsCanvas img={scene.img} k={box.k} dpr={box.dpr} />
          {overlay && (
            <div className="pointer-events-none absolute" style={{ left: `${((overlay.x - overlay.size / 2) / w) * 100}%`, top: `${((overlay.y - overlay.size / 2) / h) * 100}%`, width: `${(overlay.size / w) * 100}%`, height: `${(overlay.size / h) * 100}%` }}>
              {overlay.node}
            </div>
          )}
          {scene.boxes.map((b, i) => {
            const d = b && drag?.(i)
            return (
              b && (
                <button
                  key={i}
                  type="button"
                  tabIndex={-1}
                  aria-label={labels[i]}
                  draggable={Boolean(d)}
                  onDragStart={(e) => d && e.dataTransfer.setData(d.type, d.data)}
                  onDragOver={(e) => onDrop && e.preventDefault()}
                  onDrop={(e) => (e.preventDefault(), onDrop?.(i, e.dataTransfer.getData('text/plain')))}
                  className="absolute cursor-pointer bg-transparent"
                  style={{ left: `${(b.x / w) * 100}%`, top: `${(b.y / h) * 100}%`, width: `${(b.w / w) * 100}%`, height: `${(b.h / h) * 100}%` }}
                  onClick={(e) => (e.currentTarget.blur(), onPick(i))}
                  onContextMenu={(e) => (e.preventDefault(), e.stopPropagation(), onContext?.(i))}
                />
              )
            )
          })}
        </div>
      )}
    </div>
  )
}

export function toUrl(i: { width: number; height: number; rgba: Uint8Array }): string {
  const c = document.createElement('canvas')
  c.width = i.width
  c.height = i.height
  c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(i.rgba), i.width, i.height), 0, 0)
  return c.toDataURL()
}
