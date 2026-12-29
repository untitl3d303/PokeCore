import { useEffect, useRef, useState } from 'react'
import type { BattleStyle } from '@shared/battleStyle'
import { createPortal } from 'react-dom'
import type { BattleMon, BattleSprites, TargetPrompt } from '@shared/battle'
import type { BattleUi } from '@shared/battleUi'
import { BATTLE_FX } from '@shared/battleFx'
import type { MonFx } from './MoveAnimation'
import type { ShownSide } from './useBattlePlayback'
import { tr } from '@shared/lang/tr'
import { audio } from '../audio'
import HealthBox from './HealthBox'
import MonPicture from './MonPicture'
import type { G4Enter } from './Gen4Mon'
import { monCenter, picSize } from './monPlace'
import ModernHealthBox from './ModernHealthBox'
import { targetGrid, targetMove, targetStart } from '@shared/targetGrid'
import { isBackKey } from './controls'
import { isConfirmKey, menuDirection } from './menuNav'

// Combat double : positions des 4 monstres, second monstre de chaque côté, 4 cadres de PV, choix de la cible.
// Cadres de PV en double (coin haut-gauche, en pixels de la console) : place 0 en haut, place 1 en dessous.
const BOX_W = 96 // cadre du jeu réduit aux 3/4 pour en caser deux de chaque côté
const FOE_BOXES = [{ x: 4, y: 2 }, { x: 4, y: 27 }]
const PLAYER_BOXES = [{ x: 140, y: 47 }, { x: 140, y: 78 }]
// scène GBA (240x112) : cadres du joueur plus petits et plus bas, pour ne plus couvrir les adversaires
const LOW_W = 80
const LOW_BOXES = [{ x: 158, y: 60 }, { x: 158, y: 86 }]

// Images de combat d'un monstre (face / dos), rechargées quand il change.
export function useMonSprites(mon: BattleMon | null | undefined, scene = false, style?: BattleStyle): BattleSprites {
  const [s, setS] = useState<BattleSprites>({ front: null, back: null })
  const dex = mon?.dexNum
  const shiny = Boolean(mon?.shiny)
  const female = mon?.look?.female ?? mon?.gender === 'F'
  const form = mon?.look?.form
  const seed = mon?.look?.seed
  useEffect(() => {
    if (!dex) {
      setS({ front: null, back: null })
      return
    }
    let alive = true
    void window.api.getBattleSprites(dex, shiny, { female, form, seed, scene, style }).then((r) => {
      if (alive) setS(r)
    })
    return () => {
      alive = false
    }
  }, [dex, shiny, female, form, seed, scene, style])
  return s
}

// Centre du sprite (décalage vertical de l'espèce compris) d'un monstre en double.
export function doubleCenter(side: 0 | 1, slot: 0 | 1, sprites: BattleSprites): { x: number; y: number } {
  return monCenter(sprites, side, slot, true)
}

interface MonProps {
  side: 0 | 1
  mon: BattleMon | null
  shown: ShownSide
  sprites: BattleSprites
  off: MonFx | null // décalage pendant une animation d'attaque
  sceneW: number
  sceneH: number
  enter?: G4Enter
}

// Second monstre d'un côté (place 1) : sprite et effets simples (entrée, coup, K.O.).
export function SecondMon({ side, mon, shown, sprites, off, sceneW, sceneH, enter }: MonProps) {
  const img = useRef<HTMLDivElement>(null)
  const played = useRef(0)
  useEffect(() => {
    const def = shown.fx ? BATTLE_FX[shown.fx] : undefined
    if (img.current && def && played.current !== shown.fxKey) {
      played.current = shown.fxKey
      img.current.animate(def.keyframes, { duration: def.duration, easing: def.easing, fill: def.fill ?? 'none' })
    }
  })
  const src = side === 0 ? sprites.back : sprites.front
  if (!mon || !src || shown.hidden) return null
  const c = doubleCenter(side, 1, sprites)
  const size = picSize(sprites, side, 1, true)
  const x = c.x + (off?.x ?? 0)
  const y = c.y + (off?.y ?? 0)
  return (
    <MonPicture
      ref={img}
      sprites={sprites}
      side={side}
      slot={1}
      doubles
      mon={mon}
      override={off?.src}
      enter={enter}
      entry={shown.entry}
      colors={off?.colors}
      style={{
        left: `${((x - size / 2) / sceneW) * 100}%`,
        top: `${((y - size / 2) / sceneH) * 100}%`,
        width: `${(size / sceneW) * 100}%`,
        imageRendering: 'pixelated',
        transform: off?.transform,
        visibility: off?.hidden ? 'hidden' : undefined,
        opacity: off?.alpha
      }}
    />
  )
}

interface HudProps {
  mons: [BattleMon | null, BattleMon | null, BattleMon | null, BattleMon | null] // places 0 à 3 (posOf)
  shown: ShownSide[]
  hold: [boolean, boolean] // place 0 pas encore sortie de sa balle (joueur, adversaire)
  ui: BattleUi
  modernAt?: [React.CSSProperties, React.CSSProperties] // cadres HUD : coins du joueur et de l'adversaire, ceux du combat simple
  edge: number // marge de chaque côté de la scène (écran large) : les cadres vont jusqu'au bord
  sceneW: number
  sceneH: number
}

// Les 4 cadres de PV du combat double.
export function DoubleHud({ mons, shown, hold, ui, modernAt, edge, sceneW, sceneH }: HudProps) {
  const off = (pos: number): boolean => Boolean(shown[pos]?.hidden || shown[pos]?.boxHidden || (pos < 2 && hold[pos]))
  // cadres HUD : empilés depuis leur coin (place 0 au-dessus) ; un cadre caché garde sa place
  if (modernAt)
    return (
      <>
        {([0, 1] as const).map((side) => (
          <div data-cover key={side} className="absolute flex flex-col gap-1" style={modernAt[side]}>
            {[side, side + 2].map((pos) => {
              const mon = mons[pos]
              return mon ? (
                <div key={pos} style={{ visibility: off(pos) ? 'hidden' : undefined }}>
                  <ModernHealthBox mon={mon} side={side === 0 ? 'player' : 'foe'} />
                </div>
              ) : null
            })}
          </div>
        ))}
      </>
    )
  return (
    <>
      {mons.map((mon, pos) => {
        const side = (pos % 2) as 0 | 1
        const slot = pos >> 1
        if (!mon || off(pos)) return null
        const low = side === 0 && sceneH < 150 // la scène DS est plus haute : rien à changer
        const at = side === 0 ? (low ? LOW_BOXES : PLAYER_BOXES)[slot] : FOE_BOXES[slot]
        const style: React.CSSProperties = { left: `${((at.x + (side === 0 ? edge : -edge)) / sceneW) * 100}%`, top: `${(at.y / sceneH) * 100}%`, width: `${((low ? LOW_W : BOX_W) / sceneW) * 100}%` }
        return (
          <div data-cover key={pos} className="absolute" style={style}>
            <HealthBox mon={mon} side={side === 0 ? 'player' : 'foe'} ui={ui} doubles />
          </div>
        )
      })}
    </>
  )
}

// Choix de la cible d'une attaque : les cases suivent les places à l'écran ; flèches et touches des menus (la manette
// les envoie aussi), valider, retour, chiffres et clic.
export function TargetMenu({ prompt, onPick, slot, glass, plein }: { prompt: TargetPrompt; onPick: (index: number) => void; slot?: HTMLElement | null; glass?: boolean; plein?: boolean }) {
  const grid = targetGrid(prompt)
  const [cursor, setCursor] = useState(() => targetStart(grid))
  const order = grid.cells.filter((c): c is number => c !== null) // ordre des chiffres = ordre à l'écran
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const dir = menuDirection(e.keyCode)
      const n = Number(e.key)
      if (isBackKey(e)) {
        e.preventDefault()
        if (!e.repeat) onPick(-1)
      } else if (dir) {
        e.preventDefault()
        audio.se('select')
        setCursor((c) => targetMove(grid, c, dir))
      } else if (isConfirmKey(e.keyCode)) {
        e.preventDefault()
        // touche encore tenue depuis le choix de l'attaque : elle ne valide pas la cible
        if (e.repeat) return
        audio.se('select')
        onPick(cursor >= grid.cells.length ? -1 : (grid.cells[cursor] ?? -1))
      } else if (Number.isInteger(n) && n >= 1 && n <= order.length) {
        e.preventDefault()
        onPick(order[n - 1])
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  const look = (on: boolean): string => `rounded-xl border-2 px-3 py-2 text-left text-sm font-semibold text-slate-100 ${on ? 'border-[var(--accent)] bg-slate-700' : 'border-slate-700 bg-slate-800'}`
  const cellsGrid = (
    <div className="mt-2 grid w-full gap-2" style={{ gridTemplateColumns: `repeat(${grid.columns}, minmax(0, 1fr))` }}>
      {grid.cells.map((option, i) => {
        if (option === null) return <div key={i} />
        const o = prompt.options[option]
        return (
          <button key={i} type="button" tabIndex={-1} aria-current={i === cursor} onMouseEnter={() => setCursor(i)} onClick={(e) => (e.currentTarget.blur(), onPick(option))} className={look(i === cursor)}>
            {order.indexOf(option) + 1}. {o.label} {o.side === 0 ? tr('(allié)', '(ally)') : ''}
          </button>
        )
      })}
      <button type="button" tabIndex={-1} aria-current={cursor === grid.cells.length} onMouseEnter={() => setCursor(grid.cells.length)} onClick={(e) => (e.currentTarget.blur(), onPick(-1))} className={look(cursor === grid.cells.length)} style={{ gridColumn: '1 / -1' }}>
        {tr('Retour (Échap)', 'Back (Esc)')}
      </button>
    </div>
  )
  if (!slot) return cellsGrid
  // plein écran : en bas à droite, à la place du menu
  if (plein)
    return createPortal(
      <div className="pointer-events-auto absolute bottom-0 right-0 w-full rounded-lg px-3 pb-2" style={{ background: 'rgb(var(--hud-panel-rgb) / 0.6)' }}>
        {cellsGrid}
      </div>,
      slot
    )
  // dans la moitié droite de la bande, comme les autres sous-menus : le message reste lisible
  return createPortal(
    <div className="pointer-events-none flex h-full w-full justify-end p-2">
      <div className="pointer-events-auto h-full overflow-y-auto rounded-lg px-3 pb-2" style={{ flex: '0 0 45%', background: glass ? 'var(--hud-base, #0e0203)' : 'rgb(2 6 23 / 0.95)' }}>
        {cellsGrid}
      </div>
    </div>,
    slot
  )
}
