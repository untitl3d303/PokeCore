import { useEffect, useRef, useSyncExternalStore } from 'react'
import type { FontData } from '@shared/battleUi'
import { drawGameText, wrapGameText } from './gameText'
import { advance, getDialogState, subscribeDialog } from './dialogBus'
import { getDisplay, subscribeDisplay } from '../settings/displayStore'
import HudTextbox from './HudTextbox'
import { getMapRegion } from './neighbors'
import type { Region } from '@shared/game'

interface FrameProps {
  text: string
  waiting: boolean
}

// Cadre de la ROM (40x48 : gauche 16, milieu 8, droite 16) et police des messages, chargés une fois par région
// (Kanto et Hoenn viennent de deux ROM différentes).
let romFrame: string | null | undefined
let romFont: FontData | null = null
let romMenu: { frame: string; font: FontData | null } | null = null
let frameRegion: Region | null = null
const frameListeners = new Set<() => void>()
function subscribeFrame(l: () => void): () => void {
  frameListeners.add(l)
  if (romFrame === undefined || frameRegion !== getMapRegion()) {
    frameRegion = getMapRegion()
    romFrame = null
    void window.api
      .getBattleUi()
      .then((ui) => {
        romFrame = ui?.dialog ?? null
        romFont = ui?.fontNormal ?? null
        romMenu = ui?.menu ? { frame: ui.menu, font: romFont } : null
        frameListeners.forEach((f) => f())
      })
      .catch(() => undefined)
  }
  return () => frameListeners.delete(l)
}

// Cadre des menus (OUI/NON, choix) et police, lus dans la ROM de la région en cours.
export function useRomMenu(): { frame: string; font: FontData | null } | null {
  return useSyncExternalStore(subscribeFrame, () => romMenu)
}

// Style des boîtes choisi dans Paramètres > Thème > Cadres : 'rom' (comme la console) ou 'hud' (style de l'interface).
export function useBoxLook(): 'rom' | 'hud' {
  return useSyncExternalStore(subscribeDisplay, () => {
    return getDisplay().modernHud ? 'hud' : 'rom'
  })
}

// Bandeau d'origine (ROM) ou HUD ; sans cadre ROM (cache en cours), le HUD.
export function DialogFrame(p: FrameProps) {
  const look = useBoxLook()
  const frame = useSyncExternalStore(subscribeFrame, () => romFrame ?? null)
  if (look === 'rom' && frame) return <RomFrame frame={frame} {...p} />
  return <HudFrame {...p} />
}

const px = (n: number): string => `${(n * 100) / 240}cqw` // pixels de la console -> largeur de la boîte

function Arrow({ color }: { color: string }) {
  return (
    <span style={{ position: 'absolute', right: px(14), bottom: px(8), fontSize: px(9), color, animation: 'pcBlink 0.9s infinite' }}>▼</span>
  )
}

function RomFrame({ frame, text, waiting }: FrameProps & { frame: string }) {
  const part = (side: 'left' | 'mid' | 'right'): React.CSSProperties => ({
    position: 'absolute',
    top: 0,
    bottom: 0,
    backgroundImage: `url(${frame})`,
    imageRendering: 'pixelated',
    backgroundRepeat: 'no-repeat',
    ...(side === 'mid'
      ? { left: px(16), right: px(16), backgroundSize: '500% 100%', backgroundPosition: '50% 0' }
      : { [side]: 0, width: px(16), backgroundSize: '250% 100%', backgroundPosition: side === 'left' ? '0 0' : '100% 0' })
  })
  return (
    <div style={{ containerType: 'inline-size', filter: 'drop-shadow(0 4px 12px rgba(0,0,0,0.35))' }}>
      <div style={{ position: 'relative', height: px(48) }}>
        <style>{`@keyframes pcBlink { 0%,100% { opacity: 1 } 50% { opacity: 0 } }`}</style>
        <div style={part('left')} />
        <div style={part('mid')} />
        <div style={part('right')} />
        {romFont ? (
          <RomText font={romFont} text={text} />
        ) : (
          <div
          style={{
            position: 'absolute',
            left: px(18),
            right: px(22),
            top: px(9),
            bottom: px(6),
            overflow: 'hidden',
            color: '#636363',
            textShadow: `${px(1)} ${px(1)} 0 #d6d6ce`,
            fontFamily: '"Trebuchet MS", "Segoe UI", system-ui, sans-serif',
            fontWeight: 600,
            fontSize: px(11),
            lineHeight: px(15),
            whiteSpace: 'pre-wrap'
          }}
        >
          {text}
        </div>
        )}
        {waiting && <Arrow color="#e60808" />}
      </div>
    </div>
  )
}

// Texte du cadre ROM avec la police de la ROM : 2 lignes de 16 pixels, gris foncé ombré de clair (comme la console).
const S = 4
function RomText({ font, text }: { font: FontData; text: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, 240 * S, 48 * S)
    wrapGameText(font, text, 240 - 16 - 24)
      .slice(-2) // page de 3 lignes (\l de la ROM) : le texte défile, les 2 dernières lignes restent
      .forEach((l, i) => drawGameText(ctx, font, l, 16, 8 + i * 16, '#636363', '#d6d6ce', S))
  }, [font, text])
  return (
    <canvas
      ref={ref}
      width={240 * S}
      height={48 * S}
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', imageRendering: 'pixelated' }}
    />
  )
}

function HudFrame({ text, waiting }: FrameProps) {
  return (
    <div style={{ containerType: 'inline-size' }}>
      <div style={{ position: 'relative', height: px(48) }}>
        <style>{`@keyframes pcBlink { 0%,100% { opacity: 1 } 50% { opacity: 0 } }`}</style>
        <HudTextbox layout={0} lines={text.split('\n')} />
        {waiting && <Arrow color="rgb(var(--hud-rgb))" />}
      </div>
    </div>
  )
}

export default function DialogBox() {
  const st = useSyncExternalStore(subscribeDialog, getDialogState)
  if (!st.open) return null
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-10 z-10 flex justify-center px-4">
      <div className="pointer-events-auto w-full max-w-3xl" onClick={advance}>
        <DialogFrame text={st.text} waiting={st.waiting} />
      </div>
    </div>
  )
}