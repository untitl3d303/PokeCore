// Une pièce du décor net demandée par la fenêtre (arguments vérifiés ici).
import { join } from 'path'
import { SHARP_TILES, sharpOptions } from '@shared/sharpDecor'
import { dsDecorSource } from './dsDecorSource'
import { isHgss } from './nds/hgss/hgssRom'
import { SEABREAK_DIR, isSeabreakZone } from './nds/gen4/sinnohSeabreak'
import { getSharpPiece } from './nds/gen4/sinnohSharp'
import { loadSave } from './saveStore'

const corner = (v: unknown): v is number => Number.isInteger(v) && Math.abs(v as number) <= 4096 && (v as number) % SHARP_TILES === 0
const byte = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 0xffff

export async function sinnohSharp(group: unknown, index: unknown, at: unknown, options: unknown): Promise<{ png: Uint8Array; top: Uint8Array | null } | null> {
  const spot = (at ?? {}) as { tx?: unknown; ty?: unknown }
  const o = sharpOptions(options)
  if (!byte(group) || !byte(index) || !corner(spot.tx) || !corner(spot.ty) || !o) return null
  try {
    const src = await dsDecorSource(group, index)
    if (!src) return null
    let cacheDir = src.cacheDir
    // stèle gravée : même choix que la carte affichée (route 224 « chemin ouvert »)
    if (!src.park && !isHgss(src.rom) && isSeabreakZone(src.rom, src.zone) && (await loadSave()).sinnohSeabreak) cacheDir = join(cacheDir, SEABREAK_DIR)
    const piece = await getSharpPiece(src.path, cacheDir, src.zone, { tx: spot.tx, ty: spot.ty }, o)
    return piece && { png: new Uint8Array(piece.png), top: piece.top && new Uint8Array(piece.top) }
  } catch (e) {
    console.error(`décor net ${group}-${index} :`, e)
    return null
  }
}
