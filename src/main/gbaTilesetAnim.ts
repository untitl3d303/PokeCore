import { Cpu, EWRAM, IWRAM, Memory } from '@shared/thumb'
import { gameProfileOf, type Reader } from './gbaMaps'

// Animations de décor (eau, rives, fleurs, lave, ventilateurs...). Le jeu recopie à des moments précis des images de
// tuiles dans la mémoire vidéo : chaque tileset a une fonction d'initialisation (champ « callback » de son en-tête,
// pointeur impair vers du code Thumb) qui installe une fonction « à chaque image » appelée avec un compteur de temps.
// On exécute ce vrai code dans l'émulateur et on note chaque copie vers la mémoire vidéo (source dans la ROM, adresse de
// destination, taille) : on obtient pour chaque animation la liste exacte (moment, image) sur un cycle complet.

export interface TileAnimEvent {
  t: number // numéro d'image (60 par seconde) à laquelle l'image est copiée
  frame: Uint8Array // tuiles brutes copiées (4 bits par pixel, 32 octets par tuile)
}

export interface TileAnim {
  tile: number // première tuile animée, dans la numérotation du tileset (0 = première tuile de ce tileset)
  count: number // nombre de tuiles
  events: TileAnimEvent[]
}

export interface TilesetAnimation {
  cycle: number // longueur du cycle, en images (compteur maximum du jeu)
  anims: TileAnim[]
}

const NUM_TILES_IN_PRIMARY = 640
const cache = new WeakMap<Reader, Map<number, TilesetAnimation | null>>()

// Pointeur de fonction « à chaque image » et compteur maximum : ce sont les seules valeurs que l'init écrit
// (le maximum est un u16 situé 8 octets avant le pointeur, vérifié sur les 7 tilesets animés de la ROM FR).
// Émeraude, tileset secondaire : son compteur maximum recopie celui du primaire (InitTilesetAnim_Rustboro... :
// sSecondaryTilesetAnimCounterMax = sPrimaryTilesetAnimCounterMax), qui vaut 0 ici (primaire non initialisé) :
// on prend 256, le maximum que posent les initialisations des tilesets primaires d'Émeraude.
const EM_PRIMARY_MAX = 256

function installedCallback(mem: Memory, copiesPrimaryMax = false): { fn: number; max: number } | null {
  let found: { fn: number; max: number } | null = null
  for (const [base, arr] of [[IWRAM, mem.iwram], [EWRAM, mem.ewram]] as const) {
    for (let i = 8; i < arr.length; i += 4) {
      const v = mem.r32(base + i)
      if (v >>> 24 === 8 && (v & 1) === 1) found = { fn: v, max: mem.r16(base + i - 8) || (copiesPrimaryMax ? EM_PRIMARY_MAX : 0) }
    }
  }
  return found && found.max > 0 && found.max <= 4096 ? found : null
}

function oddPtrAt(r: Reader, o: number, at: number[]): number {
  return at.map((a) => r.u32(o + a)).find((v) => r.isPtr(v) && (v & 1) === 1) ?? 0
}

// Animations de code d'un tileset (offset de son en-tête dans la ROM) ; null si le tileset n'en a pas.
export function tilesetAnimation(r: Reader, tilesetOffset: number, secondary: boolean): TilesetAnimation | null {
  let perRom = cache.get(r)
  if (!perRom) cache.set(r, (perRom = new Map()))
  const key = tilesetOffset
  if (perRom.has(key)) return perRom.get(key) ?? null
  let out: TilesetAnimation | null = null
  try {
    out = run(r, oddPtrAt(r, tilesetOffset, [16, 20]), secondary)
  } catch {
    out = null // code illisible pour l'émulateur : décor fixe
  }
  perRom.set(key, out)
  return out
}

function run(r: Reader, init: number, secondary: boolean): TilesetAnimation | null {
  if (!init) return null
  const mem = new Memory(r.rom)
  const cpu = new Cpu(mem)
  cpu.call(init & ~1 | 1, [])
  const cb = installedCallback(mem, secondary && gameProfileOf(r).engine === 'emerald')
  if (!cb) return null
  const byDest = new Map<string, TileAnim>()
  let now = 0
  cpu.hook = (_addr, c) => {
    // copie vers la mémoire vidéo : r0 = source (ROM), r1 = destination (0x06......), r2 = taille en octets
    if (c.r[1] >>> 24 !== 6 || c.r[0] >>> 24 !== 8 || c.r[2] === 0 || c.r[2] % 32 !== 0) return false
    const dest = (c.r[1] - 0x06000000) / 32
    const tile = secondary ? dest - gameProfileOf(r).primaryTiles : dest // 640 Rouge Feu, 512 Émeraude
    if (tile < 0) return true
    const src = r.off(c.r[0])
    const size = c.r[2]
    const k = `${tile}:${size}`
    let a = byDest.get(k)
    if (!a) byDest.set(k, (a = { tile, count: size / 32, events: [] }))
    a.events.push({ t: now, frame: Uint8Array.from(r.rom.subarray(src, src + size)) })
    return true
  }
  for (now = 0; now < cb.max; now++) cpu.call(cb.fn, [now])
  const anims = [...byDest.values()].filter((a) => new Set(a.events.map((e) => Buffer.from(e.frame).toString('latin1'))).size > 1)
  return anims.length ? { cycle: cb.max, anims } : null
}
