// Décor 3D de Blanc 2 dans la scène de combat : un canvas WebGL redessiné quand sa taille ou les effets d'une
// animation (parties cachées, fondus) changent. Fond transparent : le fond d'attaque est dessiné dessous.
import { useEffect, useRef } from 'react'
import type { DsBattleScene } from '@shared/ds3d/battleScene'
import { TerrainRenderer, type TerrainFx, type TerrainView } from './dsTerrainGl'

interface Props {
  scene: DsBattleScene
  view: TerrainView
  fx?: TerrainFx | null
  className?: string
  style?: React.CSSProperties
  onFail?: () => void // WebGL absent ou modèle illisible : l'écran revient au décor de Rouge Feu
}

export default function DsTerrain({ scene, view, fx, className, style, onFail }: Props): React.JSX.Element {
  const ref = useRef<HTMLCanvasElement>(null)
  const renderer = useRef<TerrainRenderer | null>(null)
  const latest = useRef({ view, fx })
  latest.current = { view, fx }
  const paint = useRef((): void => {
    const canvas = ref.current
    const r = renderer.current
    if (!canvas || !r) return
    const k = window.devicePixelRatio || 1
    const w = Math.max(1, Math.round(canvas.clientWidth * k))
    const h = Math.max(1, Math.round(canvas.clientHeight * k))
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    const { view: v, fx: f } = latest.current
    r.draw({ sceneW: v.sceneW, sceneH: v.sceneH, originX: v.originX }, w, h, f ?? undefined)
  })
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    try {
      renderer.current = new TerrainRenderer(canvas, scene)
    } catch (e) {
      console.error('décor 3D :', e)
      onFail?.()
      return
    }
    paint.current()
    const ro = new ResizeObserver(() => paint.current())
    ro.observe(canvas)
    return () => {
      ro.disconnect()
      renderer.current?.dispose()
      renderer.current = null
    }
  }, [scene, onFail])
  const { sceneW, sceneH, originX } = view
  useEffect(() => paint.current(), [sceneW, sceneH, originX, fx])
  return <canvas ref={ref} className={className} style={style} />
}
