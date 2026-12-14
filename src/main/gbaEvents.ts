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
    }
  }
  return events
}

// Tous les pointeurs de scripts d'une carte (racines pour le décodeur).
export function eventScriptRoots(e: MapEvents): number[] {
  const out = [...e.coords.map((c) => c.script), ...e.bgs.map((b) => b.script)]
  const s = e.scripts
  if (s.transition) out.push(s.transition)
  if (s.load) out.push(s.load)
  if (s.resume) out.push(s.resume) // ON_RESUME (sols fendus de la Grotte Granite, Piste Cyclable) : joué à l'arrivée
  out.push(...s.frame.map((t) => t.script), ...s.warp.map((t) => t.script))
  return out.filter((p) => p !== 0)
}
