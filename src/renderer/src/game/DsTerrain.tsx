// Décor 3D de Blanc 2 dans la scène de combat : un canvas WebGL redessiné quand sa taille ou les effets d'une
// animation (parties cachées, fondus) changent ; caméra mobile posée directement (setCam) à chaque image.
// Dessiné à la finesse de l'écran DS (256 points pour 240 pixels de scène, 144 lignes pour 112) puis agrandi en gros
// pixels nets, comme sur la console et comme les monstres. Fond transparent : le fond d'attaque est dessiné dessous.
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import type { DsBattleScene } from '@shared/ds3d/battleScene'
import { dsCamFrame, type DsCamFrame } from '@shared/dsStage'
import { TerrainRenderer, type TerrainFx, type TerrainView } from './dsTerrainGl'

interface Props {
  scene: DsBattleScene
  view: TerrainView
  fx?: TerrainFx | null
  className?: string
  style?: React.CSSProperties
  onFail?: (why: string) => void // WebGL absent ou modèle illisible : l'écran revient au décor de Rouge Feu
  onReady?: () => void // premier dessin fait
  rest?: DsCamFrame // caméra au repos si ce n'est pas l'ordinaire (Blanc 2, combats à trois)
}

export interface DsTerrainHandle {
  setCam: (cam: DsCamFrame | null) => void // caméra mobile d'une animation ; null = repos
}

const REST = dsCamFrame()
const DS_X = 256 / 240 // points DS par pixel de scène
const DS_Y = 144 / 112

const DsTerrain = forwardRef<DsTerrainHandle, Props>(function DsTerrain({ scene, view, fx, className, style, onFail, onReady, rest }, ref) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const renderer = useRef<TerrainRenderer | null>(null)
  const latest = useRef({ view, fx, cam: REST, rest, onReady, told: false })
  latest.current = { ...latest.current, view, fx, rest, onReady }
  const paint = useRef((): void => {
    const c = canvas.current
    const r = renderer.current
    if (!c || !r) return
    const { view: v, fx: f, cam } = latest.current
    const w = Math.max(1, Math.round(v.sceneW * DS_X))
    const h = Math.max(1, Math.round(v.sceneH * DS_Y))
    if (c.width !== w || c.height !== h) {
      c.width = w
      c.height = h
    }
    r.cam = cam === REST ? (latest.current.rest ?? REST) : cam
    r.draw({ sceneW: v.sceneW, sceneH: v.sceneH, originX: v.originX }, w, h, f ?? undefined)
    if (!latest.current.told) {
      latest.current.told = true
      latest.current.onReady?.()
    }
  })
  useImperativeHandle(ref, () => ({
    setCam: (cam) => {
      const next = cam ?? REST
      if (next === latest.current.cam) return
      latest.current.cam = next
      paint.current()
    }
  }), [])
  useEffect(() => {
    const c = canvas.current
    if (!c) return
    try {
      renderer.current = new TerrainRenderer(c, scene)
    } catch (e) {
      console.error('décor 3D :', e)
      onFail?.(e instanceof Error ? e.message : String(e))
      return
    }
    paint.current()
    return () => {
      renderer.current?.dispose()
      renderer.current = null
    }
  }, [scene, onFail])
  const { sceneW, sceneH, originX } = view
  useEffect(() => paint.current(), [sceneW, sceneH, originX, fx, rest])
  return <canvas ref={canvas} className={className} style={{ imageRendering: 'pixelated', ...style }} />
})
export default DsTerrain
