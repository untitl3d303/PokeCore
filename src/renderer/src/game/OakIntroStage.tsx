import type { OakIntroPayload } from '@shared/api'

// Image du discours du Prof., dessinée comme l'écran GBA (240x160) : positions en pixels du jeu converties en %.
// Plans (relevés dans le code ROM, voir gbaOakScene.ts) : fond BG1, estrade (sprites 32x32 centrés en x 88/120/152, y 112),
// image du personnage sur BG2 (64x96 en x 88, y 16, fondu BLDALPHA), monstre (sprite 64x64 centré en 96,96), Ball (100,66).

export type PicKey = 'oak' | 'red' | 'leaf' | 'rival'

export interface StageState {
  veil: number // 0..1 : écran noir (fondus de palette de tout l'écran)
  pic: PicKey | null
  eva: number // 0..16 : opacité de l'image (BLDALPHA)
  platform: boolean // estrade affichée (elle suit le fondu de l'image)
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

const px = (x: number): string => `${(x / 240) * 100}%`
const py = (y: number): string => `${(y / 160) * 100}%`
const PIXEL = { imageRendering: 'pixelated' as const }

export default function OakIntroStage({ data, st, monSrc }: { data: OakIntroPayload; st: StageState; monSrc: string | null }) {
  const src = st.pic ? (st.pic === 'rival' ? data.rival : data[st.pic]) : null
  const alpha = st.eva / 16
  return (
    <>
      {data.bg ? (
        <img src={data.bg} alt="" className="absolute inset-0 h-full w-full" style={PIXEL} />
      ) : (
        <div className="absolute inset-0 bg-[#e0f0e8]" />
      )}
      {data.platform && st.platform && (
        <img
          src={data.platform}
          alt=""
          className="absolute"
          style={{ ...PIXEL, left: px(72 + st.dx), top: py(96), width: px(96), height: py(32), opacity: alpha }}
        />
      )}
      {monSrc && st.mon && (
        <div
          className="absolute"
          style={{ left: px(64), top: py(64), width: px(64), height: py(64), transform: `scale(${st.monScale})`, transformOrigin: '56% 3%' }}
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
            width: px(16),
            height: py(16),
            backgroundImage: `url(${data.ball})`,
            backgroundSize: '300% 1200%', // 3 images par ligne, 12 balles ; ligne 0 = Ball
            backgroundPosition: `${st.ball * 50}% 0%`
          }}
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
            width: px(64),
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
    </>
  )
}
