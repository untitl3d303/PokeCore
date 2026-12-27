// Lieux sombres de 5e génération : [zone, valeur] ; bit 0 : on n'y voit qu'autour de soi, et Flash agrandit le cercle.
import { parseBmd } from '../../../shared/ds3d/mdl0'
import { unpacked, type NdsRom } from '../ndsRom'

const TABLE = 'a/1/4/9' // archive d'un seul fichier
const SIZE = 4
const DARK = 1
const cache = new WeakMap<NdsRom, Set<number>>()

export function readGen5Dark(rom: NdsRom): Set<number> {
  let got = cache.get(rom)
  if (!got) {
    const b = unpacked(rom.narc(TABLE)[0])
    if (!b.length || b.length % SIZE) throw new Error(`lieux sombres : ${b.length} octets`)
    got = new Set(Array.from({ length: b.length / SIZE }, (_, i) => i * SIZE).filter((o) => b.readUInt16LE(o + 2) & DARK).map((o) => b.readUInt16LE(o)))
    cache.set(rom, got)
  }
  return got
}

const MASK = 'a/0/7/3' // le noir : un tube percé, posé devant la caméra
const SCALES = [10.625, 3] // grossissements écrits dans le code du jeu : éclairé par Flash, puis sans

/** Rayons du cercle visible, en pixels de la carte : [avec Flash, sans]. Le trou du modèle est lu dans la ROM. */
export function gen5DarkRadii(rom: NdsRom): number[] {
  const model = parseBmd(unpacked(rom.narc(MASK)[0]))
  let hole = Infinity
  for (const { pos } of model?.parts ?? []) for (let i = 0; i < pos.length; i += 3) hole = Math.min(hole, Math.hypot(pos[i], pos[i + 1]))
  if (!Number.isFinite(hole) || hole <= 0) throw new Error('masque des grottes illisible')
  return SCALES.map((s) => Math.round(hole * s))
}
