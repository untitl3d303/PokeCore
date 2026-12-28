// Platine et HeartGold, ordinateurs : la console joue sur le meuble lui-même sa première animation (allumage) puis la
// seconde (extinction). Les meubles concernés sont ceux qui ont ces deux changements d'images ; leurs noms sont ceux de la ROM.
import type { DsHealArt, DsPcArt } from '../../../shared/dsHeal'
import type { NdsRom } from '../ndsRom'
import { instances } from './gen4AnimBlock'
import { areaOf } from './gen4Area'
import { dsHealArt, sheetOf } from './gen4HealArt'
import { blockAltitude } from './gen4Heights'
import { readMatrix, readZoneHeaders } from './gen4Maps'
import { modelName } from './gen4TileAnim'
import { zoneBlocks } from './gen4Zone'

const BLOCK = 512
const PC_NAME = /^(pc|table_l)\d/ // ordinateurs des Centres et portables posés sur un meuble

/** Positions en pixels depuis le coin de l'image de la carte. */
export function dsPcArts(rom: NdsRom, zone: number): DsPcArt[] {
  const header = readZoneHeaders(rom)[zone]
  if (!header) return []
  const m = readMatrix(rom, header.matrix)
  const own = zoneBlocks(m, zone)
  if (!own.length) return []
  const [ox, oz] = [Math.min(...own.map((b) => b.x)) * BLOCK, Math.min(...own.map((b) => b.z)) * BLOCK]
  const models = rom.narc(areaOf(rom, header.area).build)
  const out: DsPcArt[] = []
  for (const b of own) {
    const i = b.z * m.width + b.x
    for (const inst of instances(rom, m.lands[i], header.area, b.x * BLOCK + BLOCK / 2, b.z * BLOCK + BLOCK / 2, blockAltitude(m.altitudes?.[i]))) {
      const file = inst.p.prop === undefined ? undefined : models[inst.p.prop]
      if (!file?.length || !PC_NAME.test(modelName(file))) continue
      const on = sheetOf(rom, inst, 0)
      const off = on && sheetOf(rom, inst, 1)
      if (!on || !off) continue
      const { x, y, ...boot } = on
      const { x: _x, y: _y, ...shut } = off
      out.push({ tx: Math.floor((inst.pos[0] - ox) / 16), ty: Math.floor((inst.pos[2] - oz) / 16), x: x - ox, y: y - oz, on: boot, off: shut })
    }
  }
  return out
}

/** Images du Centre portées par la carte ; une image en moins ne doit pas priver le joueur de la carte. */
export function dsCentreArt(rom: NdsRom, zone: number): { dsHeal?: DsHealArt; dsPcs?: DsPcArt[] } {
  const safe = <T>(what: string, make: () => T): T | undefined => {
    try {
      return make()
    } catch (e) {
      console.error(`${what}, zone ${zone} :`, e)
      return undefined
    }
  }
  const pcs = safe('ordinateurs', () => dsPcArts(rom, zone))
  return { dsHeal: safe('machine de soin', () => dsHealArt(rom, zone)) ?? undefined, dsPcs: pcs?.length ? pcs : undefined }
}
