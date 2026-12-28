// Sinnoh, côté fenêtre : questions devant l'eau / la cascade / le mur, attaques lancées depuis l'équipe, Vol.
// Les textes et les conditions sont ceux des scripts communs de la ROM (Surf : badge vérifié ici, comme le jeu).
import { JOHTO_MOVE, JOHTO_TEAM_MOVES, hasJohtoBadge, type JohtoMoveName } from '@shared/johtoField'
import { tr } from '@shared/lang/tr'
import type { MapData } from '@shared/maps'
import { MOVE, MOVE_BADGE, type FieldMoveName } from '@shared/sinnohField'
import { SINNOH_BADGE } from '@shared/sinnohFlags'
import { ROM_BASE } from '@shared/scriptIr'
import { isFlashOn, setFlash } from './MapScene'
import type MapScene from './MapScene'
import { getPlayRegion } from './neighbors'
import { inUnys } from './unysTalk'
import { UNYS_PAIRED } from '@shared/unysFlags'
import { UNYS_FLASH, unysDiveTeam, unysRuinMove } from '@shared/unysRuins'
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
  keep?: () => Promise<unknown> // écrit la partie
  warp: (to: { group: number; index: number; x: number; y: number }) => void
  flight?: (warp: () => void) => Promise<unknown> // Vol animé autour du changement de carte
  openMap?: () => Promise<boolean> // carte de la région ; faux : pas d'image, on garde la liste
  here?: () => { group: number; index: number } | null
  wild?: (species: number, level: number) => Promise<unknown> // combat sauvage (Coup d'Boule)
}

// Ce que le dernier script a demandé (commandes Escalade / Surf / Cascade).
let used: number | null = null
export const fieldUsed = (kind: number): void => void (used = kind)

const OBSTACLE_LOOK: Partial<Record<FieldMoveName, number>> = { rocksmash: 2085, cut: 2086 }
const nothing = (): string => tr('Ça n’aurait aucun effet ici.', 'It would have no effect here.')

const johto = (): boolean => getPlayRegion() === 'johto'
type AnyMove = FieldMoveName | JohtoMoveName

async function usable(d: SinnohMoveDeps, name: AnyMove): Promise<number | null> {
  if (johto()) {
    if (!hasJohtoBadge(await d.flags(), name as JohtoMoveName)) return null
  } else {
    const badge = MOVE_BADGE[name as FieldMoveName]
    if (badge >= 0 && !inUnys() /* aucun badge demandé à Unys */ && !(await d.flags()).includes(SINNOH_BADGE + badge)) return null
  }
  const slot = await d.partySlot((johto() ? JOHTO_MOVE : MOVE)[name as FieldMoveName & JohtoMoveName])
  return slot < 6 ? slot : null
}

// Johto : la fenêtre pose elle-même la question (les scripts communs de HeartGold ne sont pas encore joués en entier).
async function askJohto(d: SinnohMoveDeps, name: JohtoMoveName, look: string, question: string): Promise<boolean> {
  const slot = await usable(d, name)
  if (slot === null) {
    await d.say(look)
    return false
  }
  await d.say(question)
  if ((await d.choose([tr('Oui', 'Yes'), tr('Non', 'No')])) !== 0) return false
  await d.band(slot)
  return true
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
  if (johto()) return askJohto(d, 'surf', tr('L’eau est profonde.', 'The water is deep.'), tr('L’eau est profonde. Utiliser SURF ?', 'The water is deep. Use SURF?'))
  if ((await usable(d, 'surf')) === null) {
    await d.say(tr('L’eau est profonde.', 'The water is deep.'))
    return false
  }
  return run(d, 'surf')
}

export const askWaterfall = (d: SinnohMoveDeps): Promise<boolean> =>
  johto() ? askJohto(d, 'waterfall', tr('Un mur d’eau s’écrase avec un grondement.', 'A wall of water is crashing down.'), tr('C’est une grande cascade. Utiliser CASCADE ?', 'It’s a large waterfall. Use WATERFALL?')) : run(d, 'waterfall')
export const askClimb = (d: SinnohMoveDeps): Promise<boolean> =>
  johto() ? askJohto(d, 'rockclimb', tr('La paroi est très raide.', 'The wall is very steep.'), tr('La paroi est très raide. Utiliser ESCALADE ?', 'The wall is very steep. Use ROCK CLIMB?')) : run(d, 'rockclimb')
/** Johto : face à un tourbillon en Surf. */
export const askWhirlpool = (d: SinnohMoveDeps): Promise<boolean> =>
  askJohto(d, 'whirlpool', tr('Un énorme tourbillon barre la route.', 'A huge whirlpool blocks the way.'), tr('Un énorme tourbillon barre la route. Utiliser SIPHON ?', 'A huge whirlpool blocks the way. Use WHIRLPOOL?'))

/** Johto, devant un arbre : COUP D'BOULE. `sure` : lancé depuis l'équipe, sans question. */
export async function headbutt(d: SinnohMoveDeps, x: number, y: number, sure = false): Promise<void> {
  if (sure) {
    const slot = await usable(d, 'headbutt')
    if (slot === null) return d.say(nothing())
    await d.band(slot)
  } else if (!(await askJohto(d, 'headbutt', tr('Une créature pourrait secouer cet arbre.', 'A creature could shake this tree.'), tr('Cet arbre semble solide. Utiliser COUP D’BOULE ?', 'This tree looks sturdy. Use HEADBUTT?')))) return
  const here = d.here?.()
  const got = here ? await window.api.storyOp('johtoheadbutttree', [here.group, here.index, x, y]) : 0
  if (!got || !d.wild) return d.say(tr('Il ne s’est rien passé…', 'Nothing happened…'))
  await d.wild(got >> 8, got & 0xff)
}

/** Johto, Ruines d'Alpha : geste devant le mur d'une salle (« flash », « item:85 »...) -> script à jouer, ou null. */
export function ruinsAt(d: SinnohMoveDeps, gesture: string): number | null {
  const at = d.map()?.dsField?.[`ruins:${gesture}`]
  const scene = d.scene()
  if (!at || !scene) return null
  const tile = scene.getTile()
  return tile.x === 6 && tile.y === 3 && scene.getFacing() === 'up' ? at - ROM_BASE : null
}

/** Attaques proposées dans l'équipe. */
export const teamMoves = (): string[] => (johto() ? JOHTO_TEAM_MOVES : [...Object.keys(MOVE), ...(inUnys() ? ['dive'] : [])])

export async function fromTeam(d: SinnohMoveDeps, id: string): Promise<void> {
  if (!teamMoves().includes(id)) return d.say(nothing())
  const name = id as AnyMove
  if (name === 'fly') return fly(d)
  if (id === 'dive') {
    const tile = d.scene()?.getTile()
    const at = tile ? await unysDiveTeam(d.map()?.unysRuins, tile, await d.vars(), d.partySlot) : null
    return at === null ? d.say(nothing()) : void (await d.play(at - ROM_BASE))
  }
  const slot = await usable(d, name)
  if (slot === null) return d.say(tr('Il faut un nouveau badge pour utiliser cette capacité.', 'You need a new Badge to use this move.'))
  const scene = d.scene()
  if (!scene) return
  // Unys : sur les dalles des Ruines des Abysses, Flash et Force font bouger un mur
  const ruin = inUnys() ? unysRuinMove(d.map()?.unysRuins, name, scene.getTile(), await d.flags(), await d.vars(), slot) : null
  if (ruin) {
    await d.band(slot)
    for (const at of ruin) await d.play(at - ROM_BASE)
    return
  }
  if (name === 'flash') {
    const wall = ruinsAt(d, 'flash')
    if (wall !== null) {
      await d.band(slot)
      await d.play(wall)
      return
    }
    if (!scene.isDark() || isFlashOn()) return d.say(nothing())
    await d.band(slot)
    setFlash(true)
    if (inUnys()) {
      ;(await d.vars())[UNYS_FLASH] = 1
      await d.keep?.()
    }
    return
  }
  if (name === 'defog') {
    if (!d.map()?.weather) return d.say(nothing())
    ;(await d.vars())[0x8000] = slot
    await run(d, 'defog')
    return
  }
  if (name === 'strength') {
    if (!d.map()?.dsField?.strength) return d.say(nothing()) // Johto : se lance en appuyant sur A devant le rocher
    ;(await d.vars())[0x8000] = slot
    await run(d, 'strength')
    return
  }
  if (name === 'headbutt') {
    const tree = scene.headbuttAhead()
    return tree ? headbutt(d, tree.x, tree.y, true) : d.say(nothing())
  }
  // les autres agissent sur ce qui est devant : comme un appui sur A
  const look = OBSTACLE_LOOK[name as FieldMoveName]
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
  // Unys : le jeu refuse Vol tant qu'un partenaire suit
  if (inUnys() && (await d.flags()).includes(UNYS_PAIRED)) return d.say(nothing())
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
  await (d.flight ? d.flight(() => d.warp(to)) : d.warp(to))
}
