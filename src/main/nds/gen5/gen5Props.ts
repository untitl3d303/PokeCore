// Objets posés de 5e génération (maisons, arbres, portes) : un lot par décor, fiches + modèles, textures à part.
import { g3dBlocks } from '../../../shared/ds3d/g3d'
import { parseBmd, type BmdOptions, type DsModel } from '../../../shared/ds3d/mdl0'
import { parseTex0, type Tex0 } from '../../../shared/ds3d/tex0'
import { unpacked, type NdsRom } from '../ndsRom'
import type { Gen5Prop } from './gen5Land'

// [fiches et modèles, textures] : le lot n emploie les textures n
const OUTDOOR = ['a/2/2/5', 'a/1/7/4']
const INDOOR = ['a/2/2/6', 'a/1/7/5']
const NO_DOOR = 0xffff
const NO_ANIM = 0xffffffff
const MAX_ID = 0x200
const ANIM_HEADER = 16 // place de l'en-tête d'animations dans la fiche

export interface Gen5PropInfo {
  id: number
  type: number
  door: { id: number; x: number; y: number; z: number } | null
  control: number // 0 fixe, 1 ambiance, 2 commandée, 3 heure du jour
  ambient: number
  anims: Buffer[] // les cases remplies, dans l'ordre
}

export interface Gen5PropBundle {
  infos: Gen5PropInfo[]
  models: Buffer[] // BMD0
}

export interface Gen5PropSet {
  infos: Gen5PropInfo[]
  find(id: number): { index: number; fallback: boolean }
  model(index: number): DsModel // gardé
  /** Lecture neuve, non gardée : pour éclairer chaque pose à sa façon. */
  read(index: number, options?: Pick<BmdOptions, 'shade' | 'missing' | 'pose' | 'unit0'>): DsModel
  missing: Set<string> // textures introuvables des modèles déjà lus
}

export interface PlacedProp {
  set: Gen5PropSet
  index: number
  x: number
  y: number
  z: number
  rotation: number // radians
}

export function parseGen5PropBundle(b: Buffer): Gen5PropBundle {
  if (b.toString('latin1', 0, 2) !== 'AB' || b[2] & 1) throw new Error("lot d'objets illisible")
  const n = b[2] >> 1
  const at = Array.from({ length: 2 * n }, (_, i) => b.readUInt32LE(4 + i * 4))
  const infos = at.slice(0, n).map((o): Gen5PropInfo => {
    const s16 = (k: number): number => b.readInt16LE(o + k)
    const door = b.readUInt16LE(o + 4)
    const head = o + ANIM_HEADER
    const anims = [0, 1, 2, 3].flatMap((i) => {
      const off = b.readUInt32LE(head + 4 + i * 4)
      if (off === NO_ANIM) return []
      const start = head + off
      // fichier Nitro : sa taille est en position 8
      return [b.subarray(start, start + b.readUInt32LE(start + 8))]
    })
    return {
      id: b.readUInt16LE(o),
      type: b.readUInt16LE(o + 2),
      door: door === NO_DOOR ? null : { id: door, x: s16(6), y: s16(8), z: s16(10) },
      control: b[head],
      ambient: b[head + 2],
      anims
    }
  })
  const models = at.slice(n).map((o, i) => b.subarray(o, at[n + i + 1] ?? b.length))
  return { infos, models }
}

/** Règle du jeu : numéro absent -> l'objet de secours (0x15 dehors, 0x14 dedans), sinon le premier du lot. */
export function propFinder(infos: { id: number }[], outdoor: boolean): Gen5PropSet['find'] {
  // numéros en double (lots de dedans) : le dernier l'emporte, comme dans la table du jeu
  const byId = new Map(infos.map((p, i) => [p.id, i]))
  const other = byId.get(outdoor ? 0x15 : 0x14) ?? 0
  return (id) => {
    const index = byId.get(id < MAX_ID ? id : 0)
    return { index: index ?? other, fallback: index === undefined || id >= MAX_ID }
  }
}

function propTextures(b: Buffer): Tex0 {
  const block = g3dBlocks(b).get('TEX0')
  if (block === undefined) throw new Error("textures d'objets illisibles")
  return parseTex0(b, block)
}

const cache = new WeakMap<NdsRom, Map<string, Gen5PropSet>>()

export function readGen5PropSet(rom: NdsRom, set: number, outdoor: boolean): Gen5PropSet {
  const [bundles, textures] = outdoor ? OUTDOOR : INDOOR
  const all = rom.narc(bundles)
  const n = set < all.length ? set : 0 // comme le jeu : lot absent -> le premier
  let sets = cache.get(rom)
  if (!sets) cache.set(rom, (sets = new Map()))
  const key = `${bundles}:${n}`
  let out = sets.get(key)
  if (out) return out
  const { infos, models } = parseGen5PropBundle(unpacked(all[n]))
  const tex = propTextures(unpacked(rom.narc(textures)[n]))
  const kept = new Map<number, DsModel>()
  const missing = new Set<string>()
  const read: Gen5PropSet['read'] = (index, options) => {
    const lost = (t: string): void => {
      missing.add(t)
      options?.missing?.(t)
    }
    const m = models[index] && parseBmd(models[index], { textures: tex, shade: options?.shade, pose: options?.pose, unit0: options?.unit0, missing: lost })
    if (!m) throw new Error(`modèle d'objet illisible : lot ${n}, objet ${index}`)
    return m
  }
  out = {
    infos,
    missing,
    find: propFinder(infos, outdoor),
    read,
    model(index) {
      let m = kept.get(index)
      if (!m) kept.set(index, (m = read(index)))
      return m
    }
  }
  sets.set(key, out)
  return out
}

/**
 * Objets d'un terrain prêts à dessiner ; la porte d'un objet s'ajoute après lui, au même angle.
 * Son décalage n'est PAS tourné avec l'objet (règle du jeu).
 * Angle autour de l'axe vertical : x' = x cos a + z sin a, z' = -x sin a + z cos a (puis on ajoute la position).
 */
export function placeGen5Props(set: Gen5PropSet, props: Gen5Prop[]): PlacedProp[] {
  if (!set.infos.length) return []
  return props.flatMap((p) => {
    const { index } = set.find(p.id)
    const rotation = (p.rotation / 65536) * 2 * Math.PI
    const one: PlacedProp = { set, index, x: p.x, y: p.y, z: p.z, rotation }
    const door = set.infos[index].door
    if (!door) return [one]
    return [one, { set, index: set.find(door.id).index, x: p.x + door.x, y: p.y + door.y, z: p.z + door.z, rotation }]
  })
}
