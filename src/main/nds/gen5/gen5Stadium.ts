// Le stade du tournoi mondial en 3D : les modèles et les animations de l'archive des mécanismes du stade (a/2/6/3), les
// noms écrits sur ses plaques et les visages (a/2/9/1) posés sur son écran. Chaque animation devient des poses toutes
// faites (mouvement, défilement, transparence), jouées par la fenêtre à partir de l'instant où le script la lance.
// Demandes : ['stadium','base'], ['stadium','screens', mode, classe, nom, classe du joueur, son nom],
// ['stadium','fx', place, côté]. Ordre des fichiers vérifié sur la ROM (noms des modèles).
import { parseAnim, type ModelAnim, type UvShift } from '../../../shared/ds3d/anim'
import { g3dBlocks, g3dDict, u16, u32 } from '../../../shared/ds3d/g3d'
import type { FieldMech, FieldMechItem } from '../../../shared/ds3d/fieldMech'
import { parseBmd, type DsModel } from '../../../shared/ds3d/mdl0'
import { textW, write, type Img } from '../../../shared/dsImg'
import { STADIUM_FX, STADIUM_KEY } from '../../../shared/unysStadiumStage'
import { toFontData } from '../gen4/gen4UiFont'
import { unpacked, type NdsRom } from '../ndsRom'
import { gen5Fade, type Fade } from './gen5FieldFade'
import { packFieldModel, type FieldStore } from './gen5FieldModel'
import { readGen5Portrait } from './gen5Portraits'
import { sceneShade, type Gen5Scene } from './gen5Scene'
import { gen5Glyphs } from './gen5Ui'

const ARCHIVE = 'a/2/6/3'
const POSES = 60
const [A, B, C] = [[368, 0, 160], [256, 0, 256], [768, 0, 256]] // les trois places du jeu

interface Part {
  model: number // fichier
  anims: number[]
  at: readonly number[]
  loop?: boolean
}
const part = (model: number, anims: number[], at: readonly number[], loop = false): Part => ({ model, anims, at, loop })

// morceaux 0 à 14 (voir unysStadiumStage)
const PARTS: Part[] = [
  part(0, [1, 2], A), part(3, [], A), part(4, [5, 6], A), part(7, [], A), part(14, [15], A, true),
  part(8, [9, 10], B), part(11, [12, 13], B, true),
  part(16, [], B), part(17, [], C), part(18, [], B), part(19, [], C),
  part(20, [21, 22, 23], B), part(24, [25, 26, 27], B), part(28, [29], B), part(30, [31, 32, 33], B)
]

/** Effets d'entrée : vingt sortes de quatre fichiers par côté, puis le champion en deux morceaux. */
function fxParts(position: number, side: number): Part[] {
  const at = [256 + side * 512, 0, 256]
  if (position < 20) {
    const m = 34 + position * 8 + side * 4
    return [part(m, [m + 1, m + 2, m + 3], at)]
  }
  const first = 194 + side * 2
  const second = 198 + side * 4
  return [part(first, [first + 1], at), part(second, [second + 1, second + 2, second + 3], at)]
}

const shifted = (model: DsModel, uv: Map<string, UvShift>): DsModel => ({
  ...model,
  parts: model.parts.map((p) => {
    const s = uv.get(p.material)
    if (!s) return p
    const [su, sv, du, dv] = s
    return { ...p, uv: p.uv.map((x, i) => (i % 2 === 0 ? x * su + du : x * sv + dv + 1 - sv)) as typeof p.uv }
  })
})

type Paint = (model: DsModel) => DsModel

/** Un morceau et son animation, rangés ; null si le fichier n'est pas un modèle. */
function build(store: FieldStore, scene: Gen5Scene, key: number, p: Part, paint?: Paint): FieldMechItem | null {
  const files = scene.rom.narc(ARCHIVE)
  const file = (n: number): Buffer => unpacked(files[n])
  const source = file(p.model)
  const plain = parseBmd(source, { shade: sceneShade(scene, null), listScale: true })
  if (!plain) return null
  let joint: Extract<ModelAnim, { kind: 'joint' }> | null = null
  let uv: Extract<ModelAnim, { kind: 'uv' }> | null = null
  let fade: Fade | null = null
  for (const n of p.anims) {
    const b = file(n)
    const a = parseAnim(b)
    if (a?.kind === 'joint') joint = a
    else if (a?.kind === 'uv') uv = a
    else fade ??= gen5Fade(b, plain.name)
  }
  // le mouvement se joue une fois (sauf morceau en boucle) ; le défilement de ces morceaux-là continue ensuite
  const once = Math.max(joint?.frames ?? 0, fade?.frames ?? 0)
  const frames = Math.max(once, uv?.frames ?? 0, 1)
  const goesOn = !p.loop && key < STADIUM_KEY + 3 && uv !== null // écrans des visages : défilement sans fin
  const total = goesOn ? frames * 2 : frames
  const count = Math.min(goesOn ? POSES * 2 : POSES, total)
  const models = Array.from({ length: count }, (_, k) => {
    const f = Math.floor((k * total) / count)
    const moved = joint ? parseBmd(source, { pose: joint.at(Math.min(f, joint.frames - 1)), shade: sceneShade(scene, null), listScale: true })! : plain
    let m = uv ? shifted(moved, uv.at(f % uv.frames)) : moved
    if (fade) m = fade.at(m, Math.min(f, fade.frames - 1))
    return paint ? paint(m) : m
  })
  const id = packFieldModel(store, scene, { model: models[0], pos: [0, 0, 0], prop: null }, count > 1 ? { models, frames: count, door: false } : null)
  const from = goesOn ? frames : p.loop ? 0 : total
  return { key, id, x: p.at[0], y: p.at[1], z: p.at[2], poses: count, play: { frames: total, from } }
}

/** Les couleurs d'une palette du modèle (bloc TEX0), en texte CSS : lettre et ombre des plaques (1 et 2). */
export function plateInk(model: Uint8Array, name: string): { ink: string; shadow: string } | null {
  const tex = g3dBlocks(model).get('TEX0')
  if (tex === undefined) return null
  const entry = g3dDict(model, tex + u16(model, tex + 0x34)).find((e) => e.name === name)
  if (!entry) return null
  const base = tex + u32(model, tex + 0x38) + (u16(model, entry.at) << 3)
  const css = (i: number): string => {
    const c = u16(model, base + i * 2)
    return '#' + [0, 5, 10].map((s) => (((c >> s) & 31) * 8).toString(16).padStart(2, '0')).join('')
  }
  return { ink: css(1), shadow: css(2) }
}

/** Remplace la texture des parties d'un matériau, sans toucher au modèle d'origine. */
function retexture(model: DsModel, material: string, change: (img: Img) => void): DsModel {
  const textures = [...model.textures]
  const parts = model.parts.map((p) => {
    if (p.material !== material || p.texture < 0) return p
    const t = textures[p.texture]
    const copy = { ...t, rgba: new Uint8Array(t.rgba) }
    change({ width: t.w, height: t.h, rgba: copy.rgba })
    return { ...p, texture: textures.push(copy) - 1 }
  })
  return { ...model, textures, parts }
}

const PLATE_MATERIAL = ['wbt_name01', 'wbt_name02', 'lambert43'] // le matériau de la plaque seule garde un nom d'outil
const NAME_X = [31, 31, 38] // milieu du nom sur les plaques à deux, puis sur la plaque seule

/** Plaques : les noms écrits au milieu, avec la police du jeu et les couleurs de la plaque. */
function namePaint(rom: NdsRom, file: number, names: [plate: number, name: string][]): Paint {
  const font = toFontData(gen5Glyphs(rom)).data
  const source = unpacked(rom.narc(ARCHIVE)[file])
  const cache = new Map<number, Img>()
  return (model) =>
    names.reduce((m, [plate, name]) => {
      const ink = plateInk(source, `wbt_name0${plate + 1}_pl`)
      const material = PLATE_MATERIAL[plate]
      if (!ink) return m
      return retexture(m, material, (img) => {
        let drawn = cache.get(plate)
        if (!drawn) {
          img.rgba.fill(0) // la texture de la ROM porte un texte d'attente, que le jeu efface
          write(img, font, name, Math.max(0, NAME_X[plate] - (textW(font, name) >> 1)), 0, { ...ink, paper: null })
          drawn = img
          cache.set(plate, drawn)
        } else img.rgba.set(drawn.rgba)
      })
    }, model)
}

/** Écran : le visage de chaque classe sur la texture prévue. */
function facePaint(rom: NdsRom, faces: [material: string, cls: number][]): Paint {
  return (model) =>
    faces.reduce((m, [material, cls]) => {
      const face = readGen5Portrait(rom, cls)
      if (!face) return m
      return retexture(m, material, (img) => {
        img.rgba.fill(0)
        for (let y = 0; y < Math.min(img.height, face.height); y++) img.rgba.set(face.rgba.subarray(y * face.width * 4, (y * face.width + Math.min(img.width, face.width)) * 4), y * img.width * 4)
      })
    }, model)
}

export function stadiumMech(store: FieldStore, scene: Gen5Scene, ask: readonly string[]): Omit<FieldMech, 'models' | 'textures'> {
  const items: FieldMechItem[] = []
  const add = (n: number, p: Part, paint?: Paint): void => {
    const item = build(store, scene, STADIUM_KEY + n, p, paint)
    if (item) items.push(item)
  }
  const { rom } = scene
  if (ask[1] === 'base') PARTS.forEach((p, n) => n > 3 && add(n, p))
  else if (ask[1] === 'screens') {
    const [mode, cls] = [Number(ask[2]), Number(ask[3])]
    const [name, playerCls, player] = [ask[4] ?? '', Number(ask[5]), ask[6] ?? '']
    if (mode === 0) {
      add(0, PARTS[0], facePaint(rom, [['wbt_v_kao1', cls], ['wbt_v_kao2', playerCls]]))
      add(1, PARTS[1], namePaint(rom, PARTS[1].model, [[0, name], [1, player]]))
    } else {
      const who = mode === 1
      add(2, PARTS[2], facePaint(rom, [['wbt_v_kao1', who ? playerCls : cls]]))
      add(3, PARTS[3], namePaint(rom, PARTS[3].model, [[2, who ? player : name]]))
    }
  } else if (ask[1] === 'fx') fxParts(Math.min(20, Math.max(0, Number(ask[2]) || 0)), Number(ask[3]) ? 1 : 0).forEach((p, i) => add(STADIUM_FX + i, p))
  return { items, path: [], stands: [] }
}
