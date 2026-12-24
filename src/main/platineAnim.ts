// Données des animations de combat de Platine pour l'écran de combat (cache borné, rien sur le disque).
// Les octets sont recopiés : le clonage vers la fenêtre emporterait sinon toute l'archive autour.
import type { G4Bundle, G4Request } from '../shared/gen4Effect/types'
import type { G4BallData } from '../shared/gen4Effect/ball'
import type { NdsRom } from './nds/ndsRom'
import { openGen4 } from './nds/hgss/hgssRom'
import { loadGen4Anims, type G4Anims } from './nds/gen4/gen4MoveScript'
import { loadGen4Ball } from './nds/gen4/gen4BattleBalls'

const KEPT = 24
let open: { path: string; rom: NdsRom; anims: G4Anims } | null = null
const cache = new Map<string, G4Bundle | (G4BallData & { positions: Int32Array })>()

function use(path: string): NonNullable<typeof open> {
  if (open?.path === path) return open
  closePlatineAnim()
  const rom = openGen4(path)
  return (open = { path, rom, anims: loadGen4Anims(rom) })
}

function keep<T extends G4Bundle | (G4BallData & { positions: Int32Array })>(key: string, make: () => T): T {
  const hit = cache.get(key) as T | undefined
  if (hit) cache.delete(key)
  const value = hit ?? make()
  cache.set(key, value)
  if (cache.size > KEPT) cache.delete(cache.keys().next().value!)
  return value
}

const copies = <K extends string | number>(files: Record<K, Uint8Array>): Record<K, Uint8Array> =>
  Object.fromEntries(Object.entries<Uint8Array>(files).map(([k, b]) => [k, new Uint8Array(b)])) as Record<K, Uint8Array>

/** Attaque (ou effet général avec `common`) ; null si l'animation manque ou ne se lit pas. */
export function platineAnim(path: string, req: G4Request): G4Bundle | null {
  try {
    const { anims } = use(path)
    const bundle = keep('m' + JSON.stringify([req.move, !!req.common, req.attacker, req.defender, req.doubles]), () => {
      const b = anims.bundle(req)
      return { ...b, scripts: copies(b.scripts), particles: copies(b.particles) }
    })
    return { ...bundle, request: req }
  } catch (e) {
    console.error('animation Platine :', e)
    return null
  }
}

export function platineBall(path: string, item: number): (G4BallData & { positions: Int32Array }) | null {
  try {
    const { rom, anims } = use(path)
    return keep('b' + item, () => {
      const d = loadGen4Ball(rom, item)
      return { ...d, burst: new Uint8Array(d.burst), effect: new Uint8Array(d.effect), positions: anims.positions }
    })
  } catch (e) {
    console.error('Ball Platine :', e)
    return null
  }
}

export function closePlatineAnim(): void {
  open?.rom.close()
  open = null
  cache.clear()
}
