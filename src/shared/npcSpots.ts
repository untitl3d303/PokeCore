// Jeux DS : la console garde les personnages de la carte (place et sens) dans la sauvegarde. Une partie reprise sur la
// même carte les retrouve ; arriver sur une carte (porte, téléporteur, Vol, K.O., carte voisine) les remet au départ.
// On ne note que ceux qu'un script a bougés. Logique pure (testée), sans écran.
import type { Dir } from './movement'
import type { ScriptState, StageOp } from './scriptVm'
import { sinnohFlag } from './sinnohFlags'

export interface NpcSpot { x: number; y: number; dir: Dir }
export interface NpcSpots { group: number; map: number; at: Record<number, NpcSpot> }
export interface MapRef { group: number; index: number }
/** Ce que la scène sait d'un personnage : null = retiré ou se promène (rien à garder), undefined = pas concerné. */
export interface SpotScene {
  spotOf(id: number): NpcSpot | null | undefined
  waitMovement(id: number): Promise<unknown>
}

const DIRS: Dir[] = ['up', 'down', 'left', 'right']

export function noteNpcSpots(old: NpcSpots | undefined, here: MapRef, moved: { id: number; spot: NpcSpot | null }[]): NpcSpots | undefined {
  const at = old && old.group === here.group && old.map === here.index ? { ...old.at } : {}
  for (const m of moved) {
    if (m.spot) at[m.id] = { x: m.spot.x, y: m.spot.y, dir: m.spot.dir }
    else delete at[m.id]
  }
  return Object.keys(at).length ? { group: here.group, map: here.index, at } : undefined
}

/** Fin d'un script : attend la fin des marches, puis note la place des personnages qu'il a touchés sur la carte en cours. */
export async function keepNpcSpots(story: ScriptState, here: MapRef, touched: Map<number, MapRef>, scene: SpotScene): Promise<void> {
  const ids = [...touched].filter(([, m]) => m.group === here.group && m.index === here.index).map(([id]) => id)
  if (!ids.length) return
  let timer: ReturnType<typeof setTimeout> | undefined
  await Promise.race([Promise.all(ids.map((id) => scene.waitMovement(id))), new Promise((r) => (timer = setTimeout(r, 5000)))])
  clearTimeout(timer)
  const moved = ids.flatMap((id) => {
    const spot = scene.spotOf(id)
    return spot === undefined ? [] : [{ id, spot }]
  })
  const next = noteNpcSpots(story.npcSpots, here, moved)
  if (next) story.npcSpots = next
  else delete story.npcSpots
}

// Parties déjà coincées (rien de noté) : Saturne battu revient devant le bouton de la salle de contrôle du Repaire Galaxie.
const HQ_CONTROL_ZONE = 494 // D26R0107
const SATURN = 0
const SATURN_BEATEN = sinnohFlag(0xad)
const MONS_FREED = sinnohFlag(0x97d)
const PLAYER_DIR_VAR = 0x4002 // côté d'où le joueur lui a parlé (2 = ouest) ; variable locale : à lire avant son effacement

function stuckSaturn(story: ScriptState, here: MapRef, player: { x: number; y: number } | undefined): NpcSpot | null {
  if (((here.group << 8) | here.index) !== HQ_CONTROL_ZONE || !story.flags.includes(SATURN_BEATEN) || story.flags.includes(MONS_FREED)) return null
  const south: NpcSpot = { x: 8, y: 7, dir: 'up' }
  const east: NpcSpot = { x: 9, y: 6, dir: 'down' }
  const [first, other] = story.vars[PLAYER_DIR_VAR] === 2 ? [south, east] : [east, south]
  return player?.x === first.x && player.y === first.y ? other : first
}

/** Arrivée sur une carte. `resumed` : reprise d'une partie, les places notées sont rejouées ; sinon elles sont oubliées
 * (`forgot` : la partie est à écrire). `platinum` : la réparation de la salle de contrôle ne vaut que pour Platine. */
export function arriveNpcSpots(story: ScriptState, here: MapRef, o: { resumed: boolean; platinum: boolean; player?: { x: number; y: number } }): { ops: StageOp[]; forgot: boolean } {
  if (!o.resumed) {
    const forgot = story.npcSpots !== undefined
    delete story.npcSpots
    return { ops: [], forgot }
  }
  const kept = story.npcSpots
  const at = kept && kept.group === here.group && kept.map === here.index ? { ...kept.at } : {}
  const stuck = o.platinum && !at[SATURN] ? stuckSaturn(story, here, o.player) : null
  if (stuck) at[SATURN] = stuck
  const ops = Object.entries(at).flatMap(([id, p]): StageOp[] => [{ k: 'pos', id: Number(id), x: p.x, y: p.y }, { k: 'turn', target: Number(id), dir: p.dir }])
  return { ops, forgot: false }
}

/** Champ relu d'une sauvegarde : les valeurs abîmées sont ignorées. */
export function cleanNpcSpots(v: NpcSpots | undefined): NpcSpots | undefined {
  if (!v || typeof v !== 'object' || !Number.isInteger(v.group) || !Number.isInteger(v.map) || !v.at || typeof v.at !== 'object') return undefined
  const ok = Object.entries(v.at).filter(([id, p]) => Number.isInteger(Number(id)) && !!p && Number.isInteger(p.x) && Number.isInteger(p.y) && DIRS.includes(p.dir))
  return ok.length ? { group: v.group, map: v.map, at: Object.fromEntries(ok.slice(0, 64)) } : undefined
}
