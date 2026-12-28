// Une pièce du décor net demandée par la fenêtre (arguments vérifiés ici).
import { join } from 'path'
import { SHARP_TILES, sharpOptions, type SharpImages } from '@shared/sharpDecor'
import { sharpBytes } from './decorPreview'
import { dsDecorSource } from './dsDecorSource'
import { isHgss } from './nds/hgss/hgssRom'
import { SEABREAK_DIR, isSeabreakZone } from './nds/gen4/sinnohSeabreak'
import { hasGymWater } from './nds/gen4/gen4GymWater'
import { getSharpPiece, getSharpRelief } from './nds/gen4/sinnohSharp'
import { loadSave } from './saveStore'

const corner = (v: unknown): v is number => Number.isInteger(v) && Math.abs(v as number) <= 4096 && (v as number) % SHARP_TILES === 0
const byte = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 0xffff

/** Relief d'une pièce (Platine, cartes à brouillard) ; échelle 1 admise (décor « Console », ou ébauche). */
export async function sinnohRelief(group: unknown, index: unknown, at: unknown, options: unknown): Promise<Uint8Array | null> {
  const spot = (at ?? {}) as { tx?: unknown; ty?: unknown }
  if (!byte(group) || !byte(index) || !corner(spot.tx) || !corner(spot.ty)) return null
  try {
    const src = await dsDecorSource(group, index)
    if (!src || isHgss(src.rom)) return null
    return await getSharpRelief(src.path, src.cacheDir, src.zone, { tx: spot.tx, ty: spot.ty }, sharpOptions(options) ?? { scale: 1, aa: (options as { aa?: unknown } | null)?.aa === true, ground: 0 })
  } catch (e) {
    console.error(`relief ${group}-${index} :`, e)
    return null
  }
}

export async function sinnohSharp(group: unknown, index: unknown, at: unknown, options: unknown): Promise<SharpImages | null> {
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
    if (!piece) return null
    // Verchamps : ce qui passe devant les personnages change avec l'eau (dsGym.art.relief)
    return sharpBytes(!isHgss(src.rom) && hasGymWater(src.rom, src.zone) ? { ...piece, top: null } : piece)
  } catch (e) {
    console.error(`décor net ${group}-${index} :`, e)
    return null
  }
}
