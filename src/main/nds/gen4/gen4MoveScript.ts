// Rassemble, pour une attaque ou un effet de Platine, les scripts et les images que la machine va lire.
import type { NdsRom } from '../ndsRom'
import { overlayCount, readOverlay } from '../ndsOverlay'
import { allCommands, OP, wordsOf } from '../../../shared/gen4Effect/script'
import type { G4Bundle, G4Request } from '../../../shared/gen4Effect/types'
import { effectSheet, findBgTable, findStatTable, moveBg } from './gen4MoveGfx'

export const MOVE_SCRIPTS = 'wazaeffect/we.arc'
export const COMMON_SCRIPTS = 'wazaeffect/we_sub.narc'
export const PARTICLES = 'wazaeffect/effectdata/waza_particle.narc'
export const MOVE_COUNT = 468 // attaques 1 à 467

/** Places des camps (6 types x 12 usages x 2 projections), trouvées par leur forme dans le code. */
export function findPositions(rom: NdsRom): Int32Array {
  const SIZE = 6 * 12 * 2
  for (let id = 0; id < overlayCount(rom); id++) {
    const b = readOverlay(rom, id)
    for (let o = 0; o + SIZE * 12 <= b.length; o += 4) {
      let bad = 0
      let i = 0
      for (; i < SIZE && bad <= 6; i++) {
        const x = b.readInt32LE(o + i * 12)
        const y = b.readInt32LE(o + i * 12 + 4)
        const z = b.readInt32LE(o + i * 12 + 8)
        if (Math.abs(x) > 0x6000 || Math.abs(y) > 0x4000 || Math.abs(z) > 0x3000) break
        const want = ((i / 24) & 1 ? 1 : -1) * (((i % 24) >> 1) === 10 ? -1 : 1)
        if (Math.sign(x) !== want) bad++
      }
      if (i === SIZE && bad <= 6) return Int32Array.from({ length: SIZE * 3 }, (_, k) => b.readInt32LE(o + k * 4))
    }
  }
  throw new Error('table des places introuvable')
}

export interface G4Anims {
  positions: Int32Array
  bundle(req: G4Request): G4Bundle
}

export function loadGen4Anims(rom: NdsRom): G4Anims {
  const positions = findPositions(rom)
  const bgTable = findBgTable(rom)
  const statTable = findStatTable(rom)
  return {
    positions,
    bundle(request) {
      const common = request.common ?? false
      const file = rom.narc(common ? COMMON_SCRIPTS : MOVE_SCRIPTS)[request.move]
      if (!file?.length) throw new Error('animation absente')
      const out: G4Bundle = { request, scripts: { [(common ? 's' : 'm') + request.move]: file }, particles: {}, sheets: {}, bgs: {}, overlays: {}, positions }
      const bg = (id: number): void => {
        if (!out.bgs[id] && bgTable[id]) out.bgs[id] = moveBg(rom, bgTable[id])
      }
      const sheet = (ids: number[]): void => {
        const key = ids.join('.')
        if (out.sheets[key]) return
        try {
          out.sheets[key] = effectSheet(rom, ids[0], ids[1], ids[2], ids[3])
        } catch {
          // image illisible : la machine la signalera comme manquante
        }
      }
      for (const c of allCommands(wordsOf(file))) {
        const a = c.args
        if (c.op === OP.loadParticles) {
          const p = rom.narc(PARTICLES)[a[1]]
          if (p?.length) out.particles[a[1]] = p
        } else if (c.op === OP.func && (a[0] === 44 || a[0] === 45)) bg(a[2])
        else if (c.op === OP.func && a[0] >= 80 && a[0] <= 83) {
          const row = statTable[a[2]]
          if (row) out.overlays[a[2]] ??= moveBg(rom, [...row, row[2]]).img
        } else if (c.op === OP.switchBg || c.op === OP.switchBgExtra || c.op === OP.setBg) bg(a[0])
        else if (c.op === OP.switchBgSides) bg(a[0]), bg(a[1])
        else if (c.op === OP.addSprite || c.op === OP.addSpriteFunc) sheet(a.slice(2, 6))
      }
      return out
    }
  }
}
