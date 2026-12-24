// Arène d'Écorcia : les fils des chariots. La table (12 stations, 4 positions de leviers) est retrouvée par sa
// forme dans les modules de code de la ROM, puis chaque « chariot n » d'un script reçoit ses cases d'arrivée.
import { sinnohFlag } from '../../../shared/sinnohFlags'
import type { ObjectEvent } from '../../../shared/maps'
import { sinnohMapId } from '../../../shared/sinnoh'
import type { JohtoRide } from '../../../shared/johtoDecor'
import { SINNOH_LOOK } from '../../../shared/sinnohLooks'
import { ROM_BASE, type IrInstr, type ScriptIR } from '../../../shared/scriptIr'
import { JOHTO_RIDE_X, JOHTO_RIDE_Y } from '../../../shared/sinnohRun/johtoGyms'
import { overlayAddress, overlayCount, readOverlay } from '../ndsOverlay'
import type { NdsRom } from '../ndsRom'

const STATIONS = 12
const WAYS = 4

/** Trajet par station puis par position des leviers (null : pas de fil), du départ à l'arrivée. */
export type Routes = (JohtoRide | null)[][]

function routesIn(code: Buffer, base: number): Routes | null {
  const offset = (p: number, size: number): number => (p >= base && p - base + size <= code.length && p % 4 === 0 ? p - base : -1)
  for (let at = 0; at + STATIONS * 4 <= code.length; at += 4) {
    const rows: Routes = []
    let used = 0
    while (rows.length < STATIONS) {
      const row = offset(code.readUInt32LE(at + rows.length * 4), WAYS * 8)
      if (row < 0) break
      const ways: (JohtoRide | null)[] = []
      while (ways.length < WAYS) {
        const rec = row + ways.length * 8
        const [length, to, points] = [code.readUInt16LE(rec), code.readUInt16LE(rec + 2), code.readUInt32LE(rec + 4)]
        if (!length && !to && !points) ways.push(null)
        else if (length >= 2 && length <= 16 && to < STATIONS && offset(points, length * 4) >= 0) {
          const from = offset(points, length * 4)
          const path = Array.from({ length }, (_, i): [number, number] => [code.readUInt16LE(from + i * 4), code.readUInt16LE(from + i * 4 + 2)])
          // le fil est rangé de la plus petite station vers la plus grande
          ways.push({ to, path: to < rows.length ? path.reverse() : path })
        } else break
      }
      if (ways.length < WAYS) break
      used += ways.filter((w) => w !== null).length
      rows.push(ways)
    }
    if (rows.length === STATIONS && used >= STATIONS * 2) return rows
  }
  return null
}

const cache = new WeakMap<NdsRom, Routes>()

export function readSpiderRoutes(rom: NdsRom): Routes {
  let got = cache.get(rom)
  for (let id = 0; !got && id < overlayCount(rom); id++) got = routesIn(readOverlay(rom, id), overlayAddress(rom, id)) ?? undefined
  if (!got) throw new Error('fils des chariots introuvables')
  cache.set(rom, got)
  return got
}

const BLOCKER = SINNOH_LOOK + 349 // bloqueur invisible

/** Carmin : chaque « barrière n » reçoit ses trois bloqueurs (rang du bas = 0), qui s'écartent comme dans le jeu. */
export function johtoGates(objects: ObjectEvent[], scripts: ScriptIR['scripts']): ScriptIR['scripts'] {
  if (!Object.values(scripts).some((list) => list.some((i) => i[0] === 'jolock'))) return scripts
  const stops = objects.filter((o) => o.graphicsId === BLOCKER)
  const rows = [...new Set(stops.map((o) => o.y))].sort((a, b) => b - a).map((y) => stops.filter((o) => o.y === y).sort((a, b) => a.x - b.x))
  const moved = (row: number): number[] => (rows[row] ?? []).flatMap((o, i) => [o.localId, o.x, o.y, i < 2 ? -2 : 2])
  return Object.fromEntries(Object.entries(scripts).map(([k, list]) => [k, list.map((i): IrInstr => (i[0] === 'jolock' ? ['jolock', i[1], i[2], ...moved(i[1] as number)] : i))]))
}

const ICE_BLOCK = SINNOH_LOOK + 406 // apparence « bloc de glace »

export const johtoIceBlocks = (objects: { localId: number; graphicsId: number }[]): number[] => objects.filter((o) => o.graphicsId === ICE_BLOCK).map((o) => o.localId)

// Route de Glace : les quatre rochers d'en haut ont chacun leur double en bas, caché jusqu'à la chute (drapeau + 4).
const FIRST_ROCK = sinnohFlag(490)
const falls = (o: ObjectEvent): boolean => !!o.pushable && !!o.flag && o.flag >= FIRST_ROCK && o.flag < FIRST_ROCK + 4

/** Rochers qui tombent et cases des trous (les cases à script de cette salle) ; rien ailleurs. */
export function johtoRockHoles(objects: ObjectEvent[], coords: { x: number; y: number }[]): { objects: ObjectEvent[]; boulderHoles?: [number, number][] } {
  if (!objects.some(falls)) return { objects }
  return { objects: objects.map((o) => (falls(o) ? { ...o, reveal: o.flag! + 4 } : o)), boulderHoles: coords.map((c) => [c.x, c.y]) }
}

/** Scripts d'une zone avec les arrivées des chariots ; la station n est la case à script qui appelle le chariot n. */
export function johtoGymScripts(rom: NdsRom, zone: number, coords: { x: number; y: number; script: number }[], ir: ScriptIR): ScriptIR {
  const stations = new Map<number, { x: number; y: number }>()
  const riding: string[] = []
  for (const c of coords) {
    const key = String(c.script - ROM_BASE)
    const ride = ir.scripts[key]?.find((i) => i[0] === 'joride')
    if (!ride) continue
    stations.set(ride[1] as number, c)
    riding.push(key)
  }
  if (!riding.length) return ir
  const routes = readSpiderRoutes(rom)
  const { group, index } = sinnohMapId(zone)
  const scripts = { ...ir.scripts }
  for (const key of riding) {
    scripts[key] = scripts[key].flatMap((i): IrInstr[] => {
      if (i[0] !== 'joride') return [i]
      const cells = routes[i[1] as number].flatMap((ride) => {
        const at = ride ? stations.get(ride.to) : undefined
        return at ? [at.x, at.y, ride!.to] : [-1, -1, -1]
      })
      return [['joride', i[1], ...cells], ['warp', group, index, 255, JOHTO_RIDE_X, JOHTO_RIDE_Y]]
    })
  }
  return { ...ir, scripts }
}
