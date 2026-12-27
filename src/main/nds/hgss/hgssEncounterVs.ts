// HeartGold : images et tables des écrans « VS » (effets 12 à 33), lues dans la ROM du joueur.
import type { HgFace, HgLeagueEntry, HgVsTables } from '../../../shared/gen4Encounter/hg/leader'
import type { HgTables } from '../../../shared/gen4Encounter'
import { unpacked, type NdsRom } from '../ndsRom'
import { overlayCount, readOverlay } from '../ndsOverlay'
import { readNanr } from '../gen4/gen4BattleTrainers'
import { archive, canvas, cellImage, chars, cssColor, drawScreen, palette, readScreen } from '../gen4/gen4UiGfx'
import { burstLength, type EncounterArt, type Placed } from '../gen4/gen4Encounter'

// Fichiers de l'archive que le code nomme directement
const NAME_INK = 16
const VS = [59, 60, 61, 62] // palette, tuiles, poses, animation
const BAND = [48, 49, 50] // tuiles, poses, animation
const HERO = [207, 211] // garçon, fille
const BURSTS = [151, 152]

const effects = (rom: NdsRom): Buffer[] =>
  archive(rom, ['a/1/0/9'], 242, { 16: 'RLCN', 48: 'RGCN', 49: 'RECN', 50: 'RNAN', 59: 'RLCN', 151: ' APS', 152: ' APS' })

// ----- Tables du code -----

const FACE_SIZE = 20

/** Une fiche de 20 octets : arrivée à l'écran (entière), dresseur, classe, puis quatre fichiers qui se suivent. */
function readFace(b: Buffer, at: number): HgFace | null {
  const x = b.readUInt32LE(at)
  const first = b[at + 12]
  if (x & 0xfff || x >> 12 < 128 || x >> 12 > 256 || !first || [1, 2, 3].some((i) => b[at + 12 + i] !== first + i)) return null
  return { x: x >> 12, trainer: b.readUInt32LE(at + 4), face: [...b.subarray(at + 12, at + 16)], banner: [...b.subarray(at + 16, at + 19)] }
}

/** Les 16 Champions à la suite ; juste avant eux, le rival (20 octets) puis les cinq fiches de la Ligue (8 octets). */
function findTables(b: Buffer): Pick<HgVsTables, 'leaders' | 'rival' | 'league'> | null {
  for (let at = FACE_SIZE + 40; at + 16 * FACE_SIZE <= b.length; at += 4) {
    const leaders: HgFace[] = []
    for (let i = 0; i < 16; i++) {
      const one = readFace(b, at + i * FACE_SIZE)
      if (!one) break
      leaders.push(one)
    }
    if (leaders.length < 16) continue
    const rival = readFace(b, at - 40 - FACE_SIZE)
    const league = Array.from({ length: 5 }, (_, i): HgLeagueEntry => {
      const o = at - 40 + i * 8
      return { face: b.readUInt16LE(o), band: b[o + 2], shake: b[o + 3], trainer: b.readUInt16LE(o + 6) }
    })
    if (rival && league.every((e, i) => e.face === league[0].face + 4 * i && e.shake > 0)) return { leaders, rival, league }
  }
  return null
}

const tablesOf = new WeakMap<NdsRom, HgVsTables>()

export function vsTables(rom: NdsRom): HgTables {
  const known = tablesOf.get(rom)
  if (known) return known
  for (let i = 0; i < overlayCount(rom); i++) {
    const found = findTables(readOverlay(rom, i))
    if (!found) continue
    const a = effects(rom)
    const out: HgVsTables = {
      ...found,
      vsShake: readNanr(a[VS[3]])[0].frames.map(({ x, y }) => ({ x, y })),
      bandShift: readNanr(a[BAND[2]]).map((s) => s.frames.map((f) => f.x)),
      burst: burstLength(unpacked(a[BURSTS[0]]), 3)
    }
    tablesOf.set(rom, out)
    return out
  }
  throw new Error('tables des écrans VS absentes')
}

// ----- Images -----

export function vsArt(rom: NdsRom, effect: number, female: boolean): EncounterArt {
  const a = effects(rom)
  const t = vsTables(rom) as HgVsTables
  const sprite = (pal: number, tiles: number, cells: number, pose = 0): Placed => cellImage(a[cells], a[tiles], palette(a[pal]), pose)
  const images: Record<string, Placed> = { vs: sprite(VS[0], VS[1], VS[2], 0), vsLine: sprite(VS[0], VS[1], VS[2], 1) }
  const particles: Buffer[] = []
  if (effect <= 28) {
    const who = effect === 28 ? t.rival : t.leaders[effect - 12]
    const [pal, tiles, map] = who.banner
    const eightBits = unpacked(a[tiles]).readUInt32LE(28) === 4
    // la carte du bandeau est toujours peinte avec la première banque de sa palette
    const screen = drawScreen(canvas(256, 192), readScreen(a[map]), { chars: chars(a[tiles]), pal: palette(a[pal]), eightBits, bank: 0 })
    images.banner = { ...screen, x: 0, y: 0 }
    images.face = sprite(who.face[0], who.face[1], who.face[2])
  } else {
    const { face, band } = t.league[effect - 29]
    t.bandShift.forEach((poses, side) =>
      poses.forEach((_, i) => (images[`band${side * 12 + i}`] = sprite(band, BAND[0], BAND[1], side * t.bandShift[0].length + i))))
    images.face = sprite(face, face + 1, face + 2)
    const hero = HERO[female ? 1 : 0]
    images.hero = sprite(hero, hero + 1, hero + 2)
    for (const n of BURSTS) particles.push(Buffer.from(unpacked(a[n])))
  }
  const colors = palette(a[NAME_INK])
  return { images, particles, ink: [cssColor(colors, 1), cssColor(colors, 2)] }
}
