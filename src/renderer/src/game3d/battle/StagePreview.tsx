// Aperçu d'un terrain : la scène seule, vue par la caméra du combat.
import { useEffect, useRef, useState } from 'react'
import { CAMERA } from '../../../../shared/n3ds/stageScene'
import { tr } from '@shared/lang/tr'
import { Scene3DEngine } from '../engine'
import type { Quality } from '../types'

export default function StagePreview({ stage, quality }: { stage: number | null; quality: Quality }): React.JSX.Element {
  const canvas = useRef<HTMLCanvasElement>(null)
  const engine = useRef<Scene3DEngine | null>(null)
  const [loading, setLoading] = useState(false)
  useEffect(() => {
    const scene = new Scene3DEngine(canvas.current!, { quality })
    engine.current = scene
    scene.lookFrom(CAMERA.single.eye, CAMERA.single.target, CAMERA.single.fov)
    scene.start()
    return () => {
      engine.current = null
      scene.dispose()
    }
  }, [])
  useEffect(() => {
    let dead = false
    if (engine.current) engine.current.quality = quality
    if (stage === null) {
      engine.current?.setStage(null)
      return
    }
    setLoading(true)
    void window.api.battle7.stage(stage).then((r) => {
      if (dead) return
      setLoading(false)
      if (r.ok) engine.current?.setStage(r.data)
    })
    return () => {
      dead = true
    }
  }, [stage, quality])
  return (
    <div className="relative min-h-0 flex-1 overflow-hidden rounded-2xl border border-slate-700">
      <canvas ref={canvas} style={{ width: '100%', height: '100%', display: 'block' }} />
      {(loading || stage === null) && (
        <div className="absolute inset-0 flex items-center justify-center text-sm text-slate-300">
          {loading ? tr('Lecture du terrain…', 'Reading the field…') : tr('Terrain tiré au sort', 'Random field')}
        </div>
      )}
    </div>
  )
}
