import type { AnimEngine } from './animEngine'

// Dessin des fonds (BG) des animations à partir de la mémoire vidéo émulée : registres BGxCNT,
// tuiles 4 bits en VRAM, carte, palettes affichées (gPlttBufferFaded) et défilement gBattle_BGx_X/Y.
// Mélange (BLDCNT / BLDALPHA) et fenêtre « forme du sprite » (OBJ window) réduits à l'essentiel.

export interface BgLayer {
  n: number // numéro du fond (1 ou 2 : fonds des animations)
  prio: number
  rgba: Uint8ClampedArray // W x H, couleur 0 transparente
  alpha: number // 0..1 (mélange BLDALPHA)
  objWindow: boolean // visible seulement dans la forme d'un sprite (fenêtre OBJ)
}

const s16 = (v: number): number => (v << 16) >> 16

function color(c: number, out: Uint8ClampedArray, o: number): void {
  out[o] = ((c & 31) * 255) / 31
  out[o + 1] = (((c >> 5) & 31) * 255) / 31
  out[o + 2] = (((c >> 10) & 31) * 255) / 31
  out[o + 3] = 255
}

// Alpha du mélange : eva / 16 (la 2e cible, déjà à l'écran, garde le reste).
export function blendAlpha(e: AnimEngine): number {
  const a = e.gpuReg(0x52)
  return Math.min(16, a & 31) / 16
}

// Sprites semi-transparents : mélangés seulement s'il y a une 2e cible dans BLDCNT.
export function spriteAlpha(e: AnimEngine): number {
  return e.gpuReg(0x50) & 0x3f00 ? blendAlpha(e) : 1
}

// Effet ligne par ligne en cours (gScanlineEffect) : registre visé et valeur de chaque ligne de l'écran.
export function scanlineReg(e: AnimEngine, H: number): { reg: number; values: Uint16Array } | null {
  const s = e.scanline
  if (!s || !e.lineBufs || !e.mem.r8(s + 21)) return null
  const dest = e.mem.r32(s + 8)
  if (dest >>> 24 !== 4) return null
  const buf = e.lineBufs + (e.mem.r8(s + 20) & 1) * 0x780
  const values = new Uint16Array(H)
  for (let y = 0; y < H; y++) values[y] = e.mem.r16(buf + y * 2)
  return { reg: dest & 0x3ff, values }
}

// Carte de 2 écrans : 1er écran rempli sur 32 x 20 tuiles, 2e vide.
function halfFilled(vram: Uint8Array, screen: number): boolean {
  const ent = (c: number, r: number): number => {
    const at = screen + (c >> 5) * 0x800 + (r * 32 + (c & 31)) * 2
    return at + 1 < vram.length ? vram[at] | (vram[at + 1] << 8) : 0
  }
  for (let r = 0; r < 20; r++) for (let c = 0; c < 32; c++) if (!ent(c, r)) return false
  for (let r = 0; r < 20; r++) for (let c = 32; c < 64; c++) if (ent(c, r)) return false
  return true
}

// Fond plein écran (30 x 20 tuiles remplies, colonnes suivantes vides, ex. Psyko) : période horizontale
// en tuiles pour le prolonger en écran large sans couture (30 = l'image entière répétée) ; 0 = carte normale.
function screenPeriod(vram: Uint8Array, screen: number, cols: number): number {
  const ent = (c: number, r: number): number => {
    const at = screen + (c >> 5) * 0x800 + (r * 32 + (c & 31)) * 2
    return at + 1 < vram.length ? vram[at] | (vram[at + 1] << 8) : 0
  }
  for (let r = 0; r < 20; r++) for (let c = 0; c < 30; c++) if (!ent(c, r)) return 0
  for (let r = 0; r < 20; r++) for (let c = 30; c < cols; c++) if (ent(c, r)) return 0
  for (let p = 1; p < 30; p++) {
    let ok = true
    for (let r = 0; r < 20 && ok; r++) for (let c = 0; c + p < 30; c++) if (ent(c, r) !== ent(c + p, r)) { ok = false; break }
    if (ok) return p
  }
  return 30
}

// x0 : abscisse écran de la 1re colonne (négative en écran large : les cartes de fond se répètent, comme sur la console)
export function renderBg(e: AnimEngine, n: number, W: number, H: number, lineX?: Uint16Array, lineY?: Uint16Array, x0 = 0): Uint8ClampedArray | null {
  const m = e.mem
  const cnt = e.gpuReg(0x08 + n * 2)
  if (cnt & 0x80) return null // 256 couleurs : pas utilisé par les animations
  const chars = ((cnt >> 2) & 3) * 0x4000
  const screen = ((cnt >> 8) & 31) * 0x800
  const size = (cnt >> 14) & 3
  const size512 = size === 1 || size === 3
  const tall = size === 2 || size === 3
  const scroll = e.g.bg?.scroll ?? 0
  const sx = scroll ? s16(m.r16(scroll + n * 4)) : 0
  const sy = scroll ? s16(m.r16(scroll + n * 4 + 2)) : 0
  const pal = e.palFaded
  const out = new Uint8ClampedArray(W * H * 4)
  const vram = m.vram
  const large = x0 !== 0 || W > 240
  const period = large ? screenPeriod(vram, screen, size512 ? 64 : 32) : 0
  // carte de 64 colonnes dont seule la 1re moitié est remplie (ex. Onde Boréale) : en écran large, on la répète
  // tous les 256 pixels au lieu de montrer la moitié vide sur les côtés
  const wide = size512 && !(size === 1 && large && !period && halfFilled(vram, screen))
  let any = false
  for (let y = 0; y < H; y++) {
    const py = (y + (lineY ? s16(lineY[y]) : sy)) & (tall ? 511 : 255)
    const lx = lineX ? s16(lineX[y]) : sx
    for (let x = 0; x < W; x++) {
      const raw = x + x0 + lx
      let px = raw & (wide ? 511 : 255)
      if (period && px >> 3 >= 30) px = ((((raw >> 3) % period) + period) % period) * 8 + (raw & 7)
      const block = (px >> 8) + (py >> 8) * (wide ? 2 : 1)
      const at = screen + block * 0x800 + (((py & 255) >> 3) * 32 + ((px & 255) >> 3)) * 2
      if (at + 1 >= vram.length) continue
      const ent = vram[at] | (vram[at + 1] << 8)
      const tx = ent & 0x400 ? 7 - (px & 7) : px & 7
      const ty = ent & 0x800 ? 7 - (py & 7) : py & 7
      const t = chars + (ent & 0x3ff) * 32 + ty * 4 + (tx >> 1)
      if (t >= vram.length) continue
      const ci = tx & 1 ? vram[t] >> 4 : vram[t] & 15
      if (ci === 0) continue
      const ca = (ent >> 12) * 32 + ci * 2
      const c = pal ? m.r16(pal + ca) : m.pal[ca] | (m.pal[ca + 1] << 8)
      color(c, out, (y * W + x) * 4)
      any = true
    }
  }
  return any ? out : null
}

// Fonds 1 et 2 (ceux des animations), du plus loin au plus proche.
export function animBgLayers(e: AnimEngine, W: number, H: number, x0 = 0): BgLayer[] {
  if (!e.g.bg) return []
  const disp = e.gpuReg(0x00)
  const bld = e.gpuReg(0x50)
  const winOut = e.gpuReg(0x4a)
  const out: BgLayer[] = []
  const line = scanlineReg(e, H)
  for (const n of [2, 1]) {
    // registre d'affichage jamais réglé (combat simulé) : les fonds remplis sont visibles
    if (disp & 0x0f00 && !(disp & (0x100 << n))) continue
    const lineX = line?.reg === 0x10 + n * 4 ? line.values : undefined
    const lineY = line?.reg === 0x12 + n * 4 ? line.values : undefined
    const rgba = renderBg(e, n, W, H, lineX, lineY, x0)
    if (!rgba) continue
    const blended = (bld & (1 << n)) !== 0 && ((bld >> 6) & 3) === 1
    // transparence ligne par ligne (ex. vague de Surf) : mise dans la couche alpha de chaque ligne
    if (blended && line?.reg === 0x52) {
      for (let y = 0; y < H; y++) {
        const a = Math.round((Math.min(16, line.values[y] & 31) / 16) * 255)
        for (let x = 0; x < W; x++) {
          const o = (y * W + x) * 4 + 3
          if (rgba[o]) rgba[o] = a
        }
      }
      out.push({ n, prio: e.gpuReg(0x08 + n * 2) & 3, rgba, alpha: 1, objWindow: false })
      continue
    }
    const objWindow = (disp & 0x8000) !== 0 && !(winOut & (1 << n)) && (winOut & (0x100 << n)) !== 0
    out.push({ n, prio: e.gpuReg(0x08 + n * 2) & 3, rgba, alpha: blended ? blendAlpha(e) : 1, objWindow })
  }
  return out.sort((a, b) => b.prio - a.prio)
}

// Côté du monstre qui sert de fenêtre OBJ : sprite du jeu en mode « fenêtre » (objMode 2), sinon l'attaquant.
export function objWindowSide(e: AnimEngine): 0 | 1 {
  const vm = e.vm
  if (!vm) return 0
  for (let i = 0; i < 64; i++) {
    const base = e.g.sprites + i * 68
    if (!(e.mem.r8(base + 62) & 1) || ((e.mem.r8(base + 1) >> 2) & 3) !== 2) continue
    const x = s16(e.mem.r16(base + 32)) + s16(e.mem.r16(base + 36))
    const y = s16(e.mem.r16(base + 34)) + s16(e.mem.r16(base + 38))
    const d = (s: 0 | 1): number => Math.hypot(vm.ctx.center(s).x - x, vm.ctx.center(s).y - y)
    return d(0) <= d(1) ? 0 : 1
  }
  return vm.ctx.attacker
}
