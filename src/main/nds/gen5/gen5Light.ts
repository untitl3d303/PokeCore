// Lumières du terrain de 5e génération : un fichier par réglage, une fiche de 52 octets par moment de la journée.
// Même calcul qu'en 4e génération (`shadeVertex`), seul le rangement change. On garde le réglage du plein jour.
import type { Light } from '../gen4/gen4Light'
import type { NdsRom } from '../ndsRom'

const LIGHTS = 'a/0/6/0'
const SIZE = 52
const DAY = 2 // les fins sont comptées depuis un changement d'heure : la 1re autour du n° 2 (soir) couvre midi

type V3 = [number, number, number]
const rgb = (v: number): V3 => [v & 31, (v >> 5) & 31, (v >> 10) & 31]

export function parseGen5Lights(b: Buffer): Light[] {
  if (!b.length || b.length % SIZE) throw new Error(`lumières : ${b.length} octets, pas un multiple de ${SIZE}`)
  return Array.from({ length: b.length / SIZE }, (_, i): Light => {
    const o = i * SIZE
    const u16 = (k: number): number => b.readUInt16LE(o + k)
    return {
      end: u16(0),
      lights: [0, 1, 2, 3].map((n) => {
        if (!b[o + 4 + n]) return { color: [0, 0, 0], dir: [0, 0, 0] }
        const d = [0, 2, 4].map((k) => b.readInt16LE(o + 16 + n * 6 + k))
        const len = Math.hypot(...d) || 1
        return { color: rgb(u16(8 + n * 2)), dir: [d[0] / len, d[1] / len, d[2] / len] }
      }),
      diffuse: rgb(u16(40)),
      ambient: rgb(u16(42)),
      specular: rgb(u16(44)),
      emission: rgb(u16(46))
    }
  })
}

const cache = new WeakMap<NdsRom, Map<number, Light | null>>()

/** Lumière de plein jour d'un réglage ; null si le décor n'en désigne aucun. */
export function gen5DayLight(rom: NdsRom, id: number): Light | null {
  let m = cache.get(rom)
  if (!m) cache.set(rom, (m = new Map()))
  let l = m.get(id)
  if (l === undefined) {
    const b = rom.narc(LIGHTS)[id]
    const all = b?.length ? parseGen5Lights(b) : []
    m.set(id, (l = all.find((x) => x.end === DAY) ?? all[0] ?? null))
  }
  return l
}
