import { secretBaseEntryScript } from './gbaSecretBase'
import type { BgEvent, CoordEvent, MapEvents, TableScript } from '@shared/mapEvents'
import type { Reader } from './gbaMaps'

function s16(r: Reader, o: number): number {
  const v = r.u16(o)
  return v & 0x8000 ? v - 0x10000 : v
}

function readTable(r: Reader, ptr: number): TableScript[] {
  if (!r.isPtr(ptr)) return []
  const out: TableScript[] = []
  for (let o = r.off(ptr); out.length < 64; o += 8) {
    const v = r.u16(o)
    if (v === 0) break
    out.push({ var: v, value: r.u16(o + 2), script: r.u32(o + 4) })
  }
  return out
}

// Lit les cases déclencheurs, les panneaux et les scripts de carte (en-tête de carte : +4 événements, +8 scripts).
export function readMapEvents(r: Reader, header: number): MapEvents {
  const events: MapEvents = { coords: [], bgs: [], scripts: { frame: [], warp: [] } }
  const evPtr = r.u32(header + 4)
  if (r.isPtr(evPtr)) {
    const ev = r.off(evPtr)
    const coordCount = r.u8(ev + 2)
    const bgCount = r.u8(ev + 3)
    const coordPtr = r.u32(ev + 12)
    const bgPtr = r.u32(ev + 16)
    if (coordCount > 0 && r.isPtr(coordPtr)) {
      for (let i = 0; i < coordCount; i++) {
        const o = r.off(coordPtr) + i * 16
        const c: CoordEvent = { x: s16(r, o), y: s16(r, o + 2), trigger: r.u16(o + 6), value: r.u16(o + 8), script: r.u32(o + 12) }
        events.coords.push(c)
      }
    }
    if (bgCount > 0 && r.isPtr(bgPtr)) {
      for (let i = 0; i < bgCount; i++) {
        const o = r.off(bgPtr) + i * 12
        const kind = r.u8(o + 5)
        const bg: BgEvent = { x: s16(r, o), y: s16(r, o + 2), kind, script: 0 }
        if (kind === 7) {
          bg.item = r.u16(o + 8)
          bg.flag = r.u8(o + 10)
        } else if (kind === 8) {
          bg.secretBase = r.u32(o + 8) // numéro de base (pas un script) ; le script d'entrée est trouvé par sa forme
          bg.script = secretBaseEntryScript(r)
        } else {
          bg.script = r.u32(o + 8)
        }
        events.bgs.push(bg)
      }
    }
  }
  const sp = r.u32(header + 8)
  if (r.isPtr(sp)) {
    for (let o = r.off(sp); ; o += 5) {
      const type = r.u8(o)
      if (type === 0 || o > r.off(sp) + 50) break
      const ptr = r.u32(o + 1)
      // Types vérifiés sur la ROM : 1, 3 et 5 = scripts, 2 et 4 = tables (var, valeur, script). 7 ignoré.
      if (type === 1) events.scripts.load = ptr
      else if (type === 2) events.scripts.frame = readTable(r, ptr)
      else if (type === 3) events.scripts.transition = ptr
      else if (type === 4) events.scripts.warp = readTable(r, ptr)
      else if (type === 5) events.scripts.resume = ptr
      else if (type === 6) events.scripts.diveWarp = ptr
    }
  }
  if (events.coords.length + events.bgs.length > 0) {
    const near = findCruiseEnd(r, [...events.coords.map((c) => c.script), ...events.bgs.map((b) => b.script)])
    if (near) events.scripts.cruiseEnd = near
  }
  return events
}

// Script de fin de traversee (CountSSTidalStep -> SSTidalCorridor_EventScript_ReachedStepCount) : appele par le code, il n'est dans aucune table.
// Trouve par sa forme (comparaison de VAR_SS_TIDAL_STATE 0x40B4 a 2 = depart de Port-Marine, puis a 7 = mi-chemin, 2 sauts conditionnels)
// et gardee seulement pour la carte dont les propres scripts suivent de moins de 0x100 octets (le couloir du bateau : la source les place apres).
const cruiseHits = new WeakMap<Buffer, number[]>()
function findCruiseEnd(r: Reader, roots: number[]): number | undefined {
  let hits = cruiseHits.get(r.rom)
  if (!hits) {
    hits = []
    if (r.rom.toString('latin1', 0xac, 0xaf) === 'BPE') {
      const pat = Buffer.from([0x21, 0xb4, 0x40, 2, 0, 0x06, 1])
      for (let o = r.rom.indexOf(pat); o >= 0; o = r.rom.indexOf(pat, o + 1)) {
        if (r.rom[o + 11] === 0x21 && r.rom[o + 12] === 0xb4 && r.rom[o + 13] === 0x40 && r.rom[o + 14] === 7) hits.push(o)
      }
    }
    cruiseHits.set(r.rom, hits)
  }
  const first = hits[0]
  if (first === undefined) return undefined
  return roots.some((p) => r.isPtr(p) && r.off(p) - first >= 0 && r.off(p) - first < 0x100) ? 0x08000000 + first : undefined
}

// Tous les pointeurs de scripts d'une carte (racines pour le décodeur).
export function eventScriptRoots(e: MapEvents): number[] {
  const out = [...e.coords.map((c) => c.script), ...e.bgs.map((b) => b.script)]
  const s = e.scripts
  if (s.transition) out.push(s.transition)
  if (s.load) out.push(s.load)
  if (s.diveWarp) out.push(s.diveWarp)
  if (s.cruiseEnd) out.push(s.cruiseEnd)
  if (s.resume) out.push(s.resume) // ON_RESUME (sols fendus de la Grotte Granite, Piste Cyclable) : joué à l'arrivée
  out.push(...s.frame.map((t) => t.script), ...s.warp.map((t) => t.script))
  return out.filter((p) => p !== 0)
}
