// Aperçu d'un morceau de village avec les réglages choisis : demandé seulement quand le panneau est ouvert.
import { useEffect, useRef, useState } from 'react'
import { sharpFrom, type DecorValues } from '@shared/decorAuto'
import { PREVIEW_H, PREVIEW_W, sharpOptions } from '@shared/sharpDecor'
import { tr } from '@shared/lang/tr'
import { fillView, viewBase } from '../game/pixelFit'

const decode = (b: Uint8Array): Promise<ImageBitmap> => createImageBitmap(new Blob([b as BlobPart], { type: 'image/png' }))

// zoom que prendrait la carte dans cette fenêtre : « Écran » dessine à cette taille-là
const screenScale = (viewZoom: number): number => {
  const base = viewBase(viewZoom, true)
  return fillView(window.innerWidth, window.innerHeight, base.w, base.h, window.devicePixelRatio || 1).zoom
}

export default function DecorPreview({ values, viewZoom }: { values: DecorValues; viewZoom: number }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [state, setState] = useState<'wait' | 'ok' | 'none'>('wait')
  const options = sharpOptions(sharpFrom(values, screenScale(viewZoom)))
  const sig = JSON.stringify(options)

  useEffect(() => {
    let gone = false
    void (async () => {
      const preview = await window.api.decorPreview(JSON.parse(sig))
      if (gone) return
      if (!preview) return setState('none')
      const k = preview.scale
      const under = await decode(preview.under)
      // les pièces d'abord, puis leurs objets à pièces mobiles (première vue), puis ce qui passe devant
      const layers: [ImageBitmap, number, number, number, number][] = []
      const front: typeof layers = []
      for (const p of preview.pieces) {
        for (const [image, into] of [[p.png, layers], [p.top, front]] as const)
          if (image) into.push([await decode(image), p.x, p.y, 128, 128])
        for (const m of p.motion)
          for (const [image, into] of [[m.png, layers], [m.top, front]] as const)
            if (image) into.push([await decode(image), p.x + m.x, p.y + m.y, m.w, m.h])
      }
      const pen = canvas.current?.getContext('2d')
      if (gone || !pen) return
      // grille au moins à la taille affichée : l'image habituelle garde ses gros pixels
      const s = Math.max(k, 4)
      pen.canvas.width = PREVIEW_W * s
      pen.canvas.height = PREVIEW_H * s
      pen.imageSmoothingEnabled = false
      pen.drawImage(under, 0, 0, PREVIEW_W * s, PREVIEW_H * s)
      for (const [image, x, y, w, h] of [...layers, ...front]) pen.drawImage(image, 0, 0, w * k, h * k, x * s, y * s, w * s, h * s)
      setState('ok')
    })().catch(() => !gone && setState('none'))
    return () => {
      gone = true
    }
  }, [sig])

  return (
    <div className="flex w-[340px] shrink-0 items-start">
      {state === 'none' ? (
        <p className="text-xs text-slate-400">{tr('Aperçu disponible avec la ROM Platine ou HeartGold.', 'Preview available with the Platinum or HeartGold ROM.')}</p>
      ) : (
        <canvas
          ref={canvas}
          data-state={state}
          width={PREVIEW_W * 4}
          height={PREVIEW_H * 4}
          className="h-[255px] w-[340px] border border-[var(--hud-dim)]"
          style={{ imageRendering: 'auto' }}
        />
      )}
    </div>
  )
}
