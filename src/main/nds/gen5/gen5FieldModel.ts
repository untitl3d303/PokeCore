// Un modèle du décor d'Unys rangé pour la carte graphique (shared/ds3d/fieldPack) : sommets triés en passages, textures
// citées par leur empreinte, animations de matériaux (défilement, images, heure) et poses toutes faites des articulés.
import { createHash } from 'crypto'
import { parseAnim, type ModelAnim } from '../../../shared/ds3d/anim'
import { ANIM_SLOTS, type FieldAnim, type FieldPoses, type FieldTrack } from '../../../shared/ds3d/fieldAnim'
import { AT_COLOR, AT_EXTRA, AT_TEX, AT_UV, EXTRA_FOG, EXTRA_LIT, FIELD_STRIDE, fieldFlags, type FieldModel, type FieldTexture } from '../../../shared/ds3d/fieldPack'
import type { DsMeshPart, DsModel, DsTextureImage } from '../../../shared/ds3d/mdl0'
import { isTranslucent } from '../gen4/gen4Raster'
import { gen5Hourly, gen5Motions, propRef, type Motion, type PropRef } from './gen5Anim'
import { everShown, gen5Fade, type Fade } from './gen5FieldFade'
import { gen5DayLight } from './gen5Light'
import { readGen5PropSet } from './gen5Props'
import { sceneShade, turned, type Gen5Instance, type Gen5Scene } from './gen5Scene'

const LOOPING = 1 // contrôles d'un objet : ambiance, commandé, selon l'heure
const COMMANDED = 2
const BY_HOUR = 3
const DOOR_POSES = 12
const LOOP_POSES = 32

const hash = (...parts: (Uint8Array | string)[]): string => {
  const h = createHash('sha1')
  for (const p of parts) h.update(p)
  return h.digest('base64url').slice(0, 16)
}
const bytes = (a: Uint8Array): Uint8Array => new Uint8Array(a.buffer, a.byteOffset, a.byteLength)

export interface FieldStore {
  models: Map<string, FieldModel>
  textures: Map<string, FieldTexture>
  packed: WeakMap<DsModel, string>
  images: WeakMap<DsTextureImage, string>
  motions?: ReturnType<typeof gen5Motions>
}
export const newFieldStore = (): FieldStore => ({ models: new Map(), textures: new Map(), packed: new WeakMap(), images: new WeakMap() })

function textureId(store: FieldStore, t: DsTextureImage): string {
  let id = store.images.get(t)
  if (id) return id
  id = hash(`${t.w}x${t.h}`, bytes(t.rgba))
  store.images.set(t, id)
  if (!store.textures.has(id)) store.textures.set(id, { id, w: t.w, h: t.h, rgba: new Uint8Array(t.rgba) })
  return id
}

const full = (t: DsTextureImage): boolean => {
  for (let i = 3; i < t.rgba.length; i += 4) if (t.rgba[i] === 255) return true
  return false
}

/** Une piste en texels, avec ses images ; null si une image n'a pas la taille de la texture qu'elle remplace. */
function track(store: FieldStore, m: Motion, t: DsTextureImage): FieldTrack | null {
  const uv: number[] = []
  for (const f of m.times) {
    const [su, sv, du, dv] = m.uv?.(f) ?? [1, 1, 0, 0]
    // l'échelle part du bas de la texture, comme à plat
    uv.push(su, sv, du * t.w, m.uv ? (dv + 1 - sv) * t.h : 0)
  }
  if (!m.texture) return { period: m.period, times: m.times, uv, textures: null }
  const images = m.times.map((f) => m.texture!(f))
  if (images.some((i) => i.w !== t.w || i.h !== t.h)) return null
  return { period: m.period, times: m.times, uv, textures: images.map((i) => textureId(store, i)) }
}

interface Jointed {
  models: DsModel[] // une par pose
  frames: number
  door: boolean
}

/** Objet articulé : en boucle (ambiance) ou porte commandée par le jeu. */
function jointed(scene: Gen5Scene, ref: PropRef, model: DsModel): Jointed | null {
  const { control, anims } = ref.info
  if ((control !== LOOPING && control !== COMMANDED) || !anims[0]) return null
  const set = readGen5PropSet(scene.rom, ref.set, ref.outdoor)
  const door = control === COMMANDED
  if (door && !/door/i.test(model.name) && !set.infos.some((i) => i.door?.id === ref.info.id)) return null
  let anim: ModelAnim | null = null
  let fade: Fade | null = null // en boucle seulement : les couleurs des portes et des fumées ne servent pas ici
  for (const b of door ? anims.slice(0, 1) : anims.slice(0, ref.info.ambient)) {
    const a = parseAnim(b)
    if (a?.kind === 'joint') anim = a
    else if (!door) fade ??= gen5Fade(b, model.name)
  }
  const joint = anim?.kind === 'joint' ? anim : null
  const frames = joint?.frames ?? fade?.frames ?? 0
  if (frames < 2) return null
  const count = door ? Math.min(DOOR_POSES, frames) : Math.min(LOOP_POSES, frames)
  const light = gen5DayLight(scene.rom, ref.lights)
  const models = Array.from({ length: count }, (_, k) => {
    const frame = door ? Math.round((k * (frames - 1)) / (count - 1)) : Math.floor((k * frames) / count)
    const posed = set.read(ref.index, { pose: joint?.at(frame), shade: sceneShade(scene, light, ref.rotation) })
    const read = fade ? fade.at(posed, frame) : posed
    return ref.rotation ? turned(read, ref.rotation) : read
  })
  return { models, frames: door ? frames - 1 : frames, door }
}

/** Range le modèle d'un morceau de la scène ; rend son nom. */
export function packFieldModel(store: FieldStore, scene: Gen5Scene, i: Gen5Instance, posed_?: Jointed | null): string {
  const { model } = i
  const known = store.packed.get(model)
  if (known) return known
  const ref = propRef(scene, i)
  const motions = (store.motions ??= gen5Motions(scene))
  const hours = ref?.info.control === BY_HOUR ? ref.info.anims.flatMap((b) => parseAnim(b) ?? []) : []
  const move = posed_ ?? (ref && jointed(scene, ref, model)) // poses données : mécanismes (gen5FieldMech)
  const poses = move ? move.models : [model]

  // 0 opaque, 1 des pixels opaques et d'autres non, 2 tout transparent
  const rank = (p: DsMeshPart, m: DsModel): number => (!isTranslucent(p, m.textures) ? 0 : p.alpha === 31 && full(m.textures[p.texture]) ? 1 : 2)
  const anims: FieldAnim[] = []
  const animOf = (p: DsMeshPart): number => {
    const t = p.texture >= 0 ? model.textures[p.texture] : null
    if (!t || anims.length >= ANIM_SLOTS) return 0
    const hourly = hours.length ? gen5Hourly(hours, p.material) : null
    const one = hourly ? undefined : motions(i, p)
    const list = hourly ?? (one ? [one] : [])
    const tracks = list.flatMap((m) => track(store, m, t) ?? [])
    return tracks.length && tracks.length === list.length ? anims.push(tracks) : 0
  }
  const order = (m: DsModel): { p: DsMeshPart; at: number; rank: number }[] =>
    m.parts
      .map((p, at) => ({ p, at, rank: rank(p, m) }))
      .filter(({ p }) => p.alpha > 0 && p.pos.length > 0)
      .sort((a, b) => a.rank - b.rank)
  const first = order(move ? everShown(move.models) : model)
  const slots = first.map(({ p }) => animOf(p))
  const each = first.reduce((n, { p }) => n + p.pos.length / 3, 0)
  const total = each * poses.length
  const vertices = new Uint8Array(total * FIELD_STRIDE)
  const v = new DataView(vertices.buffer)
  const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]
  const textures: FieldModel['textures'] = []
  const ends = [0, 0, 0]
  let at = 0
  for (const pose of poses) {
    first.forEach(({ at: index, rank: r }, n) => {
      const p = pose.parts[index]
      const t = p.texture >= 0 ? pose.textures[p.texture] : null
      const count = p.pos.length / 3
      const flags = fieldFlags(t?.w ?? 1, t?.h ?? 1, p.wrap[0], p.wrap[1], p.cull, t !== null)
      if (t) textures.push({ id: textureId(store, t), first: at, count })
      for (let k = 0; k < count; k++) {
        const o = (at + k) * FIELD_STRIDE
        for (let c = 0; c < 3; c++) {
          const x = p.pos[k * 3 + c]
          v.setFloat32(o + c * 4, x, true)
          box[c] = Math.min(box[c], x)
          box[c + 3] = Math.max(box[c + 3], x)
        }
        // sommet éclairé : sa couleur cite la normale et les lumières du matériau (gen5Scene, rawShade)
        const red = p.color[k * 3]
        const lit = red < 0
        const mask = lit ? Math.floor((-red - 1) / 8) : 0
        for (let c = 0; c < 3; c++) {
          const x = c === 0 && lit ? -red - mask * 8 - 2 : p.color[k * 3 + c]
          v.setUint8(o + AT_COLOR + c, lit ? Math.round(Math.max(-1, Math.min(1, x)) * 127) + 128 : Math.round(Math.max(0, Math.min(1, x)) * 255))
        }
        v.setFloat32(o + AT_UV, p.uv[k * 2] * (t?.w ?? 1), true)
        v.setFloat32(o + AT_UV + 4, p.uv[k * 2 + 1] * (t?.h ?? 1), true)
        v.setUint8(o + AT_COLOR + 3, Math.round((p.alpha / 31) * 255))
        v.setUint16(o + AT_TEX + 6, flags, true)
        v.setUint8(o + AT_EXTRA, slots[n])
        v.setUint8(o + AT_EXTRA + 1, mask | (lit ? EXTRA_LIT : 0) | (p.fog === false ? 0 : EXTRA_FOG))
        v.setUint8(o + AT_EXTRA + 2, p.polyId ?? 0)
      }
      at += count
      if (at <= each) ends[r] = at
    })
  }
  const opaque = ends[0]
  const mixed = Math.max(opaque, ends[1])
  const posed: FieldPoses | null = move ? { vertices: each, count: poses.length, frames: move.frames, door: move.door } : null
  const id = hash(vertices, textures.map((t) => `${t.id}:${t.first}`).join(), JSON.stringify([anims, posed]))
  store.packed.set(model, id)
  if (!store.models.has(id))
    store.models.set(id, { id, vertices, solid: { first: 0, count: mixed }, clear: { first: opaque, count: each - opaque }, textures, box: total ? box : [0, 0, 0, 0, 0, 0], anims, poses: posed })
  return id
}

/** Toutes les textures qu'un modèle emploie, images de ses animations comprises. */
export const fieldTextureIds = (m: FieldModel): string[] => [...new Set([...m.textures.map((t) => t.id), ...m.anims.flatMap((a) => a.flatMap((t) => t.textures ?? []))])]
