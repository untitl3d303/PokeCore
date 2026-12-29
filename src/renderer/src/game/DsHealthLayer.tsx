import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { BattleMon } from '@shared/battle'
import { healthBox } from '@shared/dsBoxes'
import { boxLift } from '@shared/dsDock'
import { inkBox } from '@shared/dsImg'
import { G4_BOX_SLIDE, G4_TICK_MS } from '@shared/gen4Scene'
import { DS_BOXES, DS_EXP_TILES, type DsBoxKind, type DsStatus } from '@shared/dsUi'
import { snapTo } from '@shared/pixelFit'
import DsCanvas from './DsCanvas'
import { useAnimatedExp } from './HealthBox'
import { usePixelBox } from './usePixelBox'
import { battleScale, type DsSkin } from './dsSkin'

// Cadres de PV DS posés sur la scène : adversaire calé en haut à gauche, joueur en bas à droite, comme sur la console
// (écran de 256 de large, bande à 144). Ils ont les mêmes pixels que la bande du bas.
const SCREEN = { w: 256, h: 144 }

interface Place { left: number; top: number; k: number; dpr: number }

// `from` : côté d'où le cadre entre (1 à droite, -1 à gauche, 0 : déjà là).
function DsBox({ skin, mon, kind, caught, at, from, onShown }: { skin: DsSkin; mon: BattleMon; kind: DsBoxKind; caught: boolean; at: Place; from: number; onShown: () => void }) {
  const wrap = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    onShown()
    if (!from) return
    const x = (from * G4_BOX_SLIDE.px * at.k) / at.dpr
    wrap.current?.animate([{ transform: `translateX(${x}px)` }, { transform: 'none' }], { duration: G4_BOX_SLIDE.frames * G4_TICK_MS })
    // joué à l'arrivée du cadre seulement
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const exp = useAnimatedExp(mon.level, mon.expPct ?? 0)
  const pixels = Math.floor(exp * DS_EXP_TILES * 8)
  const status = mon.status ? ((mon.status === 'tox' ? 'psn' : mon.status) as DsStatus) : undefined
  const img = useMemo(
    () => healthBox(skin, kind, { name: mon.name, gender: mon.gender ?? 'none', level: mon.level, hp: mon.hp, bar: mon.hpBar, max: mon.maxHp, exp: pixels, status, caught }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [skin, kind, mon.name, mon.gender, mon.level, mon.hp, mon.hpBar, mon.maxHp, pixels, status, caught]
  )
  return (
    <div ref={wrap} className="absolute inset-0">
      <DsCanvas cover img={img} k={at.k} dpr={at.dpr} style={{ position: 'absolute', left: at.left, top: at.top }} />
    </div>
  )
}

interface Props {
  skin: DsSkin
  mons: (BattleMon | null)[] // places 0 à 3 : joueur, adversaire, second joueur, second adversaire
  visible: boolean[]
  doubles: boolean
  caught: boolean // adversaire sauvage déjà capturé
  edge: number // marge de chaque côté de la scène (écran large), en pixels de la console GBA
  sceneW: number
  over: number // ce que la bande du bas recouvre de la scène (pixels CSS)
}

export default function DsHealthLayer({ skin, mons, visible, doubles, caught, edge, sceneW, over }: Props) {
  const [el, setEl] = useState<HTMLDivElement | null>(null)
  const box = usePixelBox(el, (r, dpr) => ({ k: battleScale(r.width, dpr), x: r.left, y: r.top }), String(edge))
  // en double, le second cadre du joueur descend sous 144 : les deux remontent ensemble, jamais cachés par la bande
  const low: DsBoxKind = doubles ? 'playerDouble2' : 'player'
  const bottom = useMemo(() => {
    const ink = inkBox(skin.health.boxes[low])
    return DS_BOXES[low].screen.y + ink.y + ink.h - SCREEN.h
  }, [skin, low])
  // créature déjà montrée à cette place : son cadre revient sans glisser
  const seen = useRef<string[]>([])
  return (
    <div ref={setEl} className="pointer-events-none absolute inset-0">
      {box &&
        mons.map((mon, pos) => {
          if (!mon || !visible[pos]) return null
          const player = pos % 2 === 0
          const kind: DsBoxKind = player ? (doubles ? (pos ? 'playerDouble2' : 'playerDouble1') : 'player') : doubles ? (pos > 1 ? 'foeDouble2' : 'foeDouble1') : 'foe'
          const screen = DS_BOXES[kind].screen
          const u = box.k / box.dpr // pixels CSS d'un pixel DS
          const side = (edge * box.width) / sceneW
          const x = player ? box.width + side - (SCREEN.w - screen.x) * u : Math.max(0, screen.x) * u - side
          const y = player ? box.height - (SCREEN.h - screen.y) * u - boxLift(bottom, over, u) : screen.y * u
          const at: Place = { left: x + snapTo(box.x + x, box.dpr), top: y + snapTo(box.y + y, box.dpr), k: box.k, dpr: box.dpr }
          const who = `${mon.dexNum}:${mon.name}`
          const fresh = seen.current[pos] !== who
          return (
            <DsBox key={`${pos}:${who}`} skin={skin} mon={mon} kind={kind} caught={!player && !doubles && caught} at={at} from={fresh ? (player ? 1 : -1) : 0} onShown={() => (seen.current[pos] = who)} />
          )
        })}
    </div>
  )
}
