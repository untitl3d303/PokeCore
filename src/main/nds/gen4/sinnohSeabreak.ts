// Le chemin vers le Paradis Fleuri n'existe qu'une fois la stèle de la route 224 gravée : la ROM garde les
// terrains « chemin ouvert » de la route juste après les siens, sans qu'aucune carte ne les cite. On sert
// alors une ROM dont la matrice de la route vise ces terrains-là ; tout le reste (dessin, cases) suit.
import type { NdsRom } from '../ndsRom'
import { ARCHIVES, parseMatrix, readZoneHeaders } from './gen4Maps'

/** Sous-dossier du cache des images de cette version (le fil du décor le reconnaît). */
export const SEABREAK_DIR = 'seabreak'
const ZONE = 'R224'

const roms = new WeakMap<NdsRom, NdsRom>()

function patched(rom: NdsRom): Buffer[] {
  const files = rom.narc(ARCHIVES.matrix)
  const matrices = files.map((b) => parseMatrix(b))
  const zone = readZoneHeaders(rom).find((z) => z.name === ZONE)
  const m = zone && matrices[zone.matrix]
  if (!zone || !m?.zones) return files
  const own = m.lands.flatMap((land, i) => (m.zones![i] === zone.id ? [{ land, i }] : []))
  const used = new Set(matrices.flatMap((x) => x.lands))
  const shift = own.length
  if (!shift || own.some((c) => used.has(c.land + shift))) return files
  const out = Buffer.from(files[zone.matrix])
  const lands = out.length - m.lands.length * 2 // les terrains ferment le fichier
  for (const c of own) out.writeUInt16LE(c.land + shift, lands + c.i * 2)
  return files.map((b, i) => (i === zone.matrix ? out : b))
}

export function seabreakRom(rom: NdsRom): NdsRom {
  let r = roms.get(rom)
  if (!r) {
    let matrices: Buffer[] | null = null
    const narc = (path: string): Buffer[] => (path === ARCHIVES.matrix ? (matrices ??= patched(rom)) : rom.narc(path))
    roms.set(rom, (r = Object.assign(Object.create(rom) as NdsRom, { narc })))
  }
  return r
}

export const isSeabreakZone = (rom: NdsRom, zone: number): boolean => readZoneHeaders(rom)[zone]?.name === ZONE
