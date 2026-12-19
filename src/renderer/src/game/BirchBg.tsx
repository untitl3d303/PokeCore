import { useEffect, useRef, useState } from 'react'

// Décor du discours d'Émeraude (carte de 256 x 160 qui boucle), dessiné dans UN canvas : les 9 images du dégradé sont
// décodées une fois, puis chaque image du jeu ne fait que recopier la bonne (pas de décodage à chaque pas = pas de saccade).
// L'écran est en 16/9 : la scène 240 x 160 au centre, le décor prolongé par ses colonnes de bord (sans boucle : l'estrade ne se répète pas).
export const STAGE_W = (160 * 16) / 9
export const EXT = (STAGE_W - 240) / 2

function load(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, ko) => {
    const im = new Image()
    im.onload = () => ok(im)
    im.onerror = ko
    im.src = src
  })
}

export default function BirchBg({ bgs, k, hofs }: { bgs: string[] | undefined; k: number; hofs: number }) {
  const [imgs, setImgs] = useState<HTMLImageElement[] | null>(null)
  const cv = useRef<HTMLCanvasElement>(null)
  const W = Math.ceil(STAGE_W)

  useEffect(() => {
    if (!bgs?.length) return
    let live = true
    void Promise.all(bgs.map(load)).then((l) => live && setImgs(l), () => undefined)
    return () => {
      live = false
    }
  }, [bgs])

  useEffect(() => {
    const ctx = cv.current?.getContext('2d')
    const im = imgs?.[k]
    if (!ctx || !im) return
    ctx.imageSmoothingEnabled = false
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, W, 160)
    // BG1HOFS négatif = décor vers la droite. Seules les 240 colonnes vues sur la console sont dessinées (les 16 autres de la
    // carte ne sont jamais à l'écran) ; la marge 16/9 et le vide laissé par le glissement reprennent la colonne de bord.
    const shift = Math.round(-hofs + EXT)
    for (let x = 0; x < shift; x++) ctx.drawImage(im, 0, 0, 1, 160, x, 0, 1, 160)
    for (let x = shift + 240; x < W; x++) ctx.drawImage(im, 239, 0, 1, 160, x, 0, 1, 160)
    ctx.drawImage(im, 0, 0, 240, 160, shift, 0, 240, 160)
  }, [imgs, k, hofs, W])

  return <canvas ref={cv} width={W} height={160} className="absolute inset-0 h-full w-full" style={{ imageRendering: 'pixelated' }} />
}
