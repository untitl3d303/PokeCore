// Studio photo, portrait et album : côté fenêtre. Impossible ou abandonné = 0 (« annulé » pour le script).
import { tr } from '@shared/lang/tr'
import { albumScreen, portraitScreen } from '../dsPhotoViews'
import { studioScreen } from '../dsPhotoStudio'
import type MapScene from '../MapScene'
import { dsFont } from '../sinnohSealsScreen'
import type { HostDeps, HostPart } from './types'

const DRESSED = 2 // photo prise

async function dress(scene: MapScene, slot: number, d: HostDeps): Promise<number> {
  const open = await window.api.dsPhoto({ kind: 'studio', slot })
  if (!open) return 0
  // le fond se choisit d'abord : il est montré derrière le {#Mon} pendant l'habillage
  let backdrop: number | undefined
  if (open.backdrops.length) {
    const i = await d.choose([...open.backdrops.map((b) => b.name), tr('Sans fond', 'No backdrop')], true)
    const chosen = open.backdrops[i]
    backdrop = chosen?.id
    if (chosen?.dress) open.art.dress = chosen.dress
  }
  const items = await studioScreen(scene, open, await dsFont())
  if (!items) return 0
  if (!(await window.api.dsPhoto({ kind: 'dress', slot, items, backdrop }))) return 0
  scene.cameras.main.flash(300)
  return DRESSED
}

async function run(scene: MapScene, kind: string, value: number, d: HostDeps): Promise<number> {
  if (kind === 'dress') return dress(scene, value, d)
  if (kind === 'portrait') {
    const p = await window.api.dsPhoto({ kind: 'portrait' })
    if (p) await portraitScreen(scene, p, await dsFont())
    return 1
  }
  if (kind === 'take') {
    const shot = await window.api.dsPhoto({ kind: 'shot', id: value, map: d.here() })
    if (!shot) return 0
    scene.cameras.main.flash(300)
    await albumScreen(scene, [shot], await dsFont())
    return 1
  }
  const shots = await window.api.dsPhoto({ kind: 'album' })
  if (shots) await albumScreen(scene, shots, await dsFont(), shots.length - 1)
  return 1
}

export const photoHost: HostPart = (op, args, d) => {
  if (op !== 'photo') return null
  const kind = args[0] as string
  const done = (p: Promise<unknown>): Promise<number> => p.then((r) => (typeof r === 'number' ? r : 1), (e) => (console.error('[photo]', kind, e), 0))
  if (kind === 'title') return done(window.api.dsPhoto({ kind: 'title', title: String(args[1]) }).then((r) => (r ? 1 : 0)))
  const scene = d.silent ? null : d.scene()
  return scene?.isReady() ? done(run(scene, kind, args[1] as number, d)) : 0
}
