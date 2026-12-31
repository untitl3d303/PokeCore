// Jeux DS : certains personnages attendent dans un coin plein de la carte qu'un script les place (rival d'une ville).
// La console ne les montre jamais là ; on ne les dessine donc pas tant que le script ne les a pas déplacés.
// Rangé = entouré de cases pleines (ou du vide), une place que les scripts changent, et personne à qui parler
// (sauf tout au bord : un guichet ou une porte peut aussi être entouré de murs). Purement visuel.
import type { ScriptIR } from './scriptIr'

export interface ParkedInput {
  width: number
  height: number
  collision: ArrayLike<number>
  objects?: readonly { localId: number; graphicsId: number; x: number; y: number; script: number }[]
  sprites?: Record<number, { still?: boolean }>
  scriptIr?: Pick<ScriptIR, 'scripts'> | null
}

export function parkedNpcs(map: ParkedInput): Set<number> {
  const placed = new Set<unknown>()
  for (const list of Object.values(map.scriptIr?.scripts ?? {})) for (const ins of list) if (ins[0] === 'dsobjpos') placed.add(ins[1])
  const { width, height } = map
  const solid = (x: number, y: number): boolean => x < 0 || y < 0 || x >= width || y >= height || map.collision[y * width + x] === 1
  const out = new Set<number>()
  for (const o of map.objects ?? []) {
    if (!placed.has(o.localId) || map.sprites?.[o.graphicsId]?.still) continue
    const edge = o.x <= 0 || o.y <= 0 || o.x >= width - 1 || o.y >= height - 1
    if (o.script !== 0 && !edge) continue
    let shut = true
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) shut &&= solid(o.x + dx, o.y + dy)
    if (shut) out.add(o.localId)
  }
  return out
}
