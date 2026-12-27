// Effets de la vue en 3D d'Unys liés aux cases : drapeaux des cases (reflets, herbe, feuilles mortes) envoyés avec les
// blocs, images de l'herbe qui bouge et modèle des feuilles soulevées, lus dans l'archive des effets du terrain.
import { parseAnim } from '../../../shared/ds3d/anim'
import type { FieldGrassArt, FieldMech, FieldMechItem } from '../../../shared/ds3d/fieldMech'
import { LEAF_KEY, TILE_GRASS, TILE_LEAVES, TILE_REFLECT } from '../../../shared/ds3d/fieldTiles'
import { parseBmd, type DsModel } from '../../../shared/ds3d/mdl0'
import { parseTex0 } from '../../../shared/ds3d/tex0'
import { unpacked, type NdsRom } from '../ndsRom'
import { packFieldModel, type FieldStore } from './gen5FieldModel'
import { readGen5Layers } from './gen5Land'
import { turned, type Gen5Scene } from './gen5Scene'

const EFFECTS = 'a/0/7/4'
const LEAVES = 'ochiba01'
const LEAF_STEP = 2 // une image de l'animation sur deux
// angle des feuilles selon le sens du héros (0 haut, 1 droite, 2 bas, 3 gauche), en quarts de tour
const LEAF_TURN = [3, 2, 1, 0]

/** Classe et drapeaux des cases d'un terrain qui portent un effet ([classe, drapeaux] par case) ; rien : undefined. */
export function fieldTiles(rom: NdsRom, land: number, side: number): Uint8Array | undefined {
  let out: Uint8Array | undefined
  for (const cells of readGen5Layers(rom, land)) {
    const inner = Math.sqrt(cells.length)
    cells.forEach((c, i) => {
      const flags = c.flags & (TILE_GRASS | TILE_REFLECT)
      if (!flags && c.kind !== TILE_LEAVES) return
      const at = (Math.floor(i / inner) * side + (i % inner)) * 2
      out ??= new Uint8Array(side * side * 2)
      if (out[at] || out[at + 1]) return // la couche la plus basse l'emporte
      out[at] = c.kind
      out[at + 1] = flags
    })
  }
  return out
}

/** Les 8 sortes d'herbe de la saison, trouvées par le nom de leurs textures (2 ou 4 images chacune). */
export function grassArt(rom: NdsRom, season: number): FieldGrassArt[] {
  const files = rom.narc(EFFECTS)
  const read = (i: number): ReturnType<typeof parseTex0> | null => {
    const b = files[i] && files[i].length > 20 ? unpacked(files[i]) : null
    return b && b.toString('latin1', 0, 4) === 'BTX0' ? parseTex0(b, b.readUInt32LE(16)) : null
  }
  const first = (name: string): number => files.findIndex((_, i) => read(i)?.textures[0]?.name.startsWith(name))
  const long = first('lgrass')
  const short = long - 10 // les dix herbes courtes précèdent les hautes (un autre 'kusaeff' les devance, sans usage)
  if (short < 0 || !read(short)) return []
  const s = season
  // 4 saisons puis l'herbe de neige, deux fois (simple, double) ; les hautes : 4 saisons, deux fois
  return [short + s, short + 5 + s, long + s, long + 4 + s, short + 4, short + 9, short, short + 5].map((i) => {
    const t = read(i)!
    for (const x of t.textures) x.color0Clear = true // panneaux du jeu d'origine : la couleur 0 est toujours transparente
    return { w: t.textures[0].w, h: t.textures[0].h, faces: t.textures.map((_, n) => t.decode(n, t.palettes.length > 1 ? n : 0)!) }
  })
}

/** Le modèle des feuilles soulevées, une fois par sens, avec les images de son animation. */
function leafItems(store: FieldStore, scene: Gen5Scene): FieldMechItem[] {
  let model: Buffer | null = null
  let anim: ReturnType<typeof parseAnim> = null
  const needle = Buffer.from(LEAVES + '\0', 'latin1')
  for (const f of scene.rom.narc(EFFECTS)) {
    if (f.length < 16) continue
    const b = unpacked(f)
    if (!b.includes(needle)) continue
    if (b.toString('latin1', 0, 4) === 'BMD0') model = b
    else if (b.toString('latin1', 0, 4) === 'BCA0') anim = parseAnim(b)
  }
  if (!model || anim?.kind !== 'joint') return []
  const read: DsModel[] = []
  for (let f = 0; f < anim.frames; f += LEAF_STEP) read.push(parseBmd(model, { pose: anim.at(f), listScale: true })!)
  return LEAF_TURN.map((quarter, dir) => {
    const models = read.map((m) => (quarter ? turned(m, (quarter * Math.PI) / 2) : m))
    const id = packFieldModel(store, scene, { model: models[0], pos: [0, 0, 0], prop: null }, { models, frames: models.length, door: false })
    return { key: LEAF_KEY + dir, id, x: 0, y: 0, z: 0, poses: models.length }
  })
}

export function fxMech(store: FieldStore, scene: Gen5Scene, season: number): Omit<FieldMech, 'models' | 'textures'> {
  return { items: leafItems(store, scene), path: [], stands: [], grass: grassArt(scene.rom, season) }
}
