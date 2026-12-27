// Combats à trois de Blanc 2 (triple, rotatif) : les six monstres sur la scène, aux places et tailles de la console.
import { useEffect, useLayoutEffect, useRef, type MutableRefObject } from 'react'
import { BATTLE_FX } from '@shared/battleFx'
import { dsSceneGround } from '@shared/dsStage'
import { useMonSprites } from './DoubleField'
import { monCenter, picSize } from './monPlace'
import MonPicture from './MonPicture'
import { SLIDE_MS, slideFrames, type SlidePlace } from './unysSlide'
import type { ShownSide, Shown4 } from './useBattlePlayback'

type Shape = 'triple' | 'rotation'
type Places = MutableRefObject<Map<string, SlidePlace & { pos: number }>> // dernière place de chaque monstre

/** Rotation : le sol des trois places du camp, pour tourner autour de leur milieu. */
function turnOf(was: number, pos: number) {
  const side = (pos % 2) as 0 | 1
  const ground = ([0, 1, 2] as const).map((k) => dsSceneGround(side, k, 'rotation'))
  const center = { x: ground.reduce((a, p) => a + p.x, 0) / 3, y: ground.reduce((a, p) => a + p.y, 0) / 3 }
  return { center, from: ground[was >> 1], to: ground[pos >> 1] }
}

function Mon({ shape, pos, shown, sceneW, sceneH, places }: { shape: Shape; pos: number; shown: ShownSide; sceneW: number; sceneH: number; places: Places }) {
  const side = (pos % 2) as 0 | 1
  const slot = (pos >> 1) as 0 | 1 | 2
  const mon = shown.mon
  const sprites = useMonSprites(mon)
  const ref = useRef<HTMLDivElement>(null)
  const played = useRef(0)
  useEffect(() => {
    const def = shown.fx ? BATTLE_FX[shown.fx] : undefined
    if (ref.current && def && played.current !== shown.fxKey) {
      played.current = shown.fxKey
      ref.current.animate(def.keyframes, { duration: def.duration, easing: def.easing, fill: def.fill ?? 'none' })
    }
  })
  const art = side === 0 ? sprites.back : sprites.front
  const drawn = Boolean(mon && art && !shown.hidden)
  const at = monCenter(sprites, side, slot, shape)
  const size = picSize(sprites, side, slot, shape)
  const id = mon ? `${side}:${mon.name}:${mon.dexNum}:${mon.level}` : ''
  // le même monstre vu ailleurs juste avant : il y glisse (« Dépl. ») ou y tourne (rotation)
  useLayoutEffect(() => {
    if (!drawn) return
    const before = places.current.get(id)
    const here = { x: at.x, y: at.y, size, pos }
    places.current.set(id, here)
    if (!before || before.pos === pos) return
    ref.current?.animate(slideFrames(before, here, shape === 'rotation' ? turnOf(before.pos, pos) : null), { duration: SLIDE_MS, easing: 'ease-in-out' })
  }, [drawn, id, pos, at.x, at.y, size]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!mon || !drawn) return null
  return (
    <MonPicture
      key={mon.name} // un autre monstre à cette place repart d'une image neuve (chute effacée)
      ref={ref}
      sprites={sprites}
      side={side}
      slot={slot}
      doubles={shape}
      mon={mon}
      entry={shown.entry}
      style={{ left: `${((at.x - size / 2) / sceneW) * 100}%`, top: `${((at.y - size / 2) / sceneH) * 100}%`, width: `${(size / sceneW) * 100}%` }}
    />
  )
}

export default function UnysMultiField({ shape, shown, sceneW, sceneH, hold }: { shape: Shape; shown: Shown4; sceneW: number; sceneH: number; hold: boolean[] }) {
  const places: Places = useRef(new Map())
  // du fond vers l'avant : le plus proche est dessiné par-dessus
  const order = [0, 1, 2, 3, 4, 5].sort((a, b) => dsSceneGround((a % 2) as 0 | 1, (a >> 1) as 0 | 1 | 2, shape).y - dsSceneGround((b % 2) as 0 | 1, (b >> 1) as 0 | 1 | 2, shape).y)
  return (
    <>
      {order.map((pos) => shown[pos] && !hold[pos] && <Mon key={pos} shape={shape} pos={pos} shown={shown[pos]} sceneW={sceneW} sceneH={sceneH} places={places} />)}
    </>
  )
}
