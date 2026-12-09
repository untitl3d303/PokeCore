import { useEffect, useRef, useState } from 'react'
import type { BattleMon, BattleSprites, TargetPrompt } from '@shared/battle'
import type { BattleUi } from '@shared/battleUi'
import { BATTLE_FX } from '@shared/battleFx'
import type { MonFx } from './MoveAnimation'
import type { ShownSide } from './useBattlePlayback'
import { tr } from '@shared/lang/tr'
import HealthBox from './HealthBox'
import ModernHealthBox from './ModernHealthBox'

// Combat double : positions des 4 monstres, second monstre de chaque côté, 4 cadres de PV, choix de la cible.
// Positions des sprites (centre, avant le décalage vertical de l'espèce) : RECONSTITUTION d'après le jeu d'origine
// (table des positions de combat double non retrouvée dans la ROM FR : à vérifier à l'œil).
export const DOUBLE_POS = {
  player: [{ x: 32, y: 80 }, { x: 90, y: 88 }],
  foe: [{ x: 200, y: 40 }, { x: 152, y: 32 }]
} as const
// Cadres de PV en double (coin haut-gauche, en pixels de la console) : place 0 en haut, place 1 en dessous.
const BOX_W = 96 // cadre du jeu réduit aux 3/4 pour en caser deux de chaque côté
const FOE_BOXES = [{ x: 4, y: 2 }, { x: 4, y: 27 }]
const PLAYER_BOXES = [{ x: 140, y: 47 }, { x: 140, y: 78 }]
const MODERN_W = 80
const DEFAULT_FRONT_Y = 8
const DEFAULT_BACK_Y = 10
const SPRITE = 64

// Images de combat d'un monstre (face / dos), rechargées quand il change.
export function useMonSprites(mon: BattleMon | null | undefined): BattleSprites {
  const [s, setS] = useState<BattleSprites>({ front: null, back: null })
  const dex = mon?.dexNum
  const shiny = Boolean(mon?.shiny)
  useEffect(() => {
    if (!dex) {
      setS({ front: null, back: null })
      return
    }
    let alive = true
    void window.api.getBattleSprites(dex, shiny).then((r) => {
      if (alive) setS(r)
    })
    return () => {
      alive = false
    }
  }, [dex, shiny])
  return s
}

// Centre du sprite (décalage vertical de l'espèce compris) d'un monstre en double.
export function doubleCenter(side: 0 | 1, slot: 0 | 1, sprites: BattleSprites): { x: number; y: number } {
  const p = side === 0 ? DOUBLE_POS.player[slot] : DOUBLE_POS.foe[slot]
  return { x: p.x, y: p.y + (side === 0 ? sprites.backY ?? DEFAULT_BACK_Y : sprites.frontY ?? DEFAULT_FRONT_Y) }
}

interface MonProps {
  side: 0 | 1
  mon: BattleMon | null
  shown: ShownSide
  sprites: BattleSprites
  off: MonFx | null // décalage pendant une animation d'attaque
  sceneW: number
  sceneH: number
}

// Second monstre d'un côté (place 1) : sprite et effets simples (entrée, coup, K.O.).
export function SecondMon({ side, mon, shown, sprites, off, sceneW, sceneH }: MonProps) {
  const img = useRef<HTMLImageElement>(null)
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
  const x = c.x + (off?.x ?? 0)
  const y = c.y + (off?.y ?? 0)
  return (
    <img
      ref={img}
      src={off?.src ?? src}
      alt={mon.name}
      className="absolute"
      style={{
        left: `${((x - SPRITE / 2) / sceneW) * 100}%`,
        top: `${((y - SPRITE / 2) / sceneH) * 100}%`,
        width: `${(SPRITE / sceneW) * 100}%`,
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
  modernHud: boolean
  hudScale: number
  sceneW: number
  sceneH: number
}

// Les 4 cadres de PV du combat double.
export function DoubleHud({ mons, shown, hold, ui, modernHud, hudScale, sceneW, sceneH }: HudProps) {
  return (
    <>
      {mons.map((mon, pos) => {
        const side = (pos % 2) as 0 | 1
        const slot = pos >> 1
        if (!mon || shown[pos]?.hidden || shown[pos]?.boxHidden || (slot === 0 && hold[side])) return null
        const at = side === 0 ? PLAYER_BOXES[slot] : FOE_BOXES[slot]
        const w = modernHud ? MODERN_W * hudScale : BOX_W
        const style: React.CSSProperties =
          side === 0 && modernHud
            ? { right: `${((sceneW - 236) / sceneW) * 100}%`, top: `${(at.y / sceneH) * 100}%`, width: `${(w / sceneW) * 100}%` }
            : { left: `${(at.x / sceneW) * 100}%`, top: `${(at.y / sceneH) * 100}%`, width: `${(w / sceneW) * 100}%` }
        const kind = side === 0 ? 'player' : 'foe'
        return (
          <div key={pos} className="absolute" style={style}>
            {modernHud ? <ModernHealthBox mon={mon} side={kind} /> : <HealthBox mon={mon} side={kind} ui={ui} />}
          </div>
        )
      })}
    </>
  )
}

// Choix de la cible d'une attaque (chiffres 1 à 4 ou clic ; Échap = retour au choix de l'attaque).
export function TargetMenu({ prompt, onPick }: { prompt: TargetPrompt; onPick: (index: number) => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const n = Number(e.key)
      if (Number.isInteger(n) && n >= 1 && n <= prompt.options.length) {
        e.preventDefault()
        onPick(n - 1)
      } else if (e.key === 'Escape' || e.key === 'Backspace') {
        e.preventDefault()
        onPick(-1)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [prompt, onPick])
  return (
    <div className="mt-2 grid grid-cols-2 gap-2">
      {prompt.options.map((o, i) => (
        <button
          key={i}
          type="button"
          autoFocus={i === 0}
          onClick={() => onPick(i)}
          className="rounded-xl border-2 border-[var(--accent)] bg-slate-800 px-3 py-2 text-left text-sm font-semibold text-slate-100 hover:bg-slate-700"
        >
          {i + 1}. {o.label} {o.side === 0 ? tr('(allié)', '(ally)') : ''}
        </button>
      ))}
      <button
        type="button"
        onClick={() => onPick(-1)}
        className="rounded-xl border-2 border-slate-600 bg-slate-900 px-3 py-2 text-left text-sm font-semibold text-slate-300 hover:bg-slate-800"
      >
        {tr('Retour (Échap)', 'Back (Esc)')}
      </button>
    </div>
  )
}
