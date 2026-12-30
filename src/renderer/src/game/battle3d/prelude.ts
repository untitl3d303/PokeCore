// La scène 3D des combats du jeu, une seule pour toute la partie : ouverte avec la carte, gardée d'un combat à
// l'autre (programmes, terrain, meneur de l'équipe), et garnie pendant la transition d'entrée. L'écran noir ne dure plus.
import type { SoonMon } from '@shared/api'
import type { PlaceQuery7 } from '@shared/battle7View'
import { baseView } from '../../game3d/battle/places'
import { Models } from '../../game3d/battle/assets'
import { Scene3DEngine } from '../../game3d/engine'
import { writeWhen } from '../../game3d/remaster/mons/disk'
import type { MonAssets } from '../../game3d/types'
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
  /** l'appelant a déjà attendu les matières refaites (readyAhead) : plus d'attente après cet instant */
  dressBy?: number
}

/** le temps qu'un écran démonté puis remonté aussitôt (React en développement) reprenne la même scène */
const KEEP_MS = 100
/** modèles refaits gardés entre deux combats : le meneur et les adversaires probables, sans dépasser 5 sur la carte */
const RESTING = 4
/** répit entre deux préparations au calme */
const CALM_MS = 250
/** à l'ouverture de la partie, l'écran de chargement attend au plus ce temps */
const OPENING_MS = 10000
/** adversaires préparés derrière cet écran : ce que la carte graphique garde avec le meneur ; les autres au calme */
const FIRST = 3

let base: Base | null = null
let current: Prelude | null = null
let leaving: ReturnType<typeof setTimeout> | undefined
let closing: ReturnType<typeof setTimeout> | undefined
/** une carte est ouverte : la scène l'attend entre les combats */
let hosted = false
/** un combat se prépare ou se joue : le reste attend */
let fighting = false
/** la carte dont on prépare les adversaires ; une autre carte arrête la précédente */
let hunt = 0
let leader: MonAssets | null = null
/** écran de chargement de la partie : tout va à pleine vitesse */
let opening = false
let still: () => boolean = () => true
let hosting: Promise<void> | null = null
/** adversaires déjà préparés une fois (programmes compilés) : une reprise continue où elle en était */
let seen = new WeakSet<MonAssets>()

/** la préparation avance-t-elle sans se voir ? Un combat n'attend jamais. */
const calm = (): boolean => opening || fighting || still()

/** les {#Mon} refaits ne sont écrits sur le disque qu'au calme : ni combat, ni transition, ni chargement */
writeWhen(() => !fighting && !opening && still())

/** le jeu dit quand le joueur ne bouge pas (ou lit, ou a un menu ouvert) */
export function calmWhen(quiet: () => boolean): void {
  still = quiet
}

const keyOf = (q: PlaceQuery7): string => [q.group, q.index, q.trainerId, q.species, !!q.duel].join('/')

function drop(): void {
  rest()
  const old = base
  base = null
  seen = new WeakSet()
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
  fighting = false
  if (!base) return
  base.engine.covered = opening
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
    base.engine.calm = calm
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

function open(q: PlaceQuery7, battle = true): Prelude {
  rest()
  const b = ready()
  fighting = battle
  b.engine.covered = opening
  const models = new Models((assets) => b.engine.prepare(assets))
  const scene: Prelude = { key: keyOf(q), canvas: b.canvas, engine: b.engine, models, ground: Promise.resolve(null) }
  current = scene
  scene.ground = terrain(b, q, () => current === scene).catch((e) => String(e))
  return scene
}

/** prépare ces combattants avant tout le reste, dans l'ordre */
async function dress(scene: Prelude, mons: SoonMon[], own = false): Promise<void> {
  for (const mon of mons) {
    const look = lookOf(mon)
    const assets = look && (await scene.models.load(look))
    if (current !== scene) return
    if (own) leader = assets
    if (assets) scene.engine.prepare(assets, true)
  }
}

const wanted = (): Promise<boolean> => window.api.battle7.wanted().catch(() => false)

/** la carte vient de s'ouvrir : tout ce qui ne dépend pas de l'adversaire est préparé, une fois */
export function host(q: PlaceQuery7, lead: () => Promise<SoonMon[]>): Promise<void> {
  clearTimeout(closing)
  hosted = true
  hosting ??= settle(q, lead).finally(() => (hosting = null))
  return hosting
}

async function settle(q: PlaceQuery7, lead: () => Promise<SoonMon[]>): Promise<void> {
  if (base || !(await wanted()) || base || !hosted) return
  try {
    const scene = open(q, false)
    await dress(scene, await lead().catch(() => []), true)
  } catch (e) {
    console.warn('combat 3D : préparation abandonnée', e)
    drop()
  }
}

/** les adversaires probables de la carte, préparés un par un au calme (jamais montrés au joueur) */
export async function expect(list: () => Promise<SoonMon[]>, most = Infinity): Promise<void> {
  const mine = ++hunt
  if (!(await wanted()) || mine !== hunt) return
  const mons = (await list().catch(() => [])).slice(0, most)
  const models = new Models()
  // les trois plus probables repassent à la fin : ce sont eux qui restent sur la carte graphique
  for (const [i, mon] of (mons.length > FIRST ? [...mons, ...mons.slice(0, FIRST).reverse()] : mons).entries()) {
    do await new Promise((resolve) => setTimeout(resolve, opening ? 0 : CALM_MS))
    while (mine === hunt && (fighting || !base || !calm()))
    if (mine !== hunt) return
    const look = lookOf(mon)
    const assets = look && (await models.load(look))
    if (!assets || mine !== hunt || fighting || !base || (i < mons.length && seen.has(assets))) continue
    await base.engine.ahead(assets).catch((e) => console.warn('combat 3D : préparation au calme', e))
    seen.add(assets)
    // le meneur reste le dernier à être libéré
    if (leader && !fighting) base?.engine.prepare(leader)
  }
}

/**
 * Ouverture de la partie, derrière l'écran de chargement : le meneur puis les adversaires les plus probables, sans pause.
 * Rend la main au bout de OPENING_MS quoi qu'il arrive.
 */
export async function warmUp(q: PlaceQuery7, lead: () => Promise<SoonMon[]>, list: () => Promise<SoonMon[]>): Promise<void> {
  if (!(await wanted())) return
  opening = true
  if (base) base.engine.covered = true
  const all = async (): Promise<void> => {
    await host(q, lead)
    if (leader) await base?.engine.ahead(leader)
    await expect(list, FIRST)
  }
  let late: ReturnType<typeof setTimeout> | undefined
  try {
    await Promise.race([all(), new Promise<void>((resolve) => (late = setTimeout(resolve, OPENING_MS)))])
  } catch (e) {
    console.warn('combat 3D : préparation à l\'ouverture abandonnée', e)
  } finally {
    clearTimeout(late)
    opening = false
    if (base) base.engine.covered = false
  }
}

/** la carte se ferme : la scène est libérée */
export function unhost(): void {
  hosted = false
  hunt++
  clearTimeout(closing)
  closing = setTimeout(() => !hosted && drop(), KEEP_MS)
}

/** dès que la transition connaît les premiers combattants (les adversaires d'abord) */
export async function startAhead(q: PlaceQuery7, mons: SoonMon[], alive: () => boolean): Promise<void> {
  if (!mons.length || !(await wanted()) || !alive()) return
  try {
    const scene = take(q)
    // l'écran est couvert par la transition : on ne s'arrête plus entre deux étapes
    scene.engine.covered = true
    void dress(scene, mons)
  } catch (e) {
    // le combat fera le même essai et dira pourquoi
    console.warn('combat 3D : avance abandonnée', e)
    drop()
  }
}

/** comme startAhead, mais attend que tous soient prêts (`ms` au plus) : l'appelant garde son propre écran d'attente */
export async function readyAhead(q: PlaceQuery7, mons: SoonMon[], alive: () => boolean, ms: number): Promise<void> {
  if (!mons.length || !(await wanted()) || !alive()) return
  const all = async (): Promise<void> => {
    const scene = take(q)
    scene.engine.covered = true
    scene.dressBy = performance.now() + ms
    await scene.ground
    const got = await Promise.all(mons.map((mon) => {
      const look = lookOf(mon)
      return look && scene.models.load(look)
    }))
    if (current !== scene) return
    // ensemble : chacun avance sans attendre le précédent
    await Promise.all(got.map((assets) => assets && scene.engine.dressed(assets, ms)))
  }
  await Promise.race([all().catch((e) => console.warn('combat 3D : avance abandonnée', e)), new Promise((resolve) => setTimeout(resolve, ms))])
}

/** la scène du combat : déjà garnie si c'est bien la sienne */
export function take(q: PlaceQuery7): Prelude {
  if (current?.key !== keyOf(q)) return open(q)
  fighting = true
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
