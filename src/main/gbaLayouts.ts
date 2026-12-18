// Mises en page de carte changées par un script (setmaplayoutindex : Route 111 sans la Tour Mirage). Le numéro de
// mise en page indexe la table des mises en page de la ROM (pointeurs, numéro - 1), retrouvée par structure : le
// numéro de mise en page de l'en-tête d'une carte (u16 en +0x12) et le pointeur de sa mise en page donnent l'adresse
// du pointeur dans la table. Chaque mise en page voulue est comparée à celle de la carte : seules les cases qui
// diffèrent sont gardées (bloc, collision, comportement), le jeu les remplace case par case à l'exécution.
import type { LayoutCell } from '@shared/maps'
import { renderMap, type Reader } from './gbaMaps'

const HEADER_LAYOUT_ID = 0x12

function validLayoutPtr(r: Reader, p: number): boolean {
  if (!r.isPtr(p)) return false
  const o = r.off(p)
  const w = r.u32(o)
  const h = r.u32(o + 4)
  return w >= 1 && h >= 1 && w <= 500 && h <= 500 && [8, 12, 16, 20].every((k) => r.isPtr(r.u32(o + k)))
}

// Pointeur de la mise en page `id` : table lue autour du pointeur de l'en-tête donné.
export function layoutPtrById(r: Reader, header: number, id: number): number | null {
  const own = r.u32(header)
  const ownId = r.u16(header + HEADER_LAYOUT_ID)
  if (ownId < 1 || id < 1) return null
  for (let a = 0; a + 4 <= r.rom.length; a += 4) {
    if (r.u32(a) !== own) continue
    const base = a - (ownId - 1) * 4
    if (base < 0) continue
    const p = r.u32(base + (id - 1) * 4)
    // table plausible : entrées voisines aussi des mises en page
    if (validLayoutPtr(r, p) && validLayoutPtr(r, r.u32(base)) && validLayoutPtr(r, r.u32(base + 4))) return p
  }
  return null
}

const mapOf = (r: Reader, ptr: number): { width: number; height: number; at: number } => {
  const o = r.off(ptr)
  return { width: r.u32(o), height: r.u32(o + 4), at: r.off(r.u32(o + 12)) }
}

// Cases qui changent quand la carte passe à la mise en page `id` ; null = même taille impossible / introuvable.
export function layoutCells(r: Reader, header: number, id: number): LayoutCell[] | null {
  const ptr = layoutPtrById(r, header, id)
  if (ptr === null) return null
  const here = mapOf(r, r.u32(header))
  const there = mapOf(r, ptr)
  if (here.width !== there.width || here.height !== there.height) return null
  const alt = renderMap(r, header, [], ptr)
  if (!alt) return null
  const cells: LayoutCell[] = []
  for (let i = 0; i < here.width * here.height; i++) {
    const a = r.u16(here.at + i * 2)
    const b = r.u16(there.at + i * 2)
    if (a === b) continue
    cells.push({ x: i % here.width, y: Math.floor(i / here.width), id: b & 0x3ff, coll: alt.collision[i], attr: alt.wildAttr[i] })
  }
  return cells
}
