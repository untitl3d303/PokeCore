import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Img } from '@shared/dsImg'
import { levelUpImage } from '@shared/dsLevelUp'
import type { LevelStats } from '@shared/levelStats'
import { snapTo } from '@shared/pixelFit'
import { tr } from '@shared/lang/tr'
import { audio, SE } from '../audio'
import { isBackKey } from './controls'
import { isConfirmKey } from './menuNav'
import DsCanvas from './DsCanvas'
import { usePixelBox } from './usePixelBox'
import { battleScale, type DsSkin } from './dsSkin'
import { loadImage } from './gameText'
import { dsMonIconUrl } from './dsMonIconUrl'

// Tableau posé sur la scène, calé à droite : un appui montre les totaux, le suivant le referme.
const SCREEN = { w: 256, h: 144 }

async function iconImg(dex: number, form?: number): Promise<Img | null> {
  const url = await dsMonIconUrl(dex, form)
  if (!url) return null
  const img = await loadImage(url)
  const c = document.createElement('canvas')
  c.width = img.width
  c.height = Math.min(img.height, img.width) // première image de l'icône
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.drawImage(img, 0, 0)
  return { width: c.width, height: c.height, rgba: new Uint8Array(g.getImageData(0, 0, c.width, c.height).data.buffer) }
}

export default function DsLevelUpLayer({ skin, stats, edge, sceneW, onDone }: { skin: DsSkin; stats: LevelStats; edge: number; sceneW: number; onDone: () => void }) {
  const [el, setEl] = useState<HTMLDivElement | null>(null)
  const box = usePixelBox(el, (r, dpr) => ({ k: battleScale(r.width, dpr), x: r.left, y: r.top }), String(edge))
  const [totals, setTotals] = useState(false)
  const [icon, setIcon] = useState<Img | null>(null)
  const dex = stats.bench?.dexNum
  const form = stats.bench?.form
  useEffect(() => {
    let alive = true
    if (dex) void iconImg(dex, form).then((i) => alive && setIcon(i), () => undefined)
    return () => {
      alive = false
    }
  }, [dex, form])
  const next = (): void => {
    void audio.playSe(SE.select)
    if (totals) onDone()
    else setTotals(true)
  }
  useEffect(() => {
    const key = (e: KeyboardEvent): void => {
      if (!isConfirmKey(e.keyCode) && !isBackKey(e)) return
      e.preventDefault()
      e.stopImmediatePropagation()
      if (!e.repeat) next()
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  })
  const img = useMemo(() => levelUpImage(skin, stats, totals, icon), [skin, stats, totals, icon])
  let at: { left: number; top: number } | null = null
  if (box) {
    const u = box.k / box.dpr
    const x = box.width + (edge * box.width) / sceneW - SCREEN.w * u
    const y = box.height - SCREEN.h * u
    at = { left: x + snapTo(box.x + x, box.dpr), top: y + snapTo(box.y + y, box.dpr) }
  }
  return (
    <div ref={setEl} className="pointer-events-none absolute inset-0 z-20">
      {/* hors de la scène : le tableau dépasse sur la boîte de texte, comme sur la console */}
      {createPortal(
        <>
          {box && at && <DsCanvas img={img} k={box.k} dpr={box.dpr} style={{ position: 'fixed', left: box.x + at.left, top: box.y + at.top, zIndex: 90, pointerEvents: 'none' }} />}
          <button type="button" aria-label={tr('Continuer', 'Continue')} className="fixed inset-0 z-[91] bg-transparent" onClick={next} />
        </>,
        document.body
      )}
    </div>
  )
}
