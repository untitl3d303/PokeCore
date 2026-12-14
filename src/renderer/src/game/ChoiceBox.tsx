import { useEffect, useRef, type CSSProperties } from 'react'
import { textWidth, type FontData } from '@shared/battleUi'
import { drawGameText } from './gameText'
import { useBoxLook, useRomMenu } from './DialogBox'

// Fenêtre de choix (OUI/NON, GARÇON/FILLE, choix des scripts) au style choisi dans Paramètres > Thème > Cadres :
// 'rom' = cadre et police lus dans la ROM, comme la console ; 'hud' = style HUD de l'interface (aussi tant que le cadre ROM charge).
// unit = longueur CSS d'un pixel de la console (le parent sait à quelle échelle il dessine).
interface Props {
  options: string[]
  cursor: number
  onHover: (i: number) => void
  onPick: (i: number) => void
  unit?: string
  romUi?: { frame: string; font: FontData | null } | null // cadre ROM déjà chargé (combat) : pas de style HUD pendant le chargement
}

const DEFAULT_UNIT = 'calc(min(768px, 100vw - 32px) / 240)' // même échelle que la boîte de dialogue de la carte
const S = 4 // agrandissement du canevas
const ROM_SCALE = 0.6 // à l'échelle exacte de la console, la fenêtre paraît trop grosse sur un grand écran (retour du joueur)

export default function ChoiceBox(p: Props) {
  const look = useBoxLook()
  const loaded = useRomMenu()
  const rom = p.romUi ?? loaded
  const unit = p.unit ?? DEFAULT_UNIT
  if (look === 'rom' && rom) return <RomChoice {...p} unit={`calc(${unit} * ${ROM_SCALE})`} frame={rom.frame} font={rom.font} />
  return <HudChoice {...p} unit={unit} />
}

const u = (unit: string, n: number): string => `calc(${unit} * ${n})`

// Comme le jeu : flèche ▶ en x 0, texte en x 8, une ligne de 16 pixels par choix ; cadre 3x3 tuiles autour.
function RomChoice({
  options,
  cursor,
  onHover,
  onPick,
  unit,
  frame,
  font
}: Props & { unit: string; frame: string; font: FontData | null }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const textW = Math.max(...options.map((o) => (font ? textWidth(font, o) : o.length * 6)))
  const w = Math.ceil((8 + textW + 2) / 8) * 8
  const h = options.length * 16
  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx || !font) return
    ctx.clearRect(0, 0, w * S, h * S)
    options.forEach((o, i) => {
      if (i === cursor) drawGameText(ctx, font, '▶', 0, i * 16, '#636363', '#d6d6ce', S)
      drawGameText(ctx, font, o, 8, i * 16, '#636363', '#d6d6ce', S)
    })
  }, [font, options, cursor, w, h])
  const box: CSSProperties = {
    position: 'relative',
    boxSizing: 'content-box',
    width: u(unit, w),
    height: u(unit, h),
    borderStyle: 'solid',
    borderWidth: u(unit, 8),
    borderImageSource: `url(${frame})`,
    borderImageSlice: '8 fill',
    borderImageRepeat: 'stretch',
    imageRendering: 'pixelated'
  }
  return (
    <div style={box}>
      {font ? (
        <canvas
          ref={ref}
          width={w * S}
          height={h * S}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            imageRendering: 'pixelated'
          }}
        />
      ) : (
        options.map((o, i) => (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: 0,
              top: u(unit, i * 16 + 2),
              fontSize: u(unit, 11),
              fontWeight: 700,
              color: '#636363'
            }}
          >
            {i === cursor ? '▶' : '  '} {o}
          </div>
        ))
      )}
      {options.map((o, i) => (
        <button
          key={o + i}
          type="button"
          tabIndex={-1}
          aria-label={o}
          onMouseEnter={() => onHover(i)}
          onClick={() => onPick(i)}
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: u(unit, i * 16),
            height: u(unit, 16),
            background: 'transparent',
            cursor: 'pointer'
          }}
        />
      ))}
    </div>
  )
}

// Style HUD : petite fenêtre de menu de l'interface (classe hud-menu, comme Sac / PC), taille fixe, sans effet coûteux.
function HudChoice({ options, cursor, onHover, onPick }: Props & { unit: string }) {
  return (
    <div className="hud-menu flex min-w-[11rem] flex-col gap-1 p-2.5 text-lg font-semibold uppercase tracking-wider text-white">
      {options.map((o, i) => (
        <button
          key={o + i}
          type="button"
          tabIndex={-1}
          onMouseEnter={() => onHover(i)}
          onClick={() => onPick(i)}
          className="px-3 py-1 text-left"
          style={{ background: i === cursor ? 'rgb(var(--hud-rgb) / 0.35)' : 'transparent', color: i === cursor ? '#fff' : 'rgb(var(--hud-soft-rgb) / 0.9)' }}
        >
          {i === cursor ? '▸ ' : '\u00a0\u00a0'}
          {o}
        </button>
      ))}
    </div>
  )
}
