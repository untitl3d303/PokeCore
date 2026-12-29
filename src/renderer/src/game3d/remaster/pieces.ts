// Les morceaux d'un terrain de la ROM : ce que chacun est (sol, mur, feuillage, eau...), ses images agrandies, son
// maillage préparé pour l'éclairage et son nuanceur enrichi.
import type { SubMesh, TextureUnit } from '../../../../shared/n3ds/types'
import { MON_ATTRIBUTES, MON_VS } from '../shaders'
import type { GpuMaterial, Mon, Piece } from '../mon'
import type { Program } from '../glcore'
import { bake, once } from './bakeClient'
import { COUCHES, type Couche } from './detailSurfaces'
import type { Shaped } from './geometry'
import { famille, type Famille, type Lieu } from './places'
import { EMBELLIR } from './shaders/material'
import { Sharpener } from './sharpen'
import type { Build } from './types'
import type { Image } from './triangles'

export interface Bit {
  fam: Famille | 'palme'
  mon: Mon
  piece: Piece
  /** la même pièce avec sa matière et son maillage enrichis */
  rich: Piece
  nom: string
  /** G sol, N autour, F lointain, B objets animés */
  couche: 'G' | 'N' | 'F' | 'B'
  image: Image | undefined
  unit: TextureUnit | undefined
  y1: number
  anime: boolean
  sub: SubMesh
}

/** par matière : échelle, force de la teinte, pentes, creux des joints peints, éclat, dureté, taches, ombre des creux */
const SETTINGS: Record<Couche, number[]> = {
  herbe: [235, 0.8, 1.9, 4, 0, 10, 1, 0.3], terre: [215, 0.9, 2.2, 6, 0.02, 8, 1, 0.35], sable: [330, 0.62, 1.7, 5, 0.03, 10, 0.7, 0.2], neige: [380, 0.55, 1.3, 6, 0.05, 20, 0.4, 0.2],
  pierre: [300, 0.46, 1.0, 16, 0.06, 18, 0.6, 0.22], bois: [420, 0.36, 0.55, 9, 0.09, 26, 0.5, 0.25], beton: [330, 0.55, 0.9, 9, 0.05, 20, 0.7, 0.2], asphalte: [150, 0.5, 0.9, 5, 0.06, 14, 0.7, 0.3],
  tissu: [110, 0.6, 1.2, 5, 0.0, 8, 0.5, 0.3], metal: [420, 0.5, 0.16, 3, 0.16, 60, 0.15, 0.05], roche: [430, 0.8, 1.9, 9, 0.04, 14, 0.8, 0.4], cime: [600, 0.4, 1, 3, 0, 8, 1, 0.3]
}

export function layerOf(model: Mon['assets']['model']): Bit['couche'] {
  const names = model.materials.map((m) => m.name).join(' ')
  return /_F_/.test(names) ? 'F' : /_N_/.test(model.meshes[0]?.name ?? '') ? 'N' : model.bones.length > 1 ? 'B' : 'G'
}

export function sortPieces(layers: Mon[], place: string, lieu: Lieu): Bit[] {
  const bits: Bit[] = []
  for (const mon of layers) {
    const couche = layerOf(mon.assets.model)
    const anime = mon.assets.model.bones.length > 1
    for (const piece of mon.pieces) {
      const nom = piece.material.name
      const material = mon.assets.model.materials.find((m) => m.name === nom)
      const unit = material?.textures.find((u) => u.unit === 0) ?? material?.textures[0]
      const image = unit && mon.assets.textures[unit.texture]
      const b = piece.material.state.blend
      const sub = piece.sub
      let y1 = -1e9
      for (let i = 0; i < sub.positions.length; i += 3) y1 = Math.max(y1, sub.positions[i + 1])
      const blend = !b ? null : b[1] === 1 ? 'add' : (b[0] === 4 && b[1] === 0) || (b[0] === 0 && b[1] === 2) ? 'multiply' : 'alpha'
      let fam: Bit['fam'] = famille(lieu, couche, nom, blend, y1)
      if (anime && /G_kusa_yasi01/.test(unit?.texture ?? '') && fam === 'feuille') fam = 'palme'
      bits.push({ fam, mon, piece, rich: piece, nom, couche, image, unit, y1, anime, sub })
    }
  }
  return bits
}

export function surfaceOf(bit: Bit, lieu: Lieu): Couche {
  for (const [pattern, c] of lieu.m ?? []) if (pattern.test(bit.nom)) return c
  return bit.fam === 'roche' ? 'roche' : bit.fam === 'mur' ? (lieu.mur ?? 'beton') : lieu.sol
}

export function surfacesNeeded(bits: Bit[], lieu: Lieu, place: string): Couche[] {
  const set = new Set<Couche>(['herbe', 'terre', 'cime', 'roche'])
  for (const b of bits) if (b.fam === 'sol' || b.fam === 'mur' || b.fam === 'roche') set.add(surfaceOf(b, lieu))
  if (place === 'yuki') set.add('neige')
  return [...set]
}

const glsl = (v: number): string => (Number.isInteger(v) ? v + '.0' : '' + v)
const RICH_VS = MON_VS.replace('out vec3 vPos,', 'out vec3 vW,vNW;out vec3 vPos,').replace('vec4 q=mv*vec4(p,1.0);', 'vec4 q=mv*vec4(p,1.0);vW=(uModel*vec4(p,1.0)).xyz;vNW=mat3(uModel)*n;')

/** le nuanceur de la matière de la ROM, prolongé par le relief et la lumière */
function richProgram(build: Build, bit: Bit, lieu: Lieu): Program {
  const place = build.place
  const c = surfaceOf(bit, lieu)
  const r = SETTINGS[c]
  const def: string[] = []
  def.push('F_' + (bit.fam === 'mur' ? 'MUR' : bit.fam === 'touffe' ? 'FEUILLE' : bit.fam.toUpperCase()), 'COUCHE ' + glsl(COUCHES.indexOf(c)))
  ;['ECH', 'TON', 'PENTE', 'BOSSE', 'SPEC', 'BRIL', 'TACHE', 'CREUX'].forEach((k, i) => def.push(k + ' ' + glsl(r[i])))
  if (c === 'bois') def.push('DROIT')
  if (/m_has|m_hab|basi/.test(place) && bit.fam === 'sol') def.push('SENS')
  if (bit.fam === 'sol' && lieu.vert !== false) def.push('VERT', 'COUCHE2 0.0', 'ECH2 235.0', ...(lieu.herbe?.[1] === 'tout' && bit.couche !== 'N' ? ['TOUT'] : []))
  if (place === 'yuki' && bit.fam === 'roche') def.push('BLANC')
  if (place === 'yuki' && bit.fam === 'sol') def.push('VERT', 'BLANC', 'COUCHE2 3.0', 'ECH2 380.0')
  const src = bit.piece.material.source
  const fs = src.replace('void main(){', () => def.map((d) => '#define ' + d + '\n').join('') + EMBELLIR + 'void main(){').replace('o=vec4(mix(color,uFlash.rgb,uFlash.a),prev.a);', 'o=embellir(color,prev.a);')
  return build.program('decor/' + def.join('|') + '/' + src, RICH_VS, fs, MON_ATTRIBUTES)
}

const BUMP_BUDGET = 90000

/** pose sur chaque pièce sa matière enrichie (`rich`) ; les gros travaux laissent passer des images */
export async function enrich(build: Build, bits: Bit[], lieu: Lieu): Promise<Program[]> {
  const gl = build.gl
  const sharpener = new Sharpener(gl, build.bag)
  const sharp = new Map<string, WebGLTexture>()
  const programs: Program[] = []
  const wrap = (v: number): number => (v === 2 ? gl.REPEAT : v === 3 ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE)
  let shown = 0
  for (const [index, bit] of bits.entries()) {
    if (bit.fam === 'non' || bit.fam === 'palme' || lieu.brut) continue
    const m = bit.piece.material
    const mat = bit.mon.assets.model.materials.find((x) => x.name === bit.nom)!
    const textures: WebGLTexture[] = []
    for (const [k, t] of m.textures.entries()) {
      const u = mat.textures.find((x) => x.unit === k)
      const im = u && bit.mon.assets.textures[u.texture]
      if (!u || !im || im.width * im.height > 512 * 512) {
        textures.push(t)
        continue
      }
      const soft = bit.fam === 'eau' || bit.fam === 'loin' || ((bit.fam === 'sol' || bit.fam === 'roche') && ['terre', 'sable', 'roche', 'neige', 'herbe', 'tissu'].includes(surfaceOf(bit, lieu)))
      const key = `${u.texture}/${u.wrapU}/${u.wrapV}/${soft}`
      let out = sharp.get(key)
      if (!out) {
        // une image de la ROM agrandie par image d'écran au plus
        await build.breathe()
        sharp.set(key, (out = sharpener.run(build.bag, im, wrap(u.wrapU), wrap(u.wrapV), soft)))
      }
      textures.push(out)
    }
    const program = richProgram(build, bit, lieu)
    programs.push(program)
    const material: GpuMaterial = { ...m, textures, program }
    let base = bit.piece.base
    let sub: Shaped = bit.sub
    if (bit.fam === 'roche' && !bit.anime && sub.uvs[0]) {
      let hx = 0
      for (let i = 0; i < sub.positions.length; i += 3) hx = Math.max(hx, Math.abs(sub.positions[i]))
      const force = bit.couche === 'F' || hx > 5000 ? 0 : 44
      sub = await once(`bumps:${index}`, () => bake('bumps', bit.sub, bit.image, BUMP_BUDGET, force), build.place)
    } else if (bit.fam !== 'net') {
      const normals = await once(`normals:${index}`, () => bake('normals', bit.sub), build.place)
      sub = { ...sub, normals }
    }
    if (sub !== bit.sub) {
      await build.breathe()
      base = bit.mon.vertexArray({ ...sub, uv: sub.uvs[0] }, sub.uvs)
    }
    bit.rich = { ...bit.piece, material, base }
    if (++shown % 4 === 0) await build.breathe()
  }
  return programs
}

