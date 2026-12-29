import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { textWidth, type FontData } from '@shared/battleUi'
import { romHud, type ChoiceHud } from '@shared/romHud'
import { snapTo } from '@shared/pixelFit'
import { drawGameText, loadImage } from './gameText'
import { usePixelBox } from './usePixelBox'
import { useBoxLook, useRomGame, useRomMenu } from './DialogBox'
import { useUserFrame } from './userFrames'
import { useDsSocle } from './dsSkin'
import { useBandSocle, useFrameRegion } from './framePack'
import { DsChoice } from './DsDialog'

// Fenêtre de choix (OUI/NON, GARÇON/FILLE, choix des scripts) au style choisi dans Paramètres > Thème > Cadres et dialogues :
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
const ROM_SCALE = 0.6 // à l'échelle exacte de la console, la fenêtre paraît trop grosse sur un grand écran (retour du joueur)

export default function ChoiceBox(p: Props) {
  const look = useBoxLook()
  const loaded = useRomMenu()
  const hud = romHud(useRomGame()).choice
  const rom = p.romUi ?? loaded
  const frame = useUserFrame(rom?.frame, useFrameRegion())
  const unit = p.unit ?? DEFAULT_UNIT
  const ds = useBandSocle(useDsSocle())
  if (ds) return <DsChoice {...p} skin={ds} unit={unit} inBattle={Boolean(p.unit)} />
  if (look === 'rom' && rom) return <RomChoice {...p} unit={`calc(${unit} * ${ROM_SCALE})`} frame={frame ?? rom.frame} font={rom.font} hud={hud} ink={p.romUi ? hud.battleInk : hud.ink} />
  return <HudChoice {...p} unit={unit} />
}

const u = (unit: string, n: number): string => `calc(${unit} * ${n})`

// Comme le jeu : flèche ▶ en x 0, texte en x 8, une ligne de 16 pixels par choix ; cadre 3x3 tuiles autour.
function RomChoice({
  options,
  cursor,
  onHover,
  onPick,
  unit: want,
  frame,
  font,
  hud,
  ink
}: Props & { unit: string; frame: string; font: FontData | null; hud: ChoiceHud; ink: [string, string] }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const textW = Math.max(...options.map((o) => (font ? textWidth(font, o) : o.length * 6)))
  const w = Math.ceil((8 + textW + 2) / 8) * 8
  const h = options.length * 16
  // pixels tous égaux : longueur voulue mesurée sur 100 pixels de console, puis arrondie à un nombre entier de points
  const [ruler, setRuler] = useState<HTMLDivElement | null>(null)
  const fit = usePixelBox(ruler, (r, dpr) => ({ k: Math.max(1, Math.round((r.width * dpr) / 100)), x: 0, y: 0 }), want)
  const [place, setPlace] = useState<HTMLDivElement | null>(null)
  const at = usePixelBox(place, (r, dpr) => ({ k: 1, x: snapTo(r.left, dpr), y: snapTo(r.top, dpr) }), String(fit?.k))
  const S = fit?.k ?? 1
  const unit = `${S / (fit?.dpr ?? 1)}px`
  // cadre (3x3 tuiles, bords de 8) et textes dessinés point par point sur la même image
  const fw = w + 16
  const fh = h + 16
  useEffect(() => {
    let alive = true
    void loadImage(frame).then((img) => {
      const ctx = ref.current?.getContext('2d')
      if (!alive || !ctx) return
      ctx.imageSmoothingEnabled = false
      ctx.clearRect(0, 0, fw * S, fh * S)
      const xs = [[0, 0, 8], [8, 8, w], [16, 8 + w, 8]]
      const ys = [[0, 0, 8], [8, 8, h], [16, 8 + h, 8]]
      for (const [sy, y, dh] of ys) for (const [sx, x, dw] of xs) ctx.drawImage(img, sx, sy, 8, 8, x * S, y * S, dw * S, dh * S)
      if (!font) return
      options.forEach((o, i) => {
        if (i === cursor) drawGameText(ctx, font, '▶', 8, 8 + i * 16 + hud.textY, ink[0], ink[1], S)
        drawGameText(ctx, font, o, 16, 8 + i * 16 + hud.textY, ink[0], ink[1], S)
      })
    })
    return () => {
      alive = false
    }
  }, [frame, font, options, cursor, w, h, fw, fh, hud, ink, S])
  const box: CSSProperties = {
    position: 'relative',
    left: at?.x,
    top: at?.y,
    visibility: fit ? undefined : 'hidden',
    width: u(unit, fw),
    height: u(unit, fh)
  }
  return (
    <div ref={setPlace} style={{ position: 'relative', width: 'max-content' }}>
    <div ref={setRuler} style={{ position: 'absolute', visibility: 'hidden', width: u(want, 100), height: 0 }} />
    <div style={box}>
      <canvas ref={ref} width={fw * S} height={fh * S} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', imageRendering: 'pixelated' }} />
      {!font &&
        options.map((o, i) => (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: u(unit, 8),
              top: u(unit, 8 + i * 16 + 2),
              fontSize: u(unit, 11),
              fontWeight: 700,
              color: '#636363'
            }}
          >
            {i === cursor ? '▶' : '  '} {o}
          </div>
        ))}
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
            left: u(unit, 8),
            right: u(unit, 8),
            top: u(unit, 8 + i * 16),
            height: u(unit, 16),
            background: 'transparent',
            cursor: 'pointer'
          }}
        />
      ))}
    </div>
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
