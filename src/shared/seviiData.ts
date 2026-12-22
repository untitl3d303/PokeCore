// Passage des données des Îles Sevii entre le processus principal et le jeu, par le canal des specials existant.
import { TRIANGLE_SPOTS, type DeoxysData } from './eventIslands'

export const SEVII_API = { menu: 0x1f10, deoxys: 0x1f11 } // appels internes, pas des specials du jeu

export function seviiPack(d: DeoxysData): Record<number, number> {
  return Object.fromEntries([...d.palettes.flat(), ...d.coords.flat(), ...d.caps].map((v, i) => [i, v]))
}
export function seviiUnpack(v: Record<number, number>): DeoxysData {
  const at = (i: number): number => v[i] ?? 0
  const c = TRIANGLE_SPOTS * 16
  const s = c + TRIANGLE_SPOTS * 2
  return {
    palettes: Array.from({ length: TRIANGLE_SPOTS }, (_, i) => Array.from({ length: 16 }, (_, k) => at(i * 16 + k))),
    coords: Array.from({ length: TRIANGLE_SPOTS }, (_, i): [number, number] => [at(c + i * 2), at(c + i * 2 + 1)]),
    caps: Array.from({ length: TRIANGLE_SPOTS - 1 }, (_, i) => at(s + i))
  }
}
