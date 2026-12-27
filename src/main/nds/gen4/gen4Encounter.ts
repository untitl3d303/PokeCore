// Images, particules et tables des entrées en combat de Platine, lues dans la ROM du joueur.
import { ParticleSystem } from '../../../shared/dsEffect/particles'
import { parseSpa } from '../../../shared/dsEffect/spa'
import { encounterFrames, type EffectId, type EncounterTables } from '../../../shared/gen4Encounter'
import { unpacked, type NdsRom } from '../ndsRom'
import { overlayCount, readOverlay } from '../ndsOverlay'
import { archive, canvas, cellImage, chars, drawScreen, palette, readScreen, cssColor, type Img } from './gen4UiGfx'
import type { Transition } from './gen4BattleIntro'

// ----- Tables du code -----

/** Images de jeu jusqu'à la disparition du dernier émetteur. */
export function burstLength(spa: Uint8Array, emitters: number): number {
  const system = new ParticleSystem(parseSpa(spa), 0)
  for (let i = 0; i < emitters && i < system.spa.resources.length; i++) system.createEmitter(i, [0, 0, 0])
  let frames = 0
  while (system.emitters.length && frames < 600) (system.update(), frames++)
  return frames
}

const s32 = (b: Buffer, at: number): number => b.readInt32LE(at) / 4096

/** 16 positions de caméra de 12 octets qui partagent la distance normale du terrain. */
function findCamera(b: Buffer): EncounterTables['camera'] | null {
  for (let at = 0; at + 192 <= b.length; at += 4) {
    let i = 0
    while (i < 16 && b.readUInt32LE(at + i * 12) === 0x29aec1) i++
    if (i < 16) continue
    return Array.from({ length: 16 }, (_, k) => {
      const o = at + k * 12
      return { pitch: (0x10000 - b.readUInt16LE(o + 4)) & 0xffff, yaw: b.readUInt16LE(o + 6), fov: b.readUInt16LE(o + 8), delay: b.readUInt16LE(o + 10) }
    })
  }
  return null
}

/** Six lignes de 8 mots : toutes les Balls finissent au milieu de l'écran (128, 100). */
function findBalls(b: Buffer): EncounterTables['balls'] | null {
  for (let at = 0; at + 192 <= b.length; at += 4) {
    let i = 0
    while (i < 6 && b.readInt32LE(at + i * 32 + 4) === 128 * 4096 && b.readInt32LE(at + i * 32 + 16) === 100 * 4096) i++
    if (i < 6) continue
    return Array.from({ length: 6 }, (_, k) => {
      const o = at + k * 32
      return { x: s32(b, o), endX: s32(b, o + 4), vx: s32(b, o + 8), y: s32(b, o + 12), endY: s32(b, o + 16), vy: s32(b, o + 20), delay: b.readInt32LE(o + 24), rot: b.readInt32LE(o + 28) }
    })
  }
  return null
}

/** Huit secteurs (angle de départ, angle d'arrivée) qui couvrent un demi-tour, deux par quart. */
function findFan(b: Buffer): { fan: EncounterTables['fan']; at: number } | null {
  for (let at = 0; at + 32 <= b.length; at += 2) {
    const u = (i: number): number => b.readUInt16LE(at + i * 2)
    if (u(0) !== 0 || u(2) !== 45 || u(4) !== 45 || u(6) !== 90 || u(14) !== 180 || u(3) !== u(1) - 1 || u(7) !== u(5) - 1) continue
    return { fan: Array.from({ length: 8 }, (_, k): [number, number] => [u(k * 2), u(k * 2 + 1)]), at }
  }
  return null
}

/** L'ordre des colonnes (les huit nombres de 0 à 7, en commençant par 0) rangé juste avant les secteurs. */
function findColumns(b: Buffer, fanAt: number): number[] | null {
  for (let at = fanAt - 8; at >= Math.max(0, fanAt - 256); at--) {
    const bytes = [...b.subarray(at, at + 8)]
    if (bytes[0] === 0 && [...bytes].sort((x, y) => x - y).every((v, i) => v === i) && bytes.some((v, i) => v !== i)) return bytes
  }
  return null
}

const tablesOf = new WeakMap<NdsRom, EncounterTables>()

export function encounterTables(rom: NdsRom): EncounterTables {
  const known = tablesOf.get(rom)
  if (known) return known
  for (let i = 0; i < overlayCount(rom); i++) {
    const b = readOverlay(rom, i)
    const camera = findCamera(b)
    const balls = camera && findBalls(b)
    const fan = balls && findFan(b)
    const columns = fan && findColumns(b, fan.at)
    if (!camera || !balls || !fan || !columns) continue
    const first = archive(rom, ['field_encounteffect.narc'], 155, { 107: ' APS' })[107]
    const out = { camera, balls, fan: fan.fan, columns, burst: burstLength(unpacked(first), 3) }
    tablesOf.set(rom, out)
    return out
  }
  throw new Error('tables des entrées en combat absentes')
}

// ----- Effet et images -----

export function effectOf(t: Transition): EffectId {
  if (t.kind === 'local') return `${t.trainer ? 'd-' : ''}${t.place}-${t.stronger ? 'haut' : 'bas'}`
  if (t.kind === 'galaxie') return t.boss ? 'galaxie-chef' : 'galaxie-sbire'
  return t.kind === 'zone-combat' ? 'zone' : t.kind
}

export type Placed = Img & { x: number; y: number }

export interface EncounterArt {
  images: Record<string, Placed>
  /** Archives de particules (Ligue). */
  particles: Buffer[]
  /** Encre et ombre du nom. */
  ink: [string, string] | null
}

export function encounterArt(rom: NdsRom, t: Transition, female = false): EncounterArt {
  const a = archive(rom, ['field_encounteffect.narc'], 155, { 15: 'RLCN', 17: 'RCSN', 52: 'RGCN' })
  const id = effectOf(t)
  const images: Record<string, Placed> = {}
  const sprite = (pal: number, tiles: number, cells: number, pose = 0): Placed => cellImage(a[cells], a[tiles], palette(a[pal]), pose)
  const small = (): void => void (images.small = sprite(0, 2, 4))
  const big = (): void => {
    for (const [name, pose] of [['ball', 0], ['ballTop', 1], ['ballBottom', 2]] as const) images[name] = sprite(0, 5, 7, pose)
  }
  const vs = (): void => {
    images.vs = sprite(51, 52, 53, 0)
    images.vsLine = sprite(51, 52, 53, 1)
  }
  if (['d-herbe-bas', 'd-eau-bas', 'zone'].includes(id)) big()
  if (['d-herbe-haut', 'd-eau-haut', 'd-grotte-bas', 'd-grotte-haut', 'double', 'galaxie-sbire'].includes(id)) small()
  if (id === 'galaxie-chef') images.logo = sprite(1, 8, 10)
  let ink: [string, string] | null = null
  const particles: Buffer[] = []
  if (t.kind === 'champion' || t.kind === 'conseil' || t.kind === 'maitre') {
    vs()
    const colors = palette(a[11])
    ink = [cssColor(colors, 1), cssColor(colors, 2)]
  }
  if (t.kind === 'champion') {
    const [pal, tiles, map] = [15, 16, 17].map((n) => n + t.index * 3)
    const colors = palette(a[pal])
    // la palette du bandeau est chargée à une autre banque que celle notée dans la carte : on force la sienne
    const bank = colors.length >= 16 * 4 * 16 ? undefined : 0
    const eightBits = unpacked(a[tiles]).readUInt32LE(28) === 4
    images.banner = { ...drawScreen(canvas(256, 192), readScreen(a[map]), { chars: chars(a[tiles]), pal: colors, eightBits, bank }), x: 0, y: 0 }
    images.face = sprite(55 + t.index * 4, 56 + t.index * 4, 57 + t.index * 4)
  }
  if (t.kind === 'conseil' || t.kind === 'maitre') {
    const i = t.kind === 'maitre' ? 4 : t.index
    for (let pose = 0; pose < 23; pose++) images[`band${pose}`] = sprite(i === 0 ? 39 : 42 + i, 40, 41, pose)
    images.face = sprite(87 + i * 4, 88 + i * 4, 89 + i * 4)
    images.hero = female ? sprite(151, 152, 153) : sprite(147, 148, 149)
    for (const n of [107, 108]) particles.push(Buffer.from(unpacked(a[n])))
  }
  return { images, particles, ink }
}

/** Durée d'un effet en images de jeu (essais). */
export const encounterLength = (rom: NdsRom, t: Transition): number => encounterFrames({ id: effectOf(t), tables: encounterTables(rom) }).length
