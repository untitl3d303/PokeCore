// Début d'un combat DS : choix de la transition, ses images, et l'ordre des temps avec leurs durées
// (en images d'écran, 60 par seconde). Données seulement : un lecteur d'animation les joue.
import type { NdsRom } from '../ndsRom'
import { unpacked } from '../ndsRom'
import { archive, canvas, cellImage, chars, drawScreen, palette, readScreen, type Img } from './gen4UiGfx'

// ----- Choix -----

export type Transition =
  | { kind: 'local'; trainer: boolean; place: 'herbe' | 'eau' | 'grotte'; stronger: boolean }
  | { kind: 'champion'; index: number }
  | { kind: 'conseil'; index: number }
  | { kind: 'maitre' }
  | { kind: 'galaxie'; boss: boolean }
  | { kind: 'mythe' }
  | { kind: 'legende' }
  | { kind: 'double' }
  | { kind: 'zone-combat' }

export interface TransitionQuery {
  /** Classe du dresseur adverse ; absent pour un combat sauvage. */
  trainerClass?: number
  /** Numéro national de la créature sauvage. */
  species?: number
  double?: boolean
  /** Plateforme du combat (gen4BattleScene). */
  ground: number
  ownLevel: number
  foeLevel: number
}

const LEADERS = [62, 74, 75, 76, 77, 78, 64, 79]
const ELITE = [65, 66, 67, 68]
const CHAMPION = 69
const GALACTIC_GRUNTS = [73, 89]
const GALACTIC_BOSSES = [72, 86, 87, 88]
const BRAINS = [97, 99, 100, 101, 102]
const LEGENDS = [480, 482, 483, 484, 493]
const MYTHS = [492, 487, 377, 378, 379, 486, 485, 491, 479]
const WATER_GROUND = 7
const CAVE_GROUND = 5

export function transitionFor(q: TransitionQuery): Transition {
  const local = (trainer: boolean): Transition => ({
    kind: 'local',
    trainer,
    place: q.ground === WATER_GROUND ? 'eau' : q.ground === CAVE_GROUND ? 'grotte' : 'herbe',
    stronger: q.foeLevel > q.ownLevel
  })
  const c = q.trainerClass
  if (c === undefined) {
    // Créhelf, Créfadet, Cresselia et les oiseaux de Kanto gardent la transition du lieu.
    if (LEGENDS.includes(q.species ?? 0)) return { kind: 'legende' }
    if (MYTHS.includes(q.species ?? 0)) return { kind: 'mythe' }
    return q.double ? { kind: 'double' } : local(false)
  }
  if (GALACTIC_GRUNTS.includes(c)) return { kind: 'galaxie', boss: false }
  if (GALACTIC_BOSSES.includes(c)) return { kind: 'galaxie', boss: true }
  if (BRAINS.includes(c)) return { kind: 'zone-combat' }
  if (q.double) return { kind: 'double' }
  if (LEADERS.includes(c)) return { kind: 'champion', index: LEADERS.indexOf(c) }
  if (ELITE.includes(c)) return { kind: 'conseil', index: ELITE.indexOf(c) }
  if (c === CHAMPION) return { kind: 'maitre' }
  return local(true)
}

// ----- Images -----

export type Placed = Img & { x: number; y: number }
export interface TransitionImages {
  /** Bandeau derrière le portrait (256 x 192, transparent ailleurs). */
  banner?: Img
  /** Portrait de l'adversaire ; (x, y) = coin par rapport au point de pose. */
  face?: Placed
  /** Portrait du héros (Conseil 4 et Maître). */
  hero?: Placed
  /** Sigle « VS ». */
  vs?: Placed
  /** Sigle de la Team Galaxie. */
  logo?: Placed
}

const arc = (rom: NdsRom): Buffer[] => archive(rom, ['field_encounteffect.narc'], 155, { 15: 'RLCN', 17: 'RCSN', 52: 'RGCN' })

/** Image posée par sprite : palette, morceaux, découpage (numéros de fichiers). */
const sprite = (a: Buffer[], pal: number, tiles: number, cells: number): Placed =>
  cellImage(a[cells], a[tiles], palette(a[pal]))

function banner(a: Buffer[], pal: number, tiles: number, map: number): Img {
  const colors = palette(a[pal])
  // La palette du bandeau est chargée à une autre banque que celle notée dans la carte : on force la sienne.
  const bits8 = unpacked(a[tiles]).readUInt32LE(28) === 4
  const paint = { chars: chars(a[tiles]), pal: colors, eightBits: bits8, bank: colors.length >= 16 * 4 * 16 ? undefined : 0 }
  return drawScreen(canvas(256, 192), readScreen(a[map]), paint)
}

const mugshot = (a: Buffer[], first: number): Placed => sprite(a, first, first + 1, first + 2)

export function transitionImages(rom: NdsRom, t: Transition, female = false): TransitionImages {
  if (t.kind !== 'champion' && t.kind !== 'conseil' && t.kind !== 'maitre' && t.kind !== 'galaxie') return {}
  const a = arc(rom)
  if (t.kind === 'galaxie') return { logo: sprite(a, 1, 8, 10) }
  const vs = sprite(a, 51, 52, 53)
  if (t.kind === 'champion')
    return { banner: banner(a, 15 + t.index * 3, 16 + t.index * 3, 17 + t.index * 3), face: mugshot(a, 55 + t.index * 4), vs }
  const i = t.kind === 'maitre' ? 4 : t.index
  return {
    banner: sprite(a, i === 0 ? 39 : 42 + i, 40, 41),
    face: mugshot(a, 87 + i * 4),
    hero: mugshot(a, female ? 151 : 147),
    vs
  }
}

// ----- Temps -----

export interface Step {
  op: string
  /** Durée en images d'écran ; 0 = attend la fin du message ou de l'animation. */
  frames: number
  side?: 'player' | 'enemy'
  /** Mouvement : abscisses de départ et d'arrivée, ordonnée. */
  from?: number
  to?: number
  y?: number
}

const step = (op: string, frames: number, more: Partial<Step> = {}): Step => ({ op, frames, ...more })
const move = (op: string, side: 'player' | 'enemy' | undefined, from: number, to: number, y: number, frames: number): Step => ({ op, frames, side, from, to, y })

/** Déroulé de la transition, avant que le décor du combat apparaisse. */
export function transitionSteps(t: Transition): Step[] {
  if (t.kind === 'champion')
    return [
      step('eclair-blanc', 12),
      step('bandeau-ouvre', 12),
      step('pause', 10),
      move('vs', undefined, 72, 72, 74, 15), // quatre copies à 3 images d'écart, échelle 2 -> 1 en 6 images
      move('portrait-noir-entre', 'enemy', 272, 214, 66, 4),
      step('pause', 10),
      step('blanchit', 3),
      step('portrait-en-couleurs-et-nom', 1),
      step('deblanchit', 3),
      step('pause', 26),
      step('fondu-blanc', 15)
    ]
  if (t.kind === 'conseil' || t.kind === 'maitre')
    return [
      step('eclair-blanc', 12),
      step('pause', 8),
      move('portrait-entre', 'player', -128, 56, 92, 6),
      move('portrait-entre', 'enemy', 384, 200, 92, 6),
      move('vs', undefined, 128, 128, 96, 15),
      step('blanchit', 3),
      step('deblanchit', 6),
      step(t.kind === 'maitre' ? 'gros-plan-visages-court' : 'gros-plan-visages', t.kind === 'maitre' ? 9 : 32),
      step('fondu-blanc', 15)
    ]
  const flashes = step('eclairs', 24) // deux éclairs : blanc puis noir
  if (t.kind === 'galaxie') return [flashes, step('sigle-galaxie-grossit', 40), step(t.boss ? 'damier-se-referme' : 'ecran-se-coupe', 30), step('fondu-noir', 8)]
  if (t.kind === 'mythe' || t.kind === 'legende') return [flashes, step(t.kind === 'legende' ? 'tourbillon-de-particules' : 'ondes', 60), step('fondu-noir', 16)]
  if (t.kind === 'double' || t.kind === 'zone-combat') return [flashes, step('bandes-croisees', 30), step('fondu-noir', 8)]
  const effect = t.place === 'eau' ? 'vagues' : t.place === 'grotte' ? 'zoom-et-fondu' : 'tranches-horizontales'
  return [flashes, step(t.trainer ? 'balls-traversent' : effect, t.trainer ? 30 : 24), step(t.stronger ? 'camera-recule' : 'camera-avance', 16), step('fondu-noir', 8)]
}

const SLIDE = 34 // 272 pixels à 8 par image

export interface IntroQuery {
  trainer: boolean
  double?: boolean
}

/** Déroulé du combat depuis le premier décor jusqu'au menu. */
export function introSteps(q: IntroQuery): Step[] {
  const arrive: Step[] = [
    step('noir-s-ouvre', 28),
    step('fond-defile', 33, { from: -132, to: 0 }),
    move('plateforme-glisse', 'enemy', -80, 192, 88, SLIDE),
    move('plateforme-glisse', 'player', 336, 64, 136, SLIDE),
    step('dresseurs-ou-creature-glissent-avec-les-plateformes', SLIDE)
  ]
  const send = (side: 'player' | 'enemy', trainer: boolean, wait: number): Step[] => [
    step('message-envoi', 0, { side }),
    ...(side === 'player'
      ? [step('dos-lance', 0, { side }), move('dresseur-sort', side, q.double ? 40 : 64, -40, 112, 21)]
      : trainer
        ? [move('dresseur-sort', side, 192, 296, 50, 21)]
        : []),
    step('ball-lancee', 0, { side }),
    step('creature-sort-de-la-ball', wait, { side }), // échelle 0 -> 1, teinte de la Ball, puis cri
    step('cadre-pv-entre', 0, { side })
  ]
  if (!q.trainer)
    return [...arrive, step('creature-s-eclaire-crie-s-anime', 0, { side: 'enemy' }), step('pause', 122), step('cadre-pv-entre', 0, { side: 'enemy' }), step('message-sauvage', 0), step('pause', 30), ...send('player', false, 96)]
  return [
    ...arrive,
    step('dresseur-adverse-s-anime', 0, { side: 'enemy' }),
    step('pause', 96),
    step('rangee-de-balls', 0, { side: 'enemy' }),
    step('rangee-de-balls', 0, { side: 'player' }),
    step('message-defi', 0),
    step('pause', 30),
    ...send('enemy', true, 112),
    ...send('player', true, 96)
  ]
}

/** Point où la Ball quitte la main, par rapport au point de pose du dresseur de dos, à la 4e pose du lancer. */
export const BALL_HAND = { pose: 3, x: 50, y: -12 } as const
