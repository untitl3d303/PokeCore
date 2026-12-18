// Fenêtre « Reel Time » dessinée par-dessus la machine : fond de la fenêtre puis sprites (images lues dans la ROM, cadres côte à côte).
import type { RtFrame } from '@shared/slotReelTime'
import { RT_SPRITES, type SlotReelTimeMeta } from '@shared/slotReelTimeTypes'

export interface RtImages {
  window: HTMLImageElement
  sprites: Record<string, HTMLImageElement> // par nom (+ 'auraFlash')
}

const load = (src: string): Promise<HTMLImageElement> =>
  new Promise((ok, ko) => {
    const im = new Image()
    im.onload = () => ok(im)
    im.onerror = ko
    im.src = src
  })

// urls : data URL par nom de fichier (slot-rt-<nom>.png, slot-rt-aura-flash.png, slot-rt-window.png)
export async function loadReelTimeImages(meta: SlotReelTimeMeta, urls: Record<string, string>): Promise<RtImages | null> {
  try {
    const sprites: Record<string, HTMLImageElement> = {}
    for (const n of RT_SPRITES) sprites[n] = await load(urls[meta.sprites[n].file])
    sprites.auraFlash = await load(urls[meta.auraFlash.file])
    return { window: await load(urls[meta.window.file]), sprites }
  } catch {
    return null
  }
}

export function drawReelTime(ctx: CanvasRenderingContext2D, fr: RtFrame, meta: SlotReelTimeMeta, im: RtImages): void {
  ctx.imageSmoothingEnabled = false
  const w = fr.window
  if (w && w.x < 240) ctx.drawImage(im.window, 0, 0, fr.window!.cols * 8, im.window.height, w.x, w.y, w.cols * 8, im.window.height)
  for (const d of fr.draws) {
    const base = meta.sprites[d.name === 'auraFlash' ? 'aura' : d.name]
    const img = im.sprites[d.name]
    const sw = base.w
    const sh = base.h
    if (!d.hFlip) ctx.drawImage(img, d.frame * sw, 0, sw, sh, d.x, d.y, sw * d.scale, sh * d.scale)
    else {
      ctx.save()
      ctx.translate(d.x + sw * d.scale, d.y)
      ctx.scale(-1, 1)
      ctx.drawImage(img, d.frame * sw, 0, sw, sh, 0, 0, sw * d.scale, sh * d.scale)
      ctx.restore()
    }
  }
}
