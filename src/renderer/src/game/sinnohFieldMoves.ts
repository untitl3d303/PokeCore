// Sinnoh, côté fenêtre : questions devant l'eau / la cascade / le mur, attaques lancées depuis l'équipe, Vol.
// Les textes et les conditions sont ceux des scripts communs de la ROM (Surf : badge vérifié ici, comme le jeu).
import { tr } from '@shared/lang/tr'
import type { MapData } from '@shared/maps'
import { MOVE, MOVE_BADGE, type FieldMoveName } from '@shared/sinnohField'
import { SINNOH_BADGE } from '@shared/sinnohFlags'
import { ROM_BASE } from '@shared/scriptIr'
import { isFlashOn, setFlash } from './MapScene'
import type MapScene from './MapScene'
import { scriptWeather } from './weatherFx'

export interface SinnohMoveDeps {
  map: () => MapData | null | undefined
  scene: () => MapScene | null
  flags: () => Promise<number[]>
  vars: () => Promise<Record<number, number>>
  partySlot: (move: number) => Promise<number> // 6 = personne
  play: (entry: number) => Promise<unknown> // joue un script de la carte
  say: (text: string) => Promise<void>
  choose: (options: string[]) => Promise<number>
  band: (slot: number) => Promise<unknown>
  warp: (to: { group: number; index: number; x: number; y: number }) => void
  openMap?: () => Promise<boolean> // carte de la région ; faux : pas d'image, on garde la liste
}

// Ce que le dernier script a demandé (commandes Escalade / Surf / Cascade).
let used: number | null = null
export const fieldUsed = (kind: number): void => void (used = kind)

const OBSTACLE_LOOK: Partial<Record<FieldMoveName, number>> = { rocksmash: 2085, cut: 2086 }
const nothing = (): string => tr('Ça n’aurait aucun effet ici.', 'It would have no effect here.')

async function usable(d: SinnohMoveDeps, name: FieldMoveName): Promise<number | null> {
  const badge = MOVE_BADGE[name]
  if (badge >= 0 && !(await d.flags()).includes(SINNOH_BADGE + badge)) return null
  const slot = await d.partySlot(MOVE[name])
  return slot < 6 ? slot : null
}

async function run(d: SinnohMoveDeps, script: 'surf' | 'waterfall' | 'rockclimb' | 'strength' | 'defog'): Promise<boolean> {
  const at = d.map()?.dsField?.[script]
  if (!at) return false
  used = null
  await d.play(at - ROM_BASE)
  return used !== null
}

/** Face à l'eau : la ROM ne propose rien sans le badge et l'attaque. */
export async function askSurf(d: SinnohMoveDeps): Promise<boolean> {
  if ((await usable(d, 'surf')) === null) {
    await d.say(tr('L’eau est profonde.', 'The water is deep.'))
    return false
  }
  return run(d, 'surf')
}

export const askWaterfall = (d: SinnohMoveDeps): Promise<boolean> => run(d, 'waterfall')
export const askClimb = (d: SinnohMoveDeps): Promise<boolean> => run(d, 'rockclimb')

/** Attaques proposées dans l'équipe. */
export const SINNOH_TEAM_MOVES = Object.keys(MOVE)

export async function fromTeam(d: SinnohMoveDeps, id: string): Promise<void> {
  if (!(id in MOVE)) return d.say(nothing())
  const name = id as FieldMoveName
  if (name === 'fly') return fly(d)
  const slot = await usable(d, name)
  if (slot === null) return d.say(tr('Il faut un nouveau badge pour utiliser cette capacité.', 'You need a new Badge to use this move.'))
  const scene = d.scene()
  if (!scene) return
  if (name === 'flash') {
    if (!scene.isDark() || isFlashOn()) return d.say(nothing())
    await d.band(slot)
    setFlash(true)
    return
  }
  if (name === 'defog') {
    if (!d.map()?.weather) return d.say(nothing())
    ;(await d.vars())[0x8000] = slot
    await run(d, 'defog')
    return
  }
  if (name === 'strength') {
    ;(await d.vars())[0x8000] = slot
    await run(d, 'strength')
    return
  }
  // les autres agissent sur ce qui est devant : comme un appui sur A
  const look = OBSTACLE_LOOK[name]
  if (look !== undefined && scene.facingObject()?.graphicsId !== look) return d.say(nothing())
  if (!scene.useFacing()) await d.say(nothing())
}

export function defog(): void {
  scriptWeather('set', 0)
  scriptWeather('do', 0)
}

/** Qui peut voler ici : la place du monstre dans l'équipe ; null sans badge, sans lui ou à l'intérieur. */
export async function flyer(d: SinnohMoveDeps): Promise<number | null> {
  return d.map()?.flyOk === false ? null : usable(d, 'fly')
}

/** Vol : sur la carte de la région ; la liste des villes déjà visitées reste en secours. */
export async function fly(d: SinnohMoveDeps): Promise<void> {
  const slot = await usable(d, 'fly')
  if (slot === null) return d.say(tr('Il faut un nouveau badge et un monstre qui connaît Vol.', 'You need a new Badge and a party member that knows Fly.'))
  if (d.map()?.flyOk === false) return d.say(nothing()) // intérieur ou grotte : refusé, comme sur DS
  if (await d.openMap?.()) return
  const towns = await window.api.sinnohFly()
  if (!towns.length) return d.say(nothing())
  const i = await d.choose(towns.map((t) => t.name))
  const to = towns[i]
  if (!to) return
  await d.band(slot)
  d.warp(to)
}
