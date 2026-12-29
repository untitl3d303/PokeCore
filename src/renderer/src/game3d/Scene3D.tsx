// Scène 3D : des {#Mon} de 7e génération, un décor facultatif, des effets par-dessus.
//
// STABLE (on peut s'y appuyer) : les props de Scene3D ci-dessous ; l'engine reçu par onReady avec
// mon(id).play(slot, { then, fade, loop, speed }), mon(id).animator (seek, face, onEnd, has),
// mon(id).setPlacement / setTextures / bounds, camera, quality, frameMons, lookFrom, anchor, render, stats.
// PEUT CHANGER : les champs internes des Mon (pieces…), le contenu de renderer.ts et des shaders.
//
//   // {#Dex} : un {#Mon}, tourner à la souris, zoomer à la molette, cadrage automatique
//   <Scene3D orbit mons={[{ id: 'mon', assets }]} quality={qualite} />
//
//   // Combat
//   <Scene3D
//     mons={[{ id: 'ami', assets, position: PLACES.single.near[0], yaw: FACING.near }, { id: 'ennemi', assets: autre, position: PLACES.single.far[0] }]}
//     stage={{ stages: scene.stages, sky: scene.sky ? ciel : null }}   // loadScene / loadSky, tels quels
//     onReady={(e) => e.lookFrom(CAMERA.single.eye, CAMERA.single.target, CAMERA.single.fov)}
//   />
//
// `assets` (MonAssets) = { model, textures, motions, shading } : loadMon (ou loadModel) + loadShading, lus par le
// processus principal. Garder le même objet tant que le {#Mon} ne change pas (il est rechargé sinon).
// Chromatique : engine.mon(id).setTextures(texturesShiny). Le parent donne la taille (le canevas la remplit).
import { useEffect, useRef } from 'react'
import { Scene3DEngine } from './engine'
import type { Camera, DecorMesh, MonAssets, MonPlacement, Quality, SceneOptions, StageSet } from './types'

export interface Scene3DMon extends MonPlacement {
  id: string
  assets: MonAssets
}

export interface Scene3DProps {
  mons: Scene3DMon[]
  /** terrain de combat complet */
  stage?: StageSet | null
  /** maillages simples en plus */
  decor?: DecorMesh[]
  quality?: Quality
  background?: SceneOptions['background']
  lighting?: SceneOptions['lighting']
  camera?: Partial<Camera>
  /** glisser pour tourner, molette pour zoomer */
  orbit?: boolean
  /** appelé une fois, quand les premiers {#Mon} sont placés */
  onReady?: (engine: Scene3DEngine) => void
  className?: string
}

export function Scene3D({ mons, stage, decor, quality = 'enhanced', background, lighting, camera, orbit, onReady, className }: Scene3DProps): React.JSX.Element {
  const canvas = useRef<HTMLCanvasElement>(null)
  const engine = useRef<Scene3DEngine | null>(null)
  const added = useRef(new Map<string, MonAssets>())
  const drag = useRef<[number, number] | null>(null)
  const ready = useRef(false)

  useEffect(() => {
    const scene = new Scene3DEngine(canvas.current!, { quality, background, lighting })
    engine.current = scene
    added.current = new Map()
    ready.current = false
    scene.start()
    return () => {
      scene.dispose()
      engine.current = null
    }
    // le moteur n'est créé qu'une fois ; les réglages qui changent passent par les effets suivants
  }, [])

  useEffect(() => {
    const scene = engine.current
    if (!scene) return
    scene.quality = quality
    if (background) scene.background = background
    if (lighting) Object.assign(scene.lighting, lighting)
  }, [quality, background, lighting])

  useEffect(() => {
    engine.current?.setDecor(decor ?? [])
  }, [decor])

  useEffect(() => {
    engine.current?.setStage(stage ?? null)
  }, [stage])

  useEffect(() => {
    const scene = engine.current
    if (!scene) return
    let changed = false
    for (const id of [...added.current.keys()])
      if (!mons.some((m) => m.id === id)) {
        scene.removeMon(id)
        added.current.delete(id)
        changed = true
      }
    for (const { id, assets, ...place } of mons) {
      if (added.current.get(id) !== assets) {
        scene.addMon(id, assets, place)
        added.current.set(id, assets)
        changed = true
      } else scene.mon(id)?.setPlacement(place)
    }
    // recadrage seulement quand les {#Mon} changent : le zoom du joueur est gardé
    if (changed && (camera?.distance === undefined || !camera.target)) scene.frameMons()
    if (camera) Object.assign(scene.camera, camera)
    if (!ready.current && mons.length) {
      ready.current = true
      onReady?.(scene)
    }
  }, [mons, camera])

  useEffect(() => {
    const element = canvas.current!
    if (!orbit) return
    const wheel = (e: WheelEvent): void => {
      e.preventDefault()
      const c = engine.current?.camera
      if (c) c.distance = Math.max(40, Math.min(6000, c.distance * Math.exp(e.deltaY * 0.001)))
    }
    element.addEventListener('wheel', wheel, { passive: false })
    return () => element.removeEventListener('wheel', wheel)
  }, [orbit])

  return (
    <canvas
      ref={canvas}
      className={className}
      style={{ width: '100%', height: '100%', display: 'block', touchAction: orbit ? 'none' : undefined }}
      onPointerDown={(e) => {
        if (!orbit) return
        drag.current = [e.clientX, e.clientY]
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
      onPointerMove={(e) => {
        const c = engine.current?.camera
        if (!drag.current || !c) return
        c.yaw -= (e.clientX - drag.current[0]) * 0.01
        c.pitch = Math.max(-0.5, Math.min(1.4, c.pitch + (e.clientY - drag.current[1]) * 0.01))
        drag.current = [e.clientX, e.clientY]
      }}
    />
  )
}
