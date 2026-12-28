// Grand Marais, météorites, télé de Joliberges, phare et juge de la Tour : côté fenêtre.
import { sinnohMapId } from '@shared/sinnoh'
import { SE_BINOCULARS } from '@shared/sinnohMarsh'
import { audio } from '../../audio'
import type MapScene from '../MapScene'
import { getMapCached } from '../neighbors'
import { showLibraryTv, showSight, SIGHT_MS } from '../marshViews'
import type { HostDeps, HostPart } from './types'

const LOOKS = 5 // coups d'oeil par pièce (supposé : décompilation)

async function sight(scene: MapScene, at: { zone: number; x: number; y: number }, species: number, ms: number): Promise<void> {
  const to = sinnohMapId(at.zone)
  const res = await getMapCached(to.group, to.index)
  if (res.status !== 'ok') return
  const mon = species ? (await window.api.getBattleSprites(species, false)).front : null
  void audio.playSe(SE_BINOCULARS)
  await showSight(scene, res.map, at.x, at.y, mon, ms)
}

async function lookout(scene: MapScene): Promise<void> {
  for (let i = 0; i < LOOKS && scene.isReady(); i++) {
    const r = await window.api.storyOp('marshview', [])
    if (!r) return
    const at = { zone: Math.floor(r / 1e9), x: Math.floor(r / 1000) % 1000, y: r % 1000 }
    await sight(scene, at, Math.floor(r / 1e6) % 1000, SIGHT_MS)
  }
}

// Après un trajet ou dans le noir des jumelles : rien tant que la carte n'est pas là.
async function tram(d: HostDeps, from: number, to: number, ride: boolean): Promise<void> {
  const scene = d.scene()
  if (!scene?.isReady()) return
  if (!(await scene.tramRun(from, to, ride))) return
  // le trajet a changé de zone : le script continue sur la nouvelle carte
  for (let i = 0; i < 500; i++) {
    const next = d.scene()
    if (next && next !== scene && next.isReady()) return void next.showObject(255, false)
    await new Promise((done) => setTimeout(done, 20))
  }
}

export const marshHost: HostPart = (op, args, d) => {
  if (!['tram', 'marshlook', 'lighthouse', 'librarytv'].includes(op)) return null
  const scene = d.silent ? null : d.scene()
  if (!scene?.isReady()) return 0
  const data = scene.marshData()
  const done = (p: Promise<unknown>): Promise<number> => p.catch((e) => console.error('Sinnoh,', op, e)).then(() => 0)
  if (op === 'tram') return done(tram(d, args[0] as number, args[1] as number, args[2] === 1))
  if (op === 'marshlook') return done(lookout(scene))
  if (op === 'lighthouse') return data?.sight ? done(sight(scene, data.sight, 0, 60000)) : 0
  return data?.tv ? done(showLibraryTv(scene, data.tv)) : 0
}
