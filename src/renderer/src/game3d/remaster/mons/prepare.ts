// La préparation d'un modèle, sans carte graphique : faite dans un fil à part, l'écran n'attend pas.
import type { Model } from '../../../../../shared/n3ds/types'
import { Animator } from '../../animator'
import { posedBounds, smoothPart } from '../../monData'
import { smooth } from '../../subdivide'
import { planter } from './feathers'
import { epaisseur, nu, peau } from './geometry'
import { plante } from './leaves'
import { pattes } from './legs'
import type { Prepared, PrepareRequest, Subject } from './types'
import { nus, typeMatiere } from './zones'

/** matières dont le gris des bords est un trait peint */
function greyLines({ model, textures }: PrepareRequest): string[] {
  return model.materials
    .filter((x) => {
      // un peu de gris sombre au bord des morceaux = trait peint ; beaucoup = vraie zone sombre (bouche, dessous)
      const t = x.textures[0] && textures[x.textures[0].texture]
      if (!t?.rgba || !/^Body/.test(x.name)) return false
      let g = 0
      let n = 0
      for (let i = 0; i < t.rgba.length; i += 4) {
        const r = t.rgba[i], v = t.rgba[i + 1], b = t.rgba[i + 2], h = Math.max(r, v, b)
        if (h < 12) continue
        n++
        if (h < 100 && h - Math.min(r, v, b) < 26) g++
      }
      return g / n > 0.002 && g / n < 0.07
    })
    .map((x) => x.name)
}

/** n° 84 et 85 : deux yeux restaient pâles (transparence posée sur les sommets) */
function solidEyes(model: Model): void {
  for (const s of model.meshes.flatMap((m) => m.subMeshes))
    if (s.colors && /eye/i.test(s.material) && /dodo_Hair/.test(model.materials.find((m) => m.name === s.material)?.shader ?? '')) for (let v = 0; v < s.vertexCount; v++) s.colors[v * 4 + 3] = 0
}

/** les plumes se plantent sur la surface lissée, à plusieurs instants du repos */
function feathers(req: PrepareRequest, subject: Subject, bare: number[]): { list: Prepared['feathers']; beak: number[] } {
  const { model } = req
  const animator = new Animator(model, req.motions)
  animator.play(0, { fade: 0 })
  const bounds = posedBounds(model, animator, [0, 12, 24, 36])
  const byName = new Map(model.materials.map((m) => [m.name, m]))
  // même rang que les morceaux dessinés
  const pieces = model.meshes.flatMap((m) => m.subMeshes).filter((s) => byName.has(s.material)).map((sub) => ({ sub, material: { lit: !/Fire/.test(sub.material), pass: 'opaque' } }))
  const solid = smooth(pieces.filter((p) => p.material.lit).map((p) => smoothPart(p.sub)))
  const made = planter({ assets: subject, bounds, pieces, animator, smoothed: { solid: solid.level > 1 ? solid : undefined } }, req.textures, bare)
  return { list: made.cartes, beak: made.becA }
}

export function prepare(req: PrepareRequest): Prepared {
  const { model, textures, type } = req
  const height = model.boundsMax[1] - model.boundsMin[1]
  const subject: Subject = { model, textures, __num: req.num, __type: type }
  epaisseur(model, height)
  solidEyes(model)
  pattes(model, height)
  nus(model, textures, height)
  subject.__peau = peau(textures)
  subject.__nu = nu(model, textures)
  const leafy = model.materials.some((x) => /plante|tige/.test(typeMatiere(subject, x.name)))
  const planted = type === 'plumes' ? feathers(req, subject, subject.__nu) : null
  return {
    model,
    type,
    num: subject.__num ?? req.num,
    skin: subject.__peau,
    bare: subject.__nu,
    leaves: leafy ? plante(model, textures) : null,
    grey: type === 'gelee' ? greyLines(req) : [],
    feathers: planted?.list ?? [],
    beak: planted?.beak ?? null
  }
}
