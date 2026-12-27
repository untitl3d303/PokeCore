// Cinématiques 3D de la ROM : la table des scènes est dans un module du code (27 fiches de cinq mots, la première
// vide : réglage, commandes, commandes de fin, modèles, nombre de modèles), les fichiers dans l'archive a/1/5/8.
import { DEMO_CMD, type DemoCmd, type DemoData } from '../../../shared/unysDemo'
import { unpacked, type NdsRom } from '../ndsRom'
import { readGen5Modules, type CodeModule } from './gen5Code'
import { readGen5FieldAir } from './gen5FieldAir'
import { readGen5Text } from './gen5Text'
import { unysDialogue } from './unysText'

const ARCHIVE = 'a/1/5/8'
const TEXTS = 'a/0/0/2'
const SCENE = 20
const COUNT = 27
const CMD = 40
const [BY_SEX, BY_PARAM, BY_SEASON] = [1, 2, 3]

export interface DemoWho {
  param: number
  girl: boolean
  season: number
  period: number // matin, jour, soir, nuit
}
export interface DemoTable {
  module: CodeModule
  at: number
}

const cache = new WeakMap<NdsRom, DemoTable>()

export function findDemoTable(rom: NdsRom): DemoTable {
  let got = cache.get(rom)
  if (got) return got
  const hits: DemoTable[] = []
  for (const module of readGen5Modules(rom).overlays) {
    const { data, base } = module
    const inside = (p: number): boolean => p >= base && p < base + data.length
    for (let o = 0; o + COUNT * SCENE <= data.length; o += 4) {
      if ([0, 4, 8, 12, 16].some((k) => data.readUInt32LE(o + k))) continue
      let n = 1
      for (; n < COUNT; n++) {
        const [setup, cmds, end, units, count] = [0, 4, 8, 12, 16].map((k) => data.readUInt32LE(o + n * SCENE + k))
        if (![setup, cmds, end, units].every(inside) || count < 1 || count > 16 || data.readUInt16LE(setup - base + 2) !== 0xffff) break
      }
      if (n === COUNT) hits.push({ module, at: o })
    }
  }
  if (hits.length !== 1) throw new Error(`cinématiques : ${hits.length} tables trouvées`)
  cache.set(rom, (got = hits[0]))
  return got
}

export const DEMO_COUNT = COUNT

/** Tout ce qu'il faut pour jouer la scène `id` ; null si elle n'existe pas. */
export function readGen5Demo(rom: NdsRom, id: number, who: DemoWho): DemoData | null {
  if (!Number.isInteger(id) || id <= 0 || id >= COUNT) return null
  const { module, at } = findDemoTable(rom)
  const { data, base } = module
  const u32 = (p: number): number => data.readUInt32LE(p - base)
  const u16 = (p: number): number => data.readUInt16LE(p - base)
  const [setup, cmds, endCmds, units, count] = [0, 4, 8, 12, 16].map((k) => data.readUInt32LE(at + id * SCENE + k))
  const files = rom.narc(ARCHIVE)
  const file = (n: number): Uint8Array => new Uint8Array(unpacked(files[n])) // copie : seule la scène part vers la fenêtre
  const byte = (o: number): number => data[setup - base + o]
  const flags = u16(setup + 6)
  const half = flags & 1

  const pickUnit = (i: number): { model: Uint8Array; anims: Uint8Array[] } => {
    const unit = units + i * 8
    const [variants, many, type] = [u32(unit), u16(unit + 4), u16(unit + 6)]
    let v = type === BY_SEX ? Number(who.girl) : type === BY_PARAM ? who.param : type === BY_SEASON ? who.season : 0
    if (v >= many) v = 0
    const [list, periods] = [u32(variants + v * 8), u32(variants + v * 8 + 4)]
    const set = list + (periods > 1 && who.period < periods ? who.period : 0) * 8
    const [ids, n] = [u32(set), u32(set + 4)]
    const all = Array.from({ length: n }, (_, k) => file(u16(ids + k * 2)))
    return { model: all[0], anims: all.slice(1) }
  }

  const commands = (from: number): DemoCmd[] => {
    const out: DemoCmd[] = []
    for (let p = from; out.length < 200 && u32(p) !== DEMO_CMD.end; p += CMD) {
      const params = Array.from({ length: 8 }, (_, k) => data.readInt32LE(p - base + 8 + k * 4))
      const cmd: DemoCmd = { type: u32(p), frame: data.readInt32LE(p - base + 4), params }
      if (cmd.type === DEMO_CMD.message) {
        const line = readGen5Text(rom.narc(TEXTS)[params[0]])[params[1] + params[2] * who.param]
        if (line) cmd.text = unysDialogue(line)
      }
      out.push(cmd)
    }
    return out
  }

  const air = readGen5FieldAir(rom, u16(setup + 4), who.season as 0, [], false)
  return {
    camera: file(u16(setup)),
    units: Array.from({ length: count }, (_, i) => pickUnit(i)),
    cmds: commands(cmds),
    endCmds: commands(endCmds),
    fps: half ? 30 : 60,
    fovy: data.readInt32LE(setup - base + 12) / 4096,
    near: data.readInt32LE(setup - base + 20) / 4096,
    far: data.readInt32LE(setup - base + 24) / 4096,
    clear: u16(setup + 40),
    fadeIn: { white: !!byte(78), frames: byte(79) },
    fadeOut: { white: !!byte(80), frames: byte(81) },
    light: lightAt(air.lights, air.hours, who.period)
  }
}

/** Les quatre lumières de la fiche de la période du jour. */
function lightAt(b: Uint8Array, hours: number[], period: number): DemoData['light'] {
  const v = Buffer.from(b.buffer, b.byteOffset, b.byteLength)
  const count = Math.floor(v.length / 52)
  if (!count) return null
  const second = ((hours[period] ?? 12) + 1) * 3600
  let i = 0
  for (let k = 0, prev = 0; k < count; k++) {
    const end = (hours[v.readUInt16LE(k * 52)] ?? 0) * 3600 + v.readInt16LE(k * 52 + 2) * 60
    if (prev <= second && end > second) {
      i = k
      break
    }
    prev = end
  }
  const o = i * 52
  return {
    lights: [0, 1, 2, 3].map((n) => {
      const c = v.readUInt16LE(o + 8 + n * 2)
      const d = [0, 2, 4].map((k) => v.readInt16LE(o + 16 + n * 6 + k))
      const len = Math.hypot(...d) || 1
      return v[o + 4 + n] ? { color: [c & 31, (c >> 5) & 31, (c >> 10) & 31], dir: d.map((x) => x / len) } : { color: [0, 0, 0], dir: [0, 0, 0] }
    })
  }
}
