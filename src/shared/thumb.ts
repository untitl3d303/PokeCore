// Petit émulateur du processeur de la console (ARM7TDMI, mode Thumb) : exécute directement le code des
// comportements d'animation lus dans la ROM, au lieu de les réécrire à la main un par un.
// Mémoire : ROM (lecture seule), EWRAM 0x02000000 (256 Ko), IWRAM 0x03000000 (32 Ko), registres 0x04000000,
// palettes 0x05000000, VRAM 0x06000000 (96 Ko), OAM 0x07000000 ; le reste est ignoré.

export const ROM_BASE = 0x08000000
export const EWRAM = 0x02000000
export const IWRAM = 0x03000000
export const RETURN = 0x0ffffffe // adresse spéciale : « retour à l'appelant JavaScript »

export class Memory {
  ewram = new Uint8Array(0x40000)
  iwram = new Uint8Array(0x8000)
  io = new Uint8Array(0x400)
  pal = new Uint8Array(0x400)
  vram = new Uint8Array(0x18000)
  oam = new Uint8Array(0x400)
  constructor(public rom: Uint8Array) {}

  clear(): void {
    for (const b of [this.ewram, this.iwram, this.io, this.pal, this.vram, this.oam]) b.fill(0)
  }

  private region(a: number): [Uint8Array, number] | null {
    const top = a >>> 24
    if (top === 0x02) return [this.ewram, a & 0x3ffff]
    if (top === 0x03) return [this.iwram, a & 0x7fff]
    if (top === 0x04) return (a & 0xffffff) < 0x400 ? [this.io, a & 0x3ff] : null
    if (top === 0x05) return [this.pal, a & 0x3ff]
    if (top === 0x06) {
      const o = a & 0x1ffff
      return [this.vram, o >= 0x18000 ? o - 0x8000 : o]
    }
    if (top === 0x07) return [this.oam, a & 0x3ff]
    if (top >= 0x08 && top <= 0x0d) {
      const o = a & 0x1ffffff
      return o < this.rom.length ? [this.rom, o] : null
    }
    return null
  }
  r8(a: number): number {
    const r = this.region(a)
    return r ? r[0][r[1]] : 0
  }
  r16(a: number): number {
    return this.r8(a) | (this.r8(a + 1) << 8)
  }
  r32(a: number): number {
    return (this.r8(a) | (this.r8(a + 1) << 8) | (this.r8(a + 2) << 16) | (this.r8(a + 3) << 24)) >>> 0
  }
  w8(a: number, v: number): void {
    const t = a >>> 24
    if (t < 0x02 || t > 0x07) return
    const r = this.region(a)
    if (!r) return
    r[0][r[1]] = v & 255
    // octet haut de DMAxCNT_H (0xBB, 0xC7, 0xD3, 0xDF) avec « activer » : copie immédiate
    if (t === 0x04 && r[1] >= 0xbb && r[1] <= 0xdf && (r[1] - 0xbb) % 12 === 0 && v & 0x80) this.dma(r[1] - 0xbb + 0xb0)
  }

  // Transfert DMA « immédiat » (les DMA de VBlank / HBlank ne sont pas reproduits).
  private dma(base: number): void {
    const io = this.io
    const rd = (o: number): number => (io[o] | (io[o + 1] << 8) | (io[o + 2] << 16) | (io[o + 3] << 24)) >>> 0
    const ctl = io[base + 10] | (io[base + 11] << 8)
    io[base + 11] &= 0x7f
    if ((ctl >> 12) & 3) return
    const word = (ctl & 0x400) !== 0
    const step = word ? 4 : 2
    let count = io[base + 8] | (io[base + 9] << 8)
    if (count === 0) count = base === 0xd4 ? 0x10000 : 0x4000
    const dStep = [step, -step, 0, step][(ctl >> 5) & 3]
    const sStep = [step, -step, 0, step][(ctl >> 7) & 3]
    let s = rd(base)
    let d = rd(base + 4)
    for (let i = 0; i < count; i++, s += sStep, d += dStep) {
      if (word) this.w32(d, this.r32(s))
      else this.w16(d, this.r16(s))
    }
  }
  w16(a: number, v: number): void {
    this.w8(a, v)
    this.w8(a + 1, v >> 8)
  }
  w32(a: number, v: number): void {
    this.w8(a, v)
    this.w8(a + 1, v >> 8)
    this.w8(a + 2, v >> 16)
    this.w8(a + 3, v >> 24)
  }
}

const s8 = (v: number): number => (v << 24) >> 24
const s16 = (v: number): number => (v << 16) >> 16

export type Hook = (cpu: Cpu) => boolean // vrai : la fonction a été remplacée (résultat dans r0)

export class Cpu {
  r = new Uint32Array(16)
  n = false
  z = false
  c = false
  v = false
  steps = 0
  trace: number[] | null = null
  // Appelé avant d'entrer dans une fonction (BL, BX, BLX) : permet de la remplacer par du JavaScript.
  hook: ((addr: number, cpu: Cpu) => boolean) | null = null
  // Lectures de mémoire jamais écrites (diagnostic)
  constructor(public mem: Memory) {}

  private setNZ(v: number): void {
    this.n = (v & 0x80000000) !== 0
    this.z = (v >>> 0) === 0
  }
  private add(a: number, b: number, carry = 0): number {
    const sum = (a >>> 0) + (b >>> 0) + carry
    const res = sum >>> 0
    this.c = sum > 0xffffffff
    this.v = ((a ^ res) & (b ^ res) & 0x80000000) !== 0
    this.setNZ(res)
    return res
  }
  private sub(a: number, b: number, carry = 1): number {
    return this.add(a, ~b >>> 0, carry)
  }
  private cond(c: number): boolean {
    switch (c) {
      case 0: return this.z
      case 1: return !this.z
      case 2: return this.c
      case 3: return !this.c
      case 4: return this.n
      case 5: return !this.n
      case 6: return this.v
      case 7: return !this.v
      case 8: return this.c && !this.z
      case 9: return !this.c || this.z
      case 10: return this.n === this.v
      case 11: return this.n !== this.v
      case 12: return !this.z && this.n === this.v
      case 13: return this.z || this.n !== this.v
      default: return true
    }
  }
  private shift(kind: number, v: number, amt: number, setFlags = true): number {
    v >>>= 0
    if (amt === 0) return v
    let res = v
    switch (kind) {
      case 0: // lsl
        if (amt < 32) {
          if (setFlags) this.c = ((v >>> (32 - amt)) & 1) === 1
          res = (v << amt) >>> 0
        } else {
          if (setFlags) this.c = amt === 32 ? (v & 1) === 1 : false
          res = 0
        }
        break
      case 1: // lsr
        if (amt < 32) {
          if (setFlags) this.c = ((v >>> (amt - 1)) & 1) === 1
          res = v >>> amt
        } else {
          if (setFlags) this.c = amt === 32 ? (v >>> 31) === 1 : false
          res = 0
        }
        break
      case 2: // asr
        if (amt < 32) {
          if (setFlags) this.c = ((v >>> (amt - 1)) & 1) === 1
          res = ((v | 0) >> amt) >>> 0
        } else {
          if (setFlags) this.c = (v >>> 31) === 1
          res = (v | 0) < 0 ? 0xffffffff : 0
        }
        break
      default: {
        // ror
        const a = amt & 31
        if (a === 0) {
          if (setFlags) this.c = (v >>> 31) === 1
          res = v
        } else {
          res = ((v >>> a) | (v << (32 - a))) >>> 0
          if (setFlags) this.c = (res >>> 31) === 1
        }
      }
    }
    return res
  }

  // Appelle la fonction Thumb à `addr` avec des arguments ; rend r0. Arrête après maxSteps instructions.
  call(addr: number, args: number[] = [], maxSteps = 300000): number {
    for (let i = 0; i < 4; i++) this.r[i] = (args[i] ?? 0) >>> 0
    this.r[13] = IWRAM + 0x7f00
    this.r[14] = RETURN | 1
    // arguments supplémentaires sur la pile
    for (let i = 4; i < args.length; i++) {
      this.r[13] -= 4
    }
    for (let i = args.length - 1; i >= 4; i--) this.mem.w32(this.r[13] + (i - 4) * 4, args[i])
    if (this.hook && this.hook(addr & ~1, this)) return this.r[0] | 0
    this.r[15] = addr & ~1
    this.steps = 0
    this.run(maxSteps)
    return this.r[0] | 0
  }

  private enter(target: number, retTo: number): boolean {
    // fonction remplacée ? (le résultat est dans r0, on revient à retTo)
    if (this.hook && this.hook(target & ~1, this)) {
      this.r[15] = retTo & ~1
      return true
    }
    return false
  }

  run(maxSteps: number): void {
    const m = this.mem
    const r = this.r
    while (this.steps++ < maxSteps) {
      const pc = r[15]
      if ((pc & ~1) === (RETURN & ~1)) return
      if ((pc >>> 24) === 3 || (pc >>> 24) === 2 || pc < 0x08000000) throw new Error("exécution hors ROM " + pc.toString(16) + " depuis " + (this.trace ?? []).slice(-6).map((p) => p.toString(16)).join(","))
      if (this.trace) { this.trace.push(pc); if (this.trace.length > 40) this.trace.shift() }
      const h = m.r16(pc)
      let next = pc + 2
      const top = h >> 11
      if (top < 3) {
        // décalages immédiats
        const rd = h & 7
        const rs = (h >> 3) & 7
        const off = (h >> 6) & 31
        const kind = top
        const amt = off === 0 && kind !== 0 ? 32 : off
        const val = kind === 0 && off === 0 ? r[rs] : this.shift(kind, r[rs], amt)
        r[rd] = val
        this.setNZ(val)
      } else if (top === 3) {
        const rd = h & 7
        const rs = (h >> 3) & 7
        const opnd = (h >> 6) & 7
        const imm = h & 0x400
        const b = imm ? opnd : r[opnd]
        r[rd] = h & 0x200 ? this.sub(r[rs], b) : this.add(r[rs], b)
      } else if (top < 8) {
        const rd = (h >> 8) & 7
        const imm = h & 255
        switch ((h >> 11) & 3) {
          case 0: r[rd] = imm; this.setNZ(imm); break
          case 1: this.sub(r[rd], imm); break
          case 2: r[rd] = this.add(r[rd], imm); break
          default: r[rd] = this.sub(r[rd], imm)
        }
      } else if (top === 8) {
        if ((h & 0x400) === 0) {
          const rd = h & 7
          const rs = (h >> 3) & 7
          const a = r[rd]
          const b = r[rs]
          let res = 0
          let wr = true
          switch ((h >> 6) & 15) {
            case 0: res = (a & b) >>> 0; this.setNZ(res); break
            case 1: res = (a ^ b) >>> 0; this.setNZ(res); break
            case 2: res = this.shift(0, a, b & 255); this.setNZ(res); break
            case 3: res = this.shift(1, a, b & 255); this.setNZ(res); break
            case 4: res = this.shift(2, a, b & 255); this.setNZ(res); break
            case 5: res = this.add(a, b, this.c ? 1 : 0); break
            case 6: res = this.sub(a, b, this.c ? 1 : 0); break
            case 7: res = (b & 255) === 0 ? a : this.shift(3, a, b & 255); this.setNZ(res); break
            case 8: this.setNZ(a & b); wr = false; break
            case 9: res = this.sub(0, b); break
            case 10: this.sub(a, b); wr = false; break
            case 11: this.add(a, b); wr = false; break
            case 12: res = (a | b) >>> 0; this.setNZ(res); break
            case 13: res = Math.imul(a, b) >>> 0; this.setNZ(res); break
            case 14: res = (a & ~b) >>> 0; this.setNZ(res); break
            default: res = ~b >>> 0; this.setNZ(res)
          }
          if (wr) r[rd] = res
        } else {
          const op = (h >> 8) & 3
          const rd = (h & 7) | ((h >> 4) & 8)
          const rs = (h >> 3) & 15
          const sv = rs === 15 ? (pc + 4) >>> 0 : r[rs]
          if (op === 3) {
            const link = (h & 0x80) !== 0
            const target = sv
            if (link) r[14] = (pc + 2) | 1
            if (link && this.enter(target, pc + 2)) next = r[15]
            else next = target & ~1
          } else {
            const dv = rd === 15 ? (pc + 4) >>> 0 : r[rd]
            if (op === 0) {
              const res = (dv + sv) >>> 0
              if (rd === 15) next = res & ~1
              else r[rd] = res
            } else if (op === 1) this.sub(dv, sv)
            else if (rd === 15) next = sv & ~1
            else r[rd] = sv
          }
        }
      } else if (top === 9) {
        const rd = (h >> 8) & 7
        r[rd] = m.r32((((pc + 4) & ~3) + (h & 255) * 4) >>> 0)
      } else if (top < 12) {
        const rd = h & 7
        const addr = (r[(h >> 3) & 7] + r[(h >> 6) & 7]) >>> 0
        switch ((h >> 9) & 7) {
          case 0: m.w32(addr, r[rd]); break
          case 1: m.w16(addr, r[rd]); break
          case 2: m.w8(addr, r[rd]); break
          case 3: r[rd] = s8(m.r8(addr)) >>> 0; break
          case 4: r[rd] = m.r32(addr); break
          case 5: r[rd] = m.r16(addr); break
          case 6: r[rd] = m.r8(addr); break
          default: r[rd] = s16(m.r16(addr)) >>> 0
        }
      } else if (top < 16) {
        const rd = h & 7
        const rb = r[(h >> 3) & 7]
        const imm = (h >> 6) & 31
        const byte = (h & 0x1000) !== 0
        const addr = (rb + (byte ? imm : imm * 4)) >>> 0
        if (h & 0x800) r[rd] = byte ? m.r8(addr) : m.r32(addr)
        else if (byte) m.w8(addr, r[rd])
        else m.w32(addr, r[rd])
      } else if (top < 18) {
        const rd = h & 7
        const addr = (r[(h >> 3) & 7] + ((h >> 6) & 31) * 2) >>> 0
        if (h & 0x800) r[rd] = m.r16(addr)
        else m.w16(addr, r[rd])
      } else if (top < 20) {
        const rd = (h >> 8) & 7
        const addr = (r[13] + (h & 255) * 4) >>> 0
        if (h & 0x800) r[rd] = m.r32(addr)
        else m.w32(addr, r[rd])
      } else if (top < 22) {
        const rd = (h >> 8) & 7
        const imm = (h & 255) * 4
        r[rd] = h & 0x800 ? (r[13] + imm) >>> 0 : (((pc + 4) & ~3) + imm) >>> 0
      } else if (top < 24) {
        // 1011xxxx
        if ((h & 0xff00) === 0xb000) {
          const imm = (h & 127) * 4
          r[13] = h & 0x80 ? r[13] - imm : r[13] + imm
        } else if ((h & 0x0600) === 0x0400) {
          const pop = (h & 0x800) !== 0
          if (pop) {
            let sp = r[13]
            for (let i = 0; i < 8; i++)
              if (h & (1 << i)) {
                r[i] = m.r32(sp)
                sp += 4
              }
            if (h & 0x100) {
              next = m.r32(sp) & ~1
              sp += 4
            }
            r[13] = sp
          } else {
            let n = 0
            for (let i = 0; i < 9; i++) if (h & (1 << i)) n++
            let sp = r[13] - n * 4
            r[13] = sp
            for (let i = 0; i < 8; i++)
              if (h & (1 << i)) {
                m.w32(sp, r[i])
                sp += 4
              }
            if (h & 0x100) m.w32(sp, r[14])
          }
        } else throw new Error('Thumb : instruction inconnue ' + h.toString(16) + ' à ' + pc.toString(16))
      } else if (top < 26) {
        // ldmia / stmia
        const rb = (h >> 8) & 7
        let a = r[rb]
        const load = (h & 0x800) !== 0
        for (let i = 0; i < 8; i++)
          if (h & (1 << i)) {
            if (load) r[i] = m.r32(a)
            else m.w32(a, r[i])
            a += 4
          }
        if (!(load && (h & (1 << rb)))) r[rb] = a
      } else if (top < 28) {
        // branchement conditionnel / swi
        const c = (h >> 8) & 15
        if (c === 15) this.swi(h & 255)
        else if (c !== 14 && this.cond(c)) next = pc + 4 + s8(h & 255) * 2
      } else if (top === 28) {
        next = pc + 4 + (((h & 0x7ff) << 21) >> 20)
      } else if (top === 30 || top === 31) {
        if (top === 30) {
          // première moitié du BL : traitée avec la seconde
          const h2 = m.r16(pc + 2)
          const off = (((h & 0x7ff) << 21) >> 9) + ((h2 & 0x7ff) << 1)
          const target = (pc + 4 + off) >>> 0
          const ret = pc + 4
          r[14] = ret | 1
          if (this.enter(target, ret)) next = r[15]
          else next = target & ~1
        } else throw new Error('Thumb : demi-BL isolé à ' + pc.toString(16))
      } else {
        throw new Error('Thumb : instruction inconnue ' + h.toString(16) + ' à ' + pc.toString(16))
      }
      r[15] = next >>> 0
    }
    throw new Error('Thumb : trop d\'instructions (boucle ?)')
  }

  // Appels du BIOS utilisés par le code des animations.
  private swi(n: number): void {
    const r = this.r
    switch (n) {
      case 6: {
        const a = r[0] | 0
        const b = r[1] | 0
        const q = b === 0 ? 0 : Math.trunc(a / b)
        r[0] = q >>> 0
        r[1] = (b === 0 ? a : a - q * b) >>> 0
        r[3] = Math.abs(q) >>> 0
        break
      }
      case 7: {
        const a = r[1] | 0
        const b = r[0] | 0
        const q = b === 0 ? 0 : Math.trunc(a / b)
        r[0] = q >>> 0
        r[1] = (b === 0 ? a : a - q * b) >>> 0
        r[3] = Math.abs(q) >>> 0
        break
      }
      case 8:
        r[0] = Math.floor(Math.sqrt(r[0])) >>> 0
        break
      case 10: {
        // ArcTan2(x=r0, y=r1) -> angle 0..0xFFFF
        const ang = Math.atan2(s16(r[1]), s16(r[0]))
        r[0] = Math.round(((ang < 0 ? ang + 2 * Math.PI : ang) / (2 * Math.PI)) * 65536) & 0xffff
        break
      }
      case 11:
      case 12: {
        // CpuSet / CpuFastSet
        const src = r[0]
        const dst = r[1]
        const ctl = r[2]
        const count = ctl & 0x1fffff
        const fill = (ctl & 0x1000000) !== 0
        const word = n === 12 || (ctl & 0x4000000) !== 0
        for (let i = 0; i < count; i++) {
          const so = fill ? 0 : i * (word ? 4 : 2)
          if (word) this.mem.w32(dst + i * 4, this.mem.r32(src + so))
          else this.mem.w16(dst + i * 2, this.mem.r16(src + so))
        }
        break
      }
      case 0x0f: {
        // ObjAffineSet(src, dst, nombre, écart) : échelle x/y (8.8) + angle -> matrice pa/pb/pc/pd (rotation/zoom des sprites)
        const m = this.mem
        for (let i = 0; i < r[2]; i++) {
          const s = r[0] + i * 8
          const d = r[1] + i * r[3] * 4
          const sx = s16(m.r16(s))
          const sy = s16(m.r16(s + 2))
          const ang = ((m.r16(s + 4) >> 8) * 2 * Math.PI) / 256
          const sin = Math.round(Math.sin(ang) * 16384)
          const cos = Math.round(Math.cos(ang) * 16384)
          m.w16(d, (sx * cos) >> 14)
          m.w16(d + r[3], -(sx * sin) >> 14)
          m.w16(d + r[3] * 2, (sy * sin) >> 14)
          m.w16(d + r[3] * 3, (sy * cos) >> 14)
        }
        break
      }
      case 0x11:
      case 0x12:
        lz77(this.mem, r[0], r[1])
        break
      default:
        break
    }
  }
}

// LZ77UnCompWram / Vram du BIOS : en-tête 0x10 + taille sur 24 bits, puis blocs de 8 éléments.
export function lz77(mem: Memory, src: number, dst: number): void {
  const size = mem.r32(src) >>> 8
  let s = src + 4
  let n = 0
  while (n < size) {
    const flags = mem.r8(s++)
    for (let b = 0; b < 8 && n < size; b++) {
      if (flags & (0x80 >> b)) {
        const hi = mem.r8(s++)
        const lo = mem.r8(s++)
        const len = (hi >> 4) + 3
        const disp = (((hi & 15) << 8) | lo) + 1
        for (let k = 0; k < len && n < size; k++, n++) mem.w8(dst + n, mem.r8(dst + n - disp))
      } else mem.w8(dst + n++, mem.r8(s++))
    }
  }
}
