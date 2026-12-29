import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { FontData } from '@shared/battleUi'
import { nearFit, snapTo } from '@shared/pixelFit'
import { usePixelBox, type PixelBox } from './usePixelBox'
import { drawGameText, loadImage, wrapGameText } from './gameText'
import { textWidth } from '@shared/battleUi'
import { advance, getDialogState, subscribeDialog } from './dialogBus'
import { getDisplay, subscribeDisplay } from '../settings/displayStore'
import HudTextbox from './HudTextbox'
import { useDsSocle } from './dsSkin'
import { useBandSocle, useBorrowedFrames } from './framePack'
import { DsDialogFrame } from './DsDialog'
import PhoneCallCard from './PhoneCallCard'
import { getPlayRegion } from './neighbors'
import type { Region } from '@shared/game'
import { romHud, type DialogHud } from '@shared/romHud'

interface FrameProps {
  text: string
  waiting: boolean
}

// Cadre de la ROM (40x48 : gauche 16, milieu 8, droite 16) et police des messages. Relus à chaque ouverture : la ROM lue
// suit la partie chargée, pas la carte affichée (réglages ouverts depuis le lanceur, partie d'une autre région).
let romFrame: string | null = null
let romFont: FontData | null = null
let romGame: string | undefined
let romArrow: string | null = null
let romMenu: { frame: string; font: FontData | null } | null = null
let frameRegion: Region | null = null
let frameRead = 0
const frameListeners = new Set<() => void>()
function subscribeFrame(l: () => void): () => void {
  frameListeners.add(l)
  if (frameRegion !== getPlayRegion()) {
    frameRegion = getPlayRegion()
    romFrame = null // autre région : jamais l'ancien cadre en attendant
    romMenu = null
  }
  const read = ++frameRead
  void window.api
    .getBattleUi()
    .then((ui) => {
      if (read !== frameRead) return
      const frame = ui?.dialog ?? null
      const menu = ui?.menu ?? null
      const arrow = ui?.arrow ?? null
      if (frame === romFrame && arrow === romArrow && ui?.game === romGame && menu === (romMenu?.frame ?? null)) return
      romArrow = arrow
      romFrame = frame
      romGame = ui?.game
      romFont = ui?.fontNormal ?? null
      romMenu = menu ? { frame: menu, font: romFont } : null
      frameListeners.forEach((f) => f())
    })
    .catch(() => undefined)
  return () => frameListeners.delete(l)
}

// Jeu de la ROM des cadres en cours (places et couleurs : romHud).
export function useRomGame(): string | undefined {
  const pack = useBorrowedFrames()
  const own = useSyncExternalStore(subscribeFrame, () => romGame)
  return pack?.ui ? pack.ui.game : own
}

// Cadre des menus (OUI/NON, choix) et police, lus dans la ROM de la région en cours (ou celle du pack choisi).
export function useRomMenu(): { frame: string; font: FontData | null } | null {
  const pack = useBorrowedFrames()
  const own = useSyncExternalStore(subscribeFrame, () => romMenu)
  const menu = pack?.ui?.menu
  return useMemo(() => (menu ? { frame: menu, font: pack?.ui?.fontNormal ?? null } : own), [menu, pack, own])
}

// Style des boîtes choisi dans Paramètres > Thème > Cadres et dialogues : 'rom' (comme la console) ou 'hud' (style de l'interface).
export function useBoxLook(): 'rom' | 'hud' {
  return useSyncExternalStore(subscribeDisplay, () => {
    return getDisplay().modernHud ? 'hud' : 'rom'
  })
}

// Bandeau d'origine (ROM) ou HUD ; sans cadre ROM (cache en cours), le HUD.
export function DialogFrame(p: FrameProps) {
  const look = useBoxLook()
  const own = useSyncExternalStore(subscribeFrame, () => romFrame)
  const pack = useBorrowedFrames()?.ui // boîte d'un autre jeu GBA
  const ds = useBandSocle(useDsSocle())
  if (ds) return <DsDialogFrame skin={ds} {...p} />
  const frame = pack?.dialog ?? own
  if (look === 'rom' && frame) {
    const src = pack?.dialog ? { game: pack.game, font: pack.fontNormal ?? null, arrow: pack.arrow ?? null } : { game: romGame, font: romFont, arrow: romArrow }
    return <RomFrame frame={frame} {...src} {...p} />
  }
  return <HudFrame {...p} />
}

const px = (n: number, width = 240): string => `${(n * 100) / width}cqw` // pixels de la console -> largeur de la boîte

// Place de la boîte de la ROM dans la largeur prévue : pixels tous égaux, centrée, calée sur les points de l'écran.
export function useDialogFit(el: HTMLElement | null, width: number): PixelBox | null {
  return usePixelBox(
    el,
    (r, dpr) => {
      const k = nearFit(r.width, window.innerWidth, dpr, width)
      const x = (r.width - (width * k) / dpr) / 2
      return { k, x: x + snapTo(r.left + x, dpr), y: snapTo(r.top, dpr) }
    },
    String(width)
  )
}

// at : coin haut gauche de la flèche (pixels console) ; absent = en bas à droite. p = longueur CSS de n pixels console.
function Arrow({ color, at, p = px }: { color: string; at?: { x: number; y: number }; p?: (n: number) => string }) {
  const place = at ? { left: p(at.x), top: p(at.y), lineHeight: p(9) } : { right: p(14), bottom: p(8) }
  return <span style={{ position: 'absolute', ...place, fontSize: p(9), color, animation: 'pcBlink 0.9s infinite' }}>▼</span>
}

// Flèche de la ROM (8x16) : elle ne clignote pas, elle glisse de haut en bas comme sur la console.
function RomArrow({ src, at, bob, p }: { src: string; at: { x: number; y: number }; bob: { y: number[]; frames: number }; p: (n: number) => string }) {
  const steps = bob.y.map((y, i) => `${(i * 100) / bob.y.length}% { transform: translateY(${(y * 100) / 16}%) }`).join(' ')
  return (
    <>
      <style>{`@keyframes pcBob { ${steps} }`}</style>
      <img
        src={src}
        alt=""
        style={{
          position: 'absolute',
          left: p(at.x),
          top: p(at.y),
          width: p(8),
          maxWidth: 'none',
          imageRendering: 'pixelated',
          animation: `pcBob ${(bob.y.length * bob.frames) / 60}s step-end infinite`
        }}
      />
    </>
  )
}

// Lignes visibles d'un message (page de 3 lignes, \l de la ROM : le texte défile, les 2 dernières lignes restent).
const dialogLines = (font: FontData, text: string, hud: DialogHud): string[] => wrapGameText(font, text, hud.wrap).slice(-2)

interface RomSource {
  frame: string
  game: string | undefined
  font: FontData | null
  arrow: string | null
}

function RomFrame({ frame, game, font, arrow, text: raw, waiting }: FrameProps & RomSource) {
  const text = raw.replace(/\v/g, ' ') // défilement des textes DS montrés dans une boîte GBA
  const hud = romHud(game).dialog
  const lines = font ? dialogLines(font, text, hud) : []
  const arrowAt =
    hud.arrow.at === 'text' && font && lines.length
      ? { x: Math.min(hud.width - 16, hud.x + textWidth(font, lines[lines.length - 1])), y: hud.y + (lines.length - 1) * hud.lineH }
      : undefined
  const [slot, setSlot] = useState<HTMLDivElement | null>(null)
  const fit = useDialogFit(slot, hud.width)
  const p = (n: number): string => (fit ? `${(n * fit.k) / fit.dpr}px` : px(n, hud.width))
  return (
    <div ref={setSlot} style={{ containerType: 'inline-size' }}>
      <div style={{ height: p(hud.height), visibility: fit ? undefined : 'hidden' }}>
      <div style={{ position: 'relative', left: fit?.x ?? 0, top: fit?.y ?? 0, width: p(hud.width), height: p(hud.height) }}>
        <style>{`@keyframes pcBlink { 0%,100% { opacity: 1 } 50% { opacity: 0 } }`}</style>
        {/* l'ombre a son propre calque : sur celui du cadre, elle rendrait les pixels flous */}
        <FramePaint frame={frame} hud={hud} s={fit?.k ?? 1} shadow />
        <FramePaint frame={frame} hud={hud} s={fit?.k ?? 1} />
        {font ? (
          <RomText font={font} text={text} hud={hud} s={fit?.k ?? 1} />
        ) : (
          <div
          style={{
            position: 'absolute',
            left: p(18),
            right: p(22),
            top: p(9),
            bottom: p(6),
            overflow: 'hidden',
            color: '#636363',
            textShadow: `${p(1)} ${p(1)} 0 #d6d6ce`,
            fontFamily: '"Trebuchet MS", "Segoe UI", system-ui, sans-serif',
            fontWeight: 600,
            fontSize: p(11),
            lineHeight: p(15),
            whiteSpace: 'pre-wrap'
          }}
        >
          {text}
        </div>
        )}
        {waiting &&
          (arrow && arrowAt && hud.arrow.bob ? (
            <RomArrow src={arrow} at={arrowAt} bob={hud.arrow.bob} p={p} />
          ) : (
            // image absente : triangle, au milieu de la ligne s'il suit le texte
            <Arrow color={hud.arrow.color} at={arrowAt && { x: arrowAt.x, y: arrowAt.y + 3 }} p={p} />
          ))}
      </div>
      </div>
    </div>
  )
}

// Cadre de la ROM (40x48) dessiné point par point : bords gauche et droit de 16, milieu répété.
function FramePaint({ frame, hud, s, shadow }: { frame: string; hud: DialogHud; s: number; shadow?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const { width: w, height: h } = hud
  useEffect(() => {
    let alive = true
    void loadImage(frame).then((img) => {
      const g = ref.current?.getContext('2d')
      if (!alive || !g) return
      g.imageSmoothingEnabled = false
      g.clearRect(0, 0, w * s, h * s)
      g.drawImage(img, 0, 0, 16, h, 0, 0, 16 * s, h * s)
      g.drawImage(img, 16, 0, 8, h, 16 * s, 0, (w - 32) * s, h * s)
      g.drawImage(img, 24, 0, 16, h, (w - 16) * s, 0, 16 * s, h * s)
    })
    return () => {
      alive = false
    }
  }, [frame, w, h, s])
  return (
    <canvas
      ref={ref}
      width={w * s}
      height={h * s}
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        imageRendering: 'pixelated',
        filter: shadow ? 'drop-shadow(0 4px 12px rgba(0,0,0,0.35))' : undefined
      }}
    />
  )
}

// Texte du cadre ROM avec la police de la ROM : 2 lignes de 16 pixels (comme la console).
function RomText({ font, text, hud, s: S }: { font: FontData; text: string; hud: DialogHud; s: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, hud.width * S, hud.height * S)
    dialogLines(font, text, hud).forEach((l, i) => drawGameText(ctx, font, l, hud.x, hud.y + i * hud.lineH, hud.ink[0], hud.ink[1], S))
  }, [font, text, hud, S])
  return (
    <canvas
      ref={ref}
      width={hud.width * S}
      height={hud.height * S}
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
  const skin = useDsSocle() // habillage DS lu dès le début de la partie, avant le premier message
  const pack = useBorrowedFrames() // de même pour les cadres d'un autre jeu
  if (!st.open) return null
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-10 z-10 flex justify-center px-4">
      <div className="pointer-events-auto w-full max-w-3xl" onClick={(e) => advance(e.timeStamp)}>
        <PhoneCallCard skin={pack?.skin ?? skin} />
        <DialogFrame text={st.text} waiting={st.waiting} />
      </div>
    </div>
  )
}