// Ce que chaque matière refaite reçoit avant d'être dessinée, et la préparation de sa texture.
import type { GpuMaterial } from '../../mon'
import { transform } from '../../math3d'
import type { FrameInput, Renderer } from '../../renderer'
import type { Vec3 } from '../../types'
import type { Recette } from './bake'
import { kit } from './kit'
import { SHELLS } from './shells'
import type { Extra, SkinMon } from './skin'
import { borde, echelle, echelleFine, maille, masquePeau, peauMatiere, voisin } from './zones'

/** couleur de peau du morceau : celle du corps, ou la sienne s'il est d'une autre matière */
function tint(mon: SkinMon, m: GpuMaterial, x: Extra): number[] {
  if (x.type === mon.type) return mon.data.skin
  return (x.skinColour ??= peauMatiere(mon.data.model, mon.raw, m.name) ?? mon.data.skin)
}

export function recipe(mon: SkinMon, m: GpuMaterial, x: Extra): Recette | null {
  const t = x.type
  const q = tint(mon, m, x)
  const peau = Math.max(q[0] * 0.3 + q[1] * 0.59 + q[2] * 0.11, 0.2)
  if (t === 'humide' || t === 'langue') return { mode: 0, peau: 0, gros: 0 }
  if (t === 'roche' || t === 'bloc') return { mode: 4, peau, gros: 2, rond: 44 }
  if (t === 'carapace') return /rediba/i.test(m.name) ? { mode: 1, peau: 0.85, gros: 2.6 } : t !== mon.type ? { mode: 1, peau, gros: 5, rond: 60 } : { mode: 1, peau, gros: 1.6 }
  if (['metal', 'gelee', 'peau', 'lisse', 'cuir', 'objet', 'joyau', 'bois'].includes(t) || (t === 'tissu' && !/sacap/i.test(m.name))) return { mode: 1, peau, gros: 1.6 }
  if (t === 'cristal') return { mode: 2, peau, gros: 1.8 }
  if (t === 'plante' && !mon.leafy(m.name)) return { mode: 1, peau, gros: 1.4 }
  const leaves = mon.data.leaves
  if ((t === 'plante' || t === 'tige') && leaves) return { mode: 3, peau, gros: 1.4, rond: leaves.petales.has(m.name) ? 1 : 0, feuille: leaves.feuille }
  return null
}

/** masque de la peau autour de l'œil et de la bouche */
function mask(mon: SkinMon, m: GpuMaterial): WebGLTexture {
  const gl = mon.gl
  const black = kit(gl).black
  const x = mon.data.model.materials.find((k) => k.name === m.name)
  const u = x?.textures.find((k) => k.unit === 0) ?? x?.textures[0]
  const image = u && mon.raw[u.texture]
  if (!u || !image?.rgba || /paras|iris/i.test(m.name)) return black
  const key = 'masque/' + u.texture
  let t = mon.memo[key] as WebGLTexture | undefined
  if (t) return t
  t = mon.keep(gl.createTexture()!)
  const wrap = (v: number): number => (v === 2 ? gl.REPEAT : v === 3 ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE)
  gl.activeTexture(gl.TEXTURE13)
  gl.bindTexture(gl.TEXTURE_2D, t)
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, image.width, image.height, 0, gl.RG, gl.UNSIGNED_BYTE, borde(image, masquePeau(image, mon.data.skin)))
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap(u.wrapU))
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap(u.wrapV))
  mon.memo[key] = t
  return t
}

/** attache d'une aile : [x, y, z, envergure], en parts de la taille */
function wingRoot(mon: SkinMon, name: string, wings: RegExp): number[] {
  const h = mon.bounds.height
  const points = (keep: (n: string) => boolean): number[][] => {
    const out: number[][] = []
    for (const q of mon.pieces) if (keep(q.material.name)) for (let i = 0; i < q.sub.vertexCount; i++) out.push([0, 1, 2].map((k) => q.sub.positions[i * 3 + k] / h))
    return out
  }
  const own = points((n) => n === name)
  const all = points((n) => wings.test(n))
  // repère commun : le point d'aile le plus au milieu et le plus en avant, puis les points de cette aile les plus proches
  const mx = Math.min(...all.map((p) => Math.abs(p[0])))
  const near = all.filter((p) => Math.abs(p[0]) < mx + 0.03).sort((a, b) => b[2] - a[2])[0]
  const dist = (p: number[]): number => Math.hypot(Math.abs(p[0]) - Math.abs(near[0]), p[1] - near[1], p[2] - near[2])
  const first = [...own].sort((a, b) => dist(a) - dist(b)).slice(0, 3).map((p) => [Math.abs(p[0]), p[1], p[2]])
  const c = [0, 1, 2].map((k) => first.reduce((t, p) => t + p[k], 0) / first.length)
  return [...c, Math.max(...own.map((p) => Math.hypot(Math.abs(p[0]) - c[0], p[1] - c[1], p[2] - c[2])))]
}

export function bind(mon: SkinMon, f: FrameInput, r: Renderer, m: GpuMaterial, x: Extra, mode: number): void {
  const gl = r.gl
  const p = m.program
  const t = r.targets!
  const T = x.type
  const num = mon.subject.__num ?? 0
  const shared = kit(gl)
  const one = (name: string, v: number): void => gl.uniform1f(p.u(name), v)
  const three = (name: string, v: number[]): void => gl.uniform3fv(p.u(name), v)
  const texture = (unit: number, name: string, target: number, value: WebGLTexture): void => {
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(target, value)
    gl.uniform1i(p.u(name), unit)
  }
  texture(5, 'uZ', gl.TEXTURE_2D, mode === 2 ? shared.white : t.depth)
  const shadow = mon.detail.shadow ? mon.shadow : null
  texture(6, 'uShadow', gl.TEXTURE_2D, shadow ? shadow.texture : shared.clear)
  one('uGriffe', num === 215 || num === 461 ? 1 : 0)
  const time = (f.time + 20) % 600
  if ((T === 'spectre' && num !== 442) || /gelee|cristal/.test(T)) {
    one('uPlein', num === 73 ? 1 : [88, 89, 132].includes(num) ? 1.3 : 0)
    one('uGris', mon.data.grey.includes(m.name) ? 1 : 0)
    one('uGlace', /ice|dia/i.test(m.name) || num === 144 ? 1 : 0)
    one('uCalque', m.pass === 'blend' ? 1 : 0)
    one('uT', time)
    if (mode === 0 && m.pass === 'opaque') {
      gl.enable(gl.BLEND)
      gl.blendEquation(gl.FUNC_ADD)
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
      gl.disable(gl.STENCIL_TEST)
      gl.depthMask(true)
    }
  }
  if (T === 'carapace' || T === 'papillon') {
    const wings = T === 'papillon' ? /kurumiru/i : /rediba/i
    const wing = wings.test(m.name)
    one('uAile', wing ? 1 : 0)
    if (wing) gl.uniform4fv(p.u('uAileR'), (mon.memo['aile/' + m.name] ??= wingRoot(mon, m.name, wings)) as number[])
  }
  x.cooked?.forEach((c, i) => texture(10 + i, 'uCuit' + i, gl.TEXTURE_2D, c))
  shared.noise.forEach((n, i) => texture(8 + i, i ? 'uHC' : 'uHA', gl.TEXTURE_3D, n))
  texture(7, 'uPoils', gl.TEXTURE_3D, shared.hairs)
  const height = mon.bounds.height
  const worn = height * mon.place.scale
  one('uPoil', mon.shell)
  one('uEco', [270, 421, 540, 541, 542, 669, 670, 671].includes(num) ? 0 : 1)
  one('uCotT', num === 189 ? 0.78 : 0.2)
  one('uGrise', 1)
  one('uVert', num === 83 ? 1 : 0)
  one('uGom', num === 109 || num === 110 ? 0 : 1)
  if (T === 'lave' || T === 'lampe') one('uT', time)
  one('uLong', worn * (SHELLS[T]?.[1] ?? 0))
  one('uBec', 3)
  one('uPatte', 2)
  const beak = mon.data.beak ?? [0, 0, 0, 0, 0, 1]
  three('uBecB', beak.slice(0, 3))
  three('uBecD', beak.slice(3))
  const scale = echelle(mon.subject)
  one('uEch', scale !== undefined ? scale * 1.3 : T === 'doux' || T === 'gros' ? 0.62 : 1)
  one('uEchF', echelleFine(mon.subject))
  const c = transform(mon.matrix, [0, height * 0.5, 0] as Vec3)
  one('uPres', (Math.hypot(f.eye[0] - c[0], f.eye[1] - c[1], f.eye[2] - c[2]) * 2) / (f.projection[5] * t.height * worn))
  one('uFiltre', 1.5)
  one('uTrait', 2)
  one('uNoir', T === 'bloc' ? 0 : 1)
  one('uAnneau', 44)
  one('uMetal', T === 'metal' ? 1 : 0)
  one('uEau', T === 'humide' ? 1 : 0)
  one('uGoutte', 1)
  one('uRoche', T === 'roche' || T === 'bloc' ? 1 : 0)
  one('uDoux', T === 'doux' ? 0.5 : 1)
  one('uEssai', 0)
  one('uRentre', height * 0.007)
  one('uPlume', T === 'plumes' ? 1 : 0)
  three('uNu', mon.data.bare)
  const leaves = mon.data.leaves
  if (leaves) {
    gl.uniform4fv(p.u('uNerv'), leaves.nerv)
    const near = /^Body/.test(m.name) ? m.name : voisin(mon.subject, m.name)
    gl.uniform4f(p.u('uFeu'), leaves.centre[0] / height, leaves.centre[1] / height, leaves.petales.has(near) ? 1 : 0, leaves.feuille)
  }
  three('uSkin', tint(mon, m, x))
  one('uMaille', maille(mon.subject, m.name))
  one('uFeuilles', mon.leafy(m.name))
  if (p.u('uMasqueO')) texture(13, 'uMasqueO', gl.TEXTURE_2D, mask(mon, m))
  gl.uniform3f(p.u('uTaille'), height, 0, 0)
  gl.uniform4f(p.u('uProjInv'), f.projection[0], f.projection[5], 0, 0)
  gl.uniform2f(p.u('uEcran'), t.width, t.height)
  gl.uniform3f(p.u('uPlans'), f.near, f.far, 0)
  if (shadow) gl.uniformMatrix4fv(p.u('uLumiere'), false, shadow.matrix)
  gl.uniformMatrix4fv(p.u('uVue'), false, f.view)
  gl.activeTexture(gl.TEXTURE0)
}
