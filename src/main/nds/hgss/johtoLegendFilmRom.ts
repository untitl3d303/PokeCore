// HeartGold : ce que le film de Ho-Oh et de Lugia lit dans la ROM. Archives a/2/4/3 (Ho-Oh) et a/2/4/4 (Lugia) ;
// tables des modèles et caméras trouvées par leur forme dans les modules de code ; lumière de la zone à cette heure.
import { HOOH, LUGIA, type FilmCamera, type FilmLight, type FilmModel, type FilmPhase, type LegendFilmData } from '../../../shared/johtoLegendFilm'
import { parseLights } from '../gen4/gen4Light'
import { ARCHIVES, readZoneHeaders } from '../gen4/gen4Maps'
import { lzDecompress } from '../lz'
import type { NdsRom } from '../ndsRom'
import { overlayCount, readOverlay } from '../ndsOverlay'

const ARCHIVE = ['a/2/4/3', 'a/2/4/4']
const ZONE = ['D17R0110', 'D40R0107'] // toit de la Tour Carillon, fond des Tourb'Îles
// même choix que gen4Daylight : l'octet 7 du réglage de décor désigne le fichier de lumière
const LIGHT_FILES = ['data/area01light.txt', 'data/area00light.txt', 'data/dun20_01light.txt']
const RECORD = 12
const CAMERA = 40
const VARIANTS = 3 // jour, soir, nuit

/** Une ligne de table : modèle, quatre animations qui le suivent dans l'archive (0xFF : aucune), réglage. */
function record(b: Buffer, o: number, model: number, anims: number, global: number): FilmModel | null {
  if (o < 0 || o + RECORD > b.length || b.readUInt32LE(o) !== model || b.readUInt32LE(o + 8) !== global) return null
  const ids: number[] = []
  for (let i = 0; i < 4; i++) {
    if (b[o + 4 + i] !== (i < anims ? model + 1 + i : 0xff)) return null
    if (i < anims) ids.push(model + 1 + i)
  }
  return { model, anims: ids, global: !!global }
}

export function filmCamera(b: Buffer, o: number): FilmCamera | null {
  if (o < 0 || o + CAMERA > b.length) return null
  if (b.readUInt32LE(o + 8) !== 0 || b[o + 12] !== 0 || b.readUInt32LE(o + 16) !== 0) return null
  const fx = (at: number): number => b.readInt32LE(o + at) / 4096
  const deg = (v: number): number => (v * 360) / 65536
  const c: FilmCamera = {
    distance: fx(0),
    pitch: deg(b.readInt16LE(o + 4)),
    yaw: deg(b.readUInt16LE(o + 6)),
    half: deg(b.readUInt16LE(o + 14)),
    target: [fx(20), fx(24), fx(28)],
    near: fx(32),
    far: fx(36)
  }
  return c.distance > 0 && c.near > 0 && c.far > c.near && c.half > 0 && c.half < 60 ? c : null
}

/** Ho-Oh : trois variantes en vol (4 animations), précédées des trois du plan final (3), suivies des deux caméras. */
export function findHoohTables(b: Buffer): FilmPhase[][] | null {
  for (let o = VARIANTS * RECORD; o + VARIANTS * RECORD + 2 * CAMERA <= b.length; o += 4) {
    const flying = [0, 1, 2].map((v) => record(b, o + v * RECORD, v * 5, 4, 0))
    if (flying.some((m) => !m)) continue
    const last = [0, 1, 2].map((v) => record(b, o - VARIANTS * RECORD + v * RECORD, VARIANTS * 5 + v * 4, 3, 0))
    const first = filmCamera(b, o + VARIANTS * RECORD)
    const second = filmCamera(b, o + VARIANTS * RECORD + CAMERA)
    if (last.some((m) => !m) || !first || !second) continue
    return [0, 1, 2].map((v) => [{ models: [flying[v]!], camera: first }, { models: [last[v]!], camera: second }])
  }
  return null
}

/** Lugia : le décor (4 animations) et ses pieds (1 animation, matières du fichier de lumière), puis la caméra. */
export function findLugiaTables(b: Buffer): FilmPhase | null {
  for (let o = 0; o + 2 * RECORD + CAMERA <= b.length; o += 4) {
    const sea = record(b, o, 0, 4, 0)
    const lugia = sea && record(b, o + RECORD, 5, 1, 1)
    const camera = lugia && filmCamera(b, o + 2 * RECORD)
    if (sea && lugia && camera) return { models: [sea, lugia], camera }
  }
  return null
}

function search<T>(rom: NdsRom, find: (b: Buffer) => T | null): T | null {
  for (let i = 0; i < overlayCount(rom); i++) {
    const got = find(readOverlay(rom, i))
    if (got) return got
  }
  return null
}

/** La lumière de la zone à l'heure donnée (la ROM compte en unités de deux secondes). */
function filmLight(rom: NdsRom, scene: number, now: Date): FilmLight | null {
  const zone = readZoneHeaders(rom).find((z) => z.name === ZONE[scene])
  const area = zone && rom.narc(ARCHIVES.area)[zone.area]
  const file = area && rom.file(LIGHT_FILES[area[7]] ?? LIGHT_FILES[1])
  if (!file) return null
  const all = parseLights(file.toString('latin1'))
  const half = (now.getHours() * 3600 + now.getMinutes() * 60) / 2
  const l = all.find((x) => x.end > half) ?? all[0]
  return l ? { lights: l.lights, diffuse: l.diffuse, ambient: l.ambient, emission: l.emission } : null
}

/** Variante de Ho-Oh selon l'heure : matin et jour, soir (17 h à 20 h), nuit. Supposé. */
export const filmVariant = (hour: number): number => (hour >= 4 && hour < 17 ? 0 : hour >= 17 && hour < 20 ? 1 : 2)

export function legendFilmData(rom: NdsRom, scene: number, now: Date): LegendFilmData | null {
  if (scene !== HOOH && scene !== LUGIA) return null
  let phases: FilmPhase[] | null = null
  if (scene === HOOH) phases = search(rom, findHoohTables)?.[filmVariant(now.getHours())] ?? null
  else {
    const found = search(rom, findLugiaTables)
    phases = found ? [found] : null
  }
  if (!phases) return null
  const archive = rom.narc(ARCHIVE[scene])
  const files: LegendFilmData['files'] = {}
  for (const phase of phases) {
    for (const m of phase.models) {
      for (const id of [m.model, ...m.anims]) {
        const f = archive[id]
        if (!f) return null
        files[id] = new Uint8Array(f[0] === 0x10 || f[0] === 0x11 ? lzDecompress(f) : f)
      }
    }
  }
  return { scene, phases, files, light: filmLight(rom, scene, now) }
}
