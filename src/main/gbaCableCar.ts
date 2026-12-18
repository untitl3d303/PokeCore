// Téléphérique (Route 112 <-> Mont Chimnée, Émeraude) : le special CableCarWarp (numéro 154 d'Émeraude) pose la destination :
// deux appels SetWarpDestination(groupe, carte, _, x, y) dans la fonction, le 1er quand VAR_0x8004 est non nul (vers la
// gare de la Route 112), le 2e sinon (vers celle du Mont Chimnée). Valeurs lues dans le code, jamais écrites ici.
import { thumbCalls } from '@shared/romScan'
import { EM_CABLE_CAR_WARP } from '@shared/hoennScenes'
import { createReader, type Reader } from './gbaMaps'
import { specialFunc } from './romSpecials'
import { activeRomPath } from './romStore'
import { readFile } from 'fs/promises'

export interface CableDest {
  group: number
  map: number
  x: number
  y: number
}

const BASE = 0x08000000

// y : l'appel passe son 5e argument par la pile (« movs rN,#y ; str rN,[sp] » juste avant l'appel).
function stackArg(r: Reader, from: number, call: number): number | null {
  for (let o = call - 2; o >= from && o >= call - 24; o -= 2) {
    const ins = r.u16(o)
    if ((ins & 0xff00) !== 0x9000) continue // str rN,[sp,#0]
    const prev = r.u16(o - 2)
    if ((prev & 0xf800) === 0x2000) return prev & 0xff // movs rN,#imm
  }
  return null
}

// towardRoute : VAR_0x8004 non nul = descente vers la gare de la Route 112, sinon montée vers celle du Mont Chimnée.
export function readCableDest(r: Reader, towardRoute: boolean): CableDest | null {
  const fn = specialFunc(r, EM_CABLE_CAR_WARP)
  if (fn === null) return null
  const calls = thumbCalls(r.rom, BASE + fn, 60).calls
  const c = calls[towardRoute ? 0 : 1]
  if (!c || c.args[0] === null || c.args[1] === null || c.args[3] === null) return null
  const y = stackArg(r, fn, c.at - BASE)
  if (y === null) return null
  return { group: c.args[0], map: c.args[1], x: c.args[3], y }
}

let cached: { path: string; reader: Reader } | null = null
export async function cableCarDest(towardRoute: boolean): Promise<CableDest | null> {
  const path = await activeRomPath()
  if (!path) return null
  if (cached?.path !== path) cached = { path, reader: createReader(await readFile(path)) }
  return readCableDest(cached.reader, towardRoute)
}
