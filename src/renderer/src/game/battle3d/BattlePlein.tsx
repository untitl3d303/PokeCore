// Combat 3D plein écran (cadres HUD) : cadres de PV aux coins, menu en colonne en bas à droite, phrases en bas.
// La caméra au repos garde les combattants hors de ces zones (data-cover, voir game3d/battle/covers) ; pendant une
// attaque, ce qu'un combattant passe derrière s'efface.
import { useEffect, useRef } from 'react'
import type { BattleMon } from '@shared/battle'
import { PLEIN } from '../../game3d/battle/pleinLayout'
import ModernHealthBox from '../ModernHealthBox'
import HudTextbox from '../HudTextbox'
import type { ScreenRect } from './stage3d'

export interface PleinBox {
  mon: BattleMon
  visible: boolean
  caught?: boolean
}

interface Props {
  /** [adversaires, les nôtres] ; deux par camp en double */
  foes: PleinBox[]
  players: PleinBox[]
  doubles: boolean
  hudScale: number
  /** phrase à montrer (null : menu ouvert) ; `top` : une question est posée au-dessus du menu */
  lines: string[] | null
  top: boolean
  /** le joueur choisit : rien ne s'efface */
  resting: boolean
  /** rectangles des combattants à l'écran, en pixels de la page */
  rects: () => ScreenRect[]
  setSlot: (el: HTMLDivElement | null) => void
}

const pct = (v: number): string => `${v}%`
const FADED = '0.25'

export default function BattlePlein({ foes, players, doubles, hudScale, lines, top, resting, rects, setSlot }: Props): React.JSX.Element {
  const root = useRef<HTMLDivElement>(null)
  const live = useRef({ resting, rects })
  live.current = { resting, rects }

  useEffect(() => {
    let raf = 0
    const step = (): void => {
      raf = requestAnimationFrame(step)
      const mons = live.current.resting ? [] : live.current.rects()
      for (const el of root.current?.querySelectorAll<HTMLElement>('[data-fade]') ?? []) {
        const r = el.getBoundingClientRect()
        const behind = mons.some((m) => m.left < r.right && m.right > r.left && m.top < r.bottom && m.bottom > r.top)
        el.style.opacity = behind ? FADED : '1'
      }
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [])

  const boxes = (list: PleinBox[], side: 'foe' | 'player'): React.JSX.Element => {
    const at = PLEIN[side]
    const place = side === 'foe' ? { left: pct(at.left), top: pct(PLEIN.foe.top) } : { left: pct(at.left), bottom: pct(PLEIN.player.bottom) }
    return (
      <div data-fade className="absolute flex flex-col gap-1 transition-opacity duration-200" style={{ ...place, width: pct((doubles ? PLEIN.doubleWidth : at.width) * hudScale) }}>
        {list.map((b, i) => (
          // en double, un cadre caché garde sa place
          <div key={i} style={{ visibility: b.visible ? undefined : 'hidden' }}>
            <ModernHealthBox mon={b.mon} side={side} caught={b.caught} />
          </div>
        ))}
      </div>
    )
  }
  const zone = (z: { right: number; bottom: number; width: number; height: number }): React.CSSProperties => ({ right: pct(z.right), bottom: pct(z.bottom), width: pct(z.width), height: pct(z.height) })
  const count = doubles ? 2 : 1
  const hold = (width: number): React.CSSProperties => ({ width: pct(width * hudScale), aspectRatio: `1 / ${PLEIN.boxRatio * count}` })

  return (
    <div ref={root} data-plein className="pointer-events-none absolute inset-0 z-10">
      {/* zones réservées, toujours là : la caméra ne bouge pas quand le menu ou une phrase apparaît */}
      <div data-cover className="invisible absolute" style={{ left: pct(PLEIN.foe.left), top: pct(PLEIN.foe.top), ...hold(doubles ? PLEIN.doubleWidth : PLEIN.foe.width) }} />
      <div data-cover className="invisible absolute" style={{ left: pct(PLEIN.player.left), bottom: pct(PLEIN.player.bottom), ...hold(doubles ? PLEIN.doubleWidth : PLEIN.player.width) }} />
      <div data-cover className="invisible absolute" style={zone(PLEIN.menu)} />
      <div data-cover className="invisible absolute" style={zone(PLEIN.text)} />
      {foes.some((b) => b.visible) && boxes(foes, 'foe')}
      {players.some((b) => b.visible) && boxes(players, 'player')}
      {lines && lines.some(Boolean) && (
        <div data-fade className="absolute transition-opacity duration-200" style={top ? { ...zone(PLEIN.text), bottom: undefined, top: pct(PLEIN.foe.top) } : zone(PLEIN.text)}>
          <HudTextbox voile layout={0} lines={lines} />
        </div>
      )}
      {/* menu, attaques, cibles, Sac : dessinés ici par BattleMenu et TargetMenu */}
      <div ref={setSlot} className="hud-plein-menu pointer-events-auto absolute empty:pointer-events-none" style={zone(PLEIN.menu)} />
    </div>
  )
}
