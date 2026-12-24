// Baies de Platine lues dans la ROM : données des 64 baies et plants garnis au début de la partie.
// Les règles (pousse, arrosage, paillis) sont dans shared/sinnohBerries.
import { itemToDs } from '../../../shared/sinnohItems'
import { BERRY_COUNT, FIRST_BERRY_DS, type BerryGrowth, type BerryStart } from '../../../shared/sinnohBerries'
import type { NdsRom } from '../ndsRom'
import { readGen4Items } from './gen4Items'

export interface BerryData extends BerryGrowth {
  size: number // millimètres
  firmness: number // 1 très tendre à 5 extrêmement dure
  flavors: [number, number, number, number, number] // épicé, sec, sucré, amer, acide
  smoothness: number // douceur (lissé du Poffin)
}

const BERRY_NARC = 'itemtool/itemdata/nuts_data.narc'
const RECORD = 12

/** Indice = numéro de baie - 1 (baie 1 = objet DS 149). */
export function readBerryData(rom: NdsRom): BerryData[] {
  const files = rom.narc(BERRY_NARC)
  if (files.length !== BERRY_COUNT || files.some((f) => f.length !== RECORD)) throw new Error('données des baies introuvables')
  return files.map((f) => ({
    size: f.readUInt16LE(0),
    firmness: f[2],
    baseYield: f[3],
    stageHours: f[4],
    drain: f[5],
    flavors: [f[6], f[7], f[8], f[9], f[10]],
    smoothness: f[11]
  }))
}

/** Plants du début de partie (indice = numéro de plant), d'après la table déjà lue par gen4Items. */
export function berryStarts(rom: NdsRom): BerryStart[] {
  return readGen4Items(rom).berries.map((b) => ({ berry: itemToDs(b.item) - FIRST_BERRY_DS + 1, yield: b.qty }))
}
