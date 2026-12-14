import type { AnimBgSetup } from '@shared/moveAnimTypes'
import type { Reader } from './gbaMaps'

// Ce que le combat prépare avant les animations à fond (BG), retrouvé par la STRUCTURE du code :
// - le réaffichage de l'écran de combat : InitBgsFromTemplates(0, gabarits des 4 fonds, 4), puis
//   SetBgAttribute(1 et 2, bloc de tuiles, 0) et ShowBg(0..3) ;
// - les tampons de tuiles / de carte des animations (Alloc puis SetBgTilemapBuffer(1 et 2, carte)) ;
// - gBattle_BG0_X .. gBattle_BG3_Y, recopiés dans les registres de défilement 0x10..0x1e.

const ram = (v: number): boolean => v >>> 24 === 2 || v >>> 24 === 3
const bl = (r: Reader, o: number): number => {
  const h1 = r.u16(o)
  const h2 = r.u16(o + 2)
  if ((h1 & 0xf800) !== 0xf000 || (h2 & 0xf800) !== 0xf800) return 0
  const off = (((h1 & 0x7ff) << 21) >> 9) | ((h2 & 0x7ff) << 1)
  return (0x08000000 + o + 4 + off) >>> 0
}
const lit = (r: Reader, o: number): number => r.u32(((o + 4) & ~3) + (r.u16(o) & 255) * 4)

interface ScreenInit {
  init: number
  templates: number
  setBgAttr: number
  showBg: number
}

// Réaffichage de l'écran de combat : bl F (F : InitBgsFromTemplates(0, gabarits, 4) ...) ;
// SetBgAttribute(1, 1, 0) ; SetBgAttribute(2, 1, 0) ; ShowBg(0) ; ShowBg(1)
export function findScreenInit(r: Reader): ScreenInit | null {
  const end = Math.min(r.rom.length, 0x1000000) - 40
  for (let o = 0; o < end; o += 2) {
    if (r.u16(o) !== 0x2001 || r.u16(o + 2) !== 0x2101 || r.u16(o + 4) !== 0x2200) continue
    const sa = bl(r, o + 6)
    if (!sa || r.u16(o + 10) !== 0x2002 || r.u16(o + 12) !== 0x2101 || r.u16(o + 14) !== 0x2200 || bl(r, o + 16) !== sa) continue
    const sb = bl(r, o + 22)
    if (!sb || r.u16(o + 20) !== 0x2000 || r.u16(o + 26) !== 0x2001 || bl(r, o + 28) !== sb) continue
    const f = bl(r, o - 4)
    if (!f) continue
    // dans F : ldr r1,=gabarits ; mov r0,#0 ; mov r2,#4 ; bl InitBgsFromTemplates
    for (let p = r.off(f); p < r.off(f) + 32; p += 2) {
      if ((r.u16(p) & 0xff00) !== 0x4900 || r.u16(p + 2) !== 0x2000 || r.u16(p + 4) !== 0x2204) continue
      const init = bl(r, p + 6)
      const t = lit(r, p)
      if (init && r.isPtr(t)) return { init, templates: t, setBgAttr: sa, showBg: sb }
    }
  }
  return null
}

export function findBuffers(r: Reader): { setTilemap: number; tilesPtr: number; mapPtr: number } | null {
  const end = Math.min(r.rom.length, 0x1000000) - 16
  for (let o = 0; o < end; o += 2) {
    // mov r0,#1 ; bl S ; ldr r1,[r4] ; mov r0,#2 ; bl S
    if (r.u16(o) !== 0x2001 || r.u16(o + 6) !== 0x6821 || r.u16(o + 8) !== 0x2002) continue
    const s = bl(r, o + 2)
    if (!s || bl(r, o + 10) !== s) continue
    const ptrs: number[] = []
    for (let b = o - 2; b > o - 40 && ptrs.length < 2; b -= 2) if ((r.u16(b) & 0xff00) === 0x4c00 && ram(lit(r, b))) ptrs.push(lit(r, b))
    if (ptrs.length === 2) return { setTilemap: s, mapPtr: ptrs[0], tilesPtr: ptrs[1] }
  }
  // Émeraude (BattleInitBgsAndWindows, cas de l'arène) : ldr r4,=carte ; ldr r1,[r4] ; mov r0,#1 ; bl S ; ldr r1,[r4] ; mov r0,#2 ; bl S.
  // Les deux tampons sont deux pointeurs voisins : tuiles puis carte.
  for (let o = 12; o < end; o += 2) {
    if (r.u16(o) !== 0x6821 || r.u16(o + 2) !== 0x2001 || r.u16(o + 8) !== 0x6821 || r.u16(o + 10) !== 0x2002) continue
    const s = bl(r, o + 4)
    if (!s || bl(r, o + 12) !== s) continue
    for (let b = o - 2; b > o - 12; b -= 2) {
      if ((r.u16(b) & 0xff00) === 0x4c00 && ram(lit(r, b))) return { setTilemap: s, mapPtr: lit(r, b), tilesPtr: lit(r, b) - 4 }
    }
  }
  return null
}

export function findScroll(r: Reader): number {
  const end = Math.min(r.rom.length, 0x1000000) - 8
  for (let o = 0; o < end; o += 2) {
    if (r.u16(o) !== 0x2010) continue
    const vars: number[] = []
    let p = o
    for (let reg = 0x10; reg <= 0x1e; reg += 2) {
      let ok = false
      for (let k = 0; k < 12; k++, p += 2) {
        if (r.u16(p) !== 0x2000 + reg) continue
        for (let b = 2; b <= 8; b += 2)
          if ((r.u16(p - b) & 0xf800) === 0x4800 && ram(lit(r, p - b))) {
            vars.push(lit(r, p - b))
            break
          }
        ok = true
        p += 2
        break
      }
      if (!ok) break
    }
    if (vars.length === 8 && vars.every((v, i) => v === vars[0] + i * 2)) return vars[0]
  }
  return 0
}

export function findAnimBgSetup(r: Reader): AnimBgSetup | null {
  const tpl = findScreenInit(r)
  const buf = findBuffers(r)
  const scroll = findScroll(r)
  if (!tpl || !buf || !scroll) return null
  const h = (v: number): string => (v >>> 0).toString(16)
  return {
    init: h(tpl.init),
    templates: h(tpl.templates),
    setTilemap: h(buf.setTilemap),
    tilesPtr: h(buf.tilesPtr),
    mapPtr: h(buf.mapPtr),
    scroll: h(scroll),
    showBg: h(tpl.showBg),
    setBgAttr: h(tpl.setBgAttr)
  }
}
