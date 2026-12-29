// La scène 3D des combats du jeu, une seule pour toute la partie : ouverte avec la carte, gardée d'un combat à
// l'autre (programmes, terrain, meneur de l'équipe), et garnie pendant la transition d'entrée. L'écran noir ne dure plus.
import type { SoonMon } from '@shared/api'
import type { PlaceQuery7 } from '@shared/battle7View'
import { baseView } from '../../game3d/battle/places'
import { Models } from '../../game3d/battle/assets'
import { Scene3DEngine } from '../../game3d/engine'
import { getDisplay } from '../../settings/displayStore'
import { lookOf } from './spots'

/** ce qui reste d'un combat à l'autre */
interface Base {
  canvas: HTMLCanvasElement
  engine: Scene3DEngine
  /** terrain posé (numéro du décor) */
  stage: number | null
}

export interface Prelude {
  key: string
  canvas: HTMLCanvasElement
  engine: Scene3DEngine
  models: Models
  /** terrain posé ; sinon la raison de l'échec */
  ground: Promise<string | null>
}

/** le temps qu'un écran démonté puis remonté aussitôt (React en développement) reprenne la même scène */
const KEEP_MS = 100
/** modèles refaits gardés entre deux combats */
const RESTING = 2

let base: Base | null = null
let current: Prelude | null = null
let leaving: ReturnType<typeof setTimeout> | undefined
let closing: ReturnType<typeof setTimeout> | undefined
/** une carte est ouverte : la scène l'attend entre les combats */
let hosted = false

const keyOf = (q: PlaceQuery7): string => [q.group, q.index, q.trainerId, q.species, !!q.duel].join('/')

function drop(): void {
  rest()
  const old = base
  base = null
  if (!old) return
  old.engine.dispose()
  old.canvas.remove()
  old.canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext()
}

/** fin d'un combat : plus personne en scène, le reste est gardé */
function rest(): void {
  clearTimeout(leaving)
  current?.models.dispose()
  current = null
  if (!base) return
  base.engine.stop()
  // le camp du joueur en dernier : c'est lui qui est gardé
  for (const id of base.engine.monIds().sort().reverse()) base.engine.removeMon(id)
  base.engine.rest(RESTING)
}

function ready(): Base {
  if (base?.engine.isLost) drop()
  if (!base) {
    const canvas = document.createElement('canvas')
    canvas.dataset.battle3d = ''
    canvas.className = 'absolute inset-0 h-full w-full'
    base = { canvas, engine: new Scene3DEngine(canvas, { quality: getDisplay().quality3d }), stage: null }
  }
  base.engine.quality = getDisplay().quality3d
  return base
}

async function terrain(b: Base, q: PlaceQuery7, mine: () => boolean): Promise<string | null> {
  const [place, list] = await Promise.all([window.api.battle7.place(q), window.api.battle7.stages()])
  if (!list.ok) return list.error
  const found = list.data.find((s) => s.place === place) ?? list.data[0]
  if (found && b.stage === found.id) return null
  const data = found && (await window.api.battle7.stage(found.id))
  if (!data?.ok) return data ? data.error : 'aucun terrain'
  if (!mine()) return null
  b.engine.setStage(data.data)
  b.stage = found.id
  // une petite image hors de l'écran : les programmes et le terrain refait commencent à se préparer
  if (!b.canvas.isConnected) {
    b.canvas.width = 320
    b.canvas.height = 180
    const { yaw, pitch, fov } = baseView('singles')
    b.engine.camera = { yaw, pitch, fov, distance: 800, target: [0, 80, 0] }
    b.engine.render(0)
  }
  return null
}

function open(q: PlaceQuery7): Prelude {
  rest()
  const b = ready()
  const models = new Models((assets) => b.engine.prepare(assets))
  const scene: Prelude = { key: keyOf(q), canvas: b.canvas, engine: b.engine, models, ground: Promise.resolve(null) }
  current = scene
  scene.ground = terrain(b, q, () => current === scene).catch((e) => String(e))
  return scene
}

/** prépare ces combattants avant tout le reste, dans l'ordre */
async function dress(scene: Prelude, mons: SoonMon[]): Promise<void> {
  for (const mon of mons) {
    const look = lookOf(mon)
    const assets = look && (await scene.models.load(look))
    if (current !== scene) return
    if (assets) scene.engine.prepare(assets, true)
  }
}

const wanted = (): Promise<boolean> => window.api.battle7.wanted().catch(() => false)

/** la carte vient de s'ouvrir : tout ce qui ne dépend pas de l'adversaire est préparé, une fois */
export async function host(q: PlaceQuery7, lead: () => Promise<SoonMon[]>): Promise<void> {
  clearTimeout(closing)
  hosted = true
  if (base || !(await wanted()) || base || !hosted) return
  try {
    const scene = open(q)
    await dress(scene, await lead().catch(() => []))
  } catch (e) {
    console.warn('combat 3D : préparation abandonnée', e)
    drop()
  }
}

/** la carte se ferme : la scène est libérée */
export function unhost(): void {
  hosted = false
  clearTimeout(closing)
  closing = setTimeout(() => !hosted && drop(), KEEP_MS)
}

/** dès que la transition connaît les premiers combattants (les adversaires d'abord) */
export async function startAhead(q: PlaceQuery7, mons: SoonMon[], alive: () => boolean): Promise<void> {
  if (!mons.length || !(await wanted()) || !alive()) return
  try {
    void dress(take(q), mons)
  } catch (e) {
    // le combat fera le même essai et dira pourquoi
    console.warn('combat 3D : avance abandonnée', e)
    drop()
  }
}

/** la scène du combat : déjà garnie si c'est bien la sienne */
export function take(q: PlaceQuery7): Prelude {
  if (current?.key !== keyOf(q)) return open(q)
  clearTimeout(leaving)
  return current
}

/** le combat n'en a plus besoin (ou n'a jamais commencé) */
export function leave(scene: Prelude | null = current): void {
  if (!scene || current !== scene) return
  clearTimeout(leaving)
  leaving = setTimeout(() => {
    if (current !== scene) return
    if (hosted) rest()
    else drop()
  }, KEEP_MS)
}
