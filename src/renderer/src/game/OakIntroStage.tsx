import { useEffect, useState } from 'react'
import type { OakIntroPayload } from '@shared/api'

// Image du discours du Prof., dessinée comme l'écran GBA (240x160) : positions en pixels du jeu converties en %.
// L'écran est élargi en 16/9 (STAGE_W x 160) : la scène 240x160 au centre, le décor prolongé par ses colonnes de bord.
// Plans (relevés dans le code ROM, voir gbaOakScene.ts) : fond BG1, estrade (sprites 32x32 centrés en x 88/120/152, y 112),
// image du personnage sur BG2 (64x96 en x 88, y 16, fondu BLDALPHA), monstre (sprite 64x64 centré en 96,96), Ball (100,66).

export type PicKey = 'oak' | 'red' | 'leaf' | 'rival'

export interface StageState {
  veil: number // 0..1 : écran noir (fondus de palette de tout l'écran)
  pic: PicKey | null
  eva: number // 0..16 : opacité de l'image (BLDALPHA)
  platform: boolean // estrade affichée (elle suit le fondu de l'image)
  hold: boolean // estrade fixe pendant que l'image change (choix du personnage)
  dx: number // décalage de l'image et de l'estrade vers la droite (0 ou 60 pendant le choix des noms)
  sx: number // rétrécissement final (BG2 affine)
  sy: number
  white: number // 0..16 : image fondue vers le blanc (fin du discours)
  dark: number // 0..1 : fond + estrade fondus au noir (fin), l'image reste
  picDark: number // 0..1 : l'image fondue au noir (tout dernier fondu)
  mon: boolean
  monScale: number
  monWhite: number // 0..1
  ball: number | null // image de la Ball : 0 fermée, 1 entrouverte, 2 ouverte
}

export const STAGE0: StageState = {
  veil: 1,
  pic: null,
  eva: 16,
  platform: false,
  hold: false,
  dx: 0,
  sx: 1,
  sy: 1,
  white: 0,
  dark: 0,
  picDark: 0,
  mon: false,
  monScale: 1,
  monWhite: 0,
  ball: null
}

export const STAGE_W = (160 * 16) / 9 // largeur de l'écran 16/9 en pixels de la console
const EXT = (STAGE_W - 240) / 2 // marge ajoutée de chaque côté de la scène
const EDGE = Math.ceil(EXT) // colonnes ajoutées au décor (entières)
const px = (x: number): string => `${((x + EXT) / STAGE_W) * 100}%` // position x de la scène 240
const pw = (w: number): string => `${(w / STAGE_W) * 100}%` // largeur
const py = (y: number): string => `${(y / 160) * 100}%`
const PIXEL = { imageRendering: 'pixelated' as const }

// Décor de la ROM (240x160) prolongé à gauche et à droite en recopiant sa première et sa dernière colonne.
function useWideBg(src: string | null | undefined): string | null {
  const [out, setOut] = useState<string | null>(null)
  useEffect(() => {
    if (!src) return
    const img = new Image()
    img.onload = () => {
      const c = document.createElement('canvas')
      c.width = img.width + 2 * EDGE
      c.height = img.height
      const ctx = c.getContext('2d')
      if (!ctx) return
      ctx.drawImage(img, EDGE, 0)
      for (let x = 0; x < EDGE; x++) {
        ctx.drawImage(img, 0, 0, 1, img.height, x, 0, 1, img.height)
        ctx.drawImage(img, img.width - 1, 0, 1, img.height, EDGE + img.width + x, 0, 1, img.height)
      }
      setOut(c.toDataURL())
    }
    img.src = src
  }, [src])
  return out
}

export default function OakIntroStage({ data, st, monSrc }: { data: OakIntroPayload; st: StageState; monSrc: string | null }) {
  const src = st.pic ? (st.pic === 'rival' ? data.rival : data[st.pic]) : null
  const alpha = st.eva / 16
  const wideBg = useWideBg(data.bg)
  return (
    <>
      {data.bg ? (
        wideBg && <img src={wideBg} alt="" className="absolute top-0 h-full" style={{ ...PIXEL, left: px(-EDGE), width: pw(240 + 2 * EDGE) }} />
      ) : (
        <div className="absolute inset-0 bg-[#e0f0e8]" />
      )}
      {data.platform && st.platform && (
        <img
          src={data.platform}
          alt=""
          className="absolute"
          style={{ ...PIXEL, left: px(72 + st.dx), top: py(96), width: pw(96), height: py(32), opacity: st.hold ? 1 : alpha }}
        />
      )}
      {/* fond qui s'éteint à la fin (palettes 0-3 et sprites), l'image du joueur reste au-dessus */}
      <div className="pointer-events-none absolute inset-0 bg-black" style={{ opacity: st.dark }} />
      {src && (
        <div
          className="absolute"
          style={{
            left: px(88 + st.dx),
            top: py(16),
            width: pw(64),
            height: py(96),
            opacity: alpha,
            transform: `scale(${st.sx}, ${st.sy})`,
            transformOrigin: '50% 70.833%' // centre du zoom : (120, 84) à l'écran
          }}
        >
          <img src={src} alt="" className="absolute inset-0 h-full w-full" style={PIXEL} />
          <img
            src={src}
            alt=""
            className="absolute inset-0 h-full w-full"
            style={{ ...PIXEL, filter: 'brightness(0) invert(1)', opacity: st.white / 16 }}
          />
          <img
            src={src}
            alt=""
            className="absolute inset-0 h-full w-full"
            style={{ ...PIXEL, filter: 'brightness(0)', opacity: st.picDark }}
          />
        </div>
      )}
      {/* sprites (monstre priorité 1, Ball priorité 0) : devant l'image du Prof. (BG2, priorité 1) comme sur la console */}
      {monSrc && st.mon && (
        <div
          className="absolute"
          style={{ left: px(64), top: py(64), width: pw(64), height: py(64), transform: `scale(${st.monScale})`, transformOrigin: '56% 3%' }}
        >
          <img src={monSrc} alt="" className="absolute inset-0 h-full w-full" style={PIXEL} />
          <img
            src={monSrc}
            alt=""
            className="absolute inset-0 h-full w-full"
            style={{ ...PIXEL, filter: 'brightness(0) invert(1)', opacity: st.monWhite }}
          />
        </div>
      )}
      {data.ball && st.ball !== null && (
        <div
          className="absolute"
          style={{
            ...PIXEL,
            left: px(92),
            top: py(58),
            width: pw(16),
            height: py(16),
            backgroundImage: `url(${data.ball})`,
            backgroundSize: '300% 1200%', // 3 images par ligne, 12 balles ; ligne 0 = Ball
            backgroundPosition: `${st.ball * 50}% 0%`
          }}
        />
      )}
    </>
  )
}
