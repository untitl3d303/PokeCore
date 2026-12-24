// Exécution d'une commande du script ; renvoie vrai quand la machine doit attendre l'image suivante.
import { parseSpa } from '../dsEffect/spa'
import { ParticleSystem } from '../dsEffect/particles'
import { setupEmitter, type EmitterCtx } from './emitters'
import { runFunc } from './funcs'
import { runSpriteFunc } from './funcSprite'
import { jumpTarget, OP, type G4Cmd } from './script'
import { lerp } from './tasks'
import type { G4Sprite } from './types'
import type { G4Vm } from './vm'
import { homeOf } from './world'

function jump(vm: G4Vm, c: G4Cmd, arg: number): false {
  vm.at = jumpTarget(c, arg)
  return false
}

function pan(vm: G4Vm, p: number): number {
  return vm.attacker & 1 ? -p : p
}

export function exec(vm: G4Vm, c: G4Cmd): boolean {
  const a = c.args
  const req = vm.bundle.request
  switch (c.op) {
    case OP.delay:
      vm.wait = Math.max(0, (a[0] & 255) - 1)
      return a[0] > 0
    case OP.waitTasks: return vm.until(() => vm.tasks.length === 0)
    case OP.beginLoop:
      vm.loops.push({ left: a[0] & 255, at: c.next })
      return false
    case OP.endLoop: {
      const l = vm.loops.at(-1)
      if (!l) return false
      if (--l.left > 0) vm.at = l.at
      else vm.loops.pop()
      return false
    }
    case OP.end: return vm.end()
    case OP.se: vm.sounds.push({ at: vm.frame, id: a[0], pan: 0 }); return false
    case OP.sePan: vm.sounds.push({ at: vm.frame, id: a[0], pan: pan(vm, a[1]) }); return false
    case OP.seMove: case OP.seMoveRaw: case OP.seMove2:
      vm.sounds.push({ at: vm.frame, id: a[0], pan: c.op === OP.seMoveRaw ? a[1] : pan(vm, a[1]), panTo: c.op === OP.seMoveRaw ? a[2] : pan(vm, a[2]) })
      return false
    case OP.seLoop:
      for (let i = 0; i < Math.min(a[3], 32); i++) vm.sounds.push({ at: vm.frame + i * a[2], id: a[0], pan: pan(vm, a[1]) })
      return false
    case OP.seDelay: vm.sounds.push({ at: vm.frame + a[2], id: a[0], pan: pan(vm, a[1]) }); return false
    case OP.waitSe: return vm.until(() => vm.sounds.every((s) => s.at <= vm.frame))
    case OP.cry: vm.sounds.push({ at: vm.frame, id: 0, pan: pan(vm, a[1]), cry: vm.attacker }); return false
    case OP.waitCry: {
      const end = vm.frame + 30
      return vm.until(() => vm.frame >= end)
    }
    case OP.call:
      if (vm.stack.length < 8) vm.stack.push({ words: vm.words, at: c.next })
      return jump(vm, c, 0)
    case OP.ret: {
      const f = vm.stack.pop()
      if (!f) return vm.end()
      vm.words = f.words
      vm.at = f.at
      return false
    }
    case OP.setVar:
      if (a[0] >= 0 && a[0] < 10) vm.vars[a[0]] = a[1]
      return false
    case OP.resetVars: vm.vars.fill(0); return false
    case OP.jump: return jump(vm, c, 0)
    case OP.jumpIfEqual: return vm.vars[a[0]] === a[1] ? jump(vm, c, 2) : false
    case OP.jumpChanceOdd: return jump(vm, c, (req.effectChance ?? 0) & 1)
    case OP.jumpChance:
      if ((req.effectChance ?? 0) === a[0]) vm.at = c.next + a[1]
      return false
    case OP.jumpIfSide: return jump(vm, c, (a[0] === 1 ? vm.defender : vm.attacker) & 1 ? 1 : 2)
    case OP.jumpIfWeather: return jump(vm, c, req.weather ?? 0)
    case OP.jumpIfFriendly: return (vm.attacker & 1) === (vm.defender & 1) ? jump(vm, c, 0) : false
    case OP.switchBgExtra: case OP.switchBg: vm.bg.switch(a[0], a[1] & 0xffff, a[1] >>> 16, false); return false
    case OP.switchBgSides: vm.bg.switch(vm.defender & 1 ? a[0] : a[1], 0, 0, false); return false
    case OP.restoreBg: vm.bg.switch(a[0], a[1] & 0xffff, a[1] >>> 16, true); return false
    case OP.setBg: vm.bg.set(a[0]); return false
    case OP.setBgVar: vm.bg.setVar(a[0], a[1]); return false
    case OP.waitBg: return vm.until(() => !vm.bg.busy)
    case OP.waitBgPart: return vm.until(() => vm.bg.half)
    case OP.func:
      vm.vars = Array.from({ length: 10 }, (_, i) => a[2 + i] ?? 0)
      runFunc(vm, a[0])
      return false
    case OP.emitter: emitter(vm, a[0], 0, a[1], a[2]); return false
    case OP.emitterEx: emitter(vm, a[0], a[1], a[2], a[3]); return false
    case OP.emitterForMove: {
      const i: Record<string, number> = { '0.1': 0, '1.0': 3, '2.3': 2, '2.5': 0, '3.2': 5, '3.4': 3, '4.3': 0, '4.5': 1, '5.2': 3, '5.4': 4 }
      emitter(vm, a[0], 0, a[1 + (i[`${vm.type(vm.attacker)}.${vm.type(vm.defender)}`] ?? 0)], a[7])
      return false
    }
    case OP.emitterFriendly: {
      const i: Record<string, number> = { '2.4': 0, '3.5': 1, '4.2': 1, '5.3': 0 }
      emitter(vm, a[0], 0, a[1 + (i[`${vm.type(vm.attacker)}.${vm.type(vm.defender)}`] ?? 0)], a[5])
      return false
    }
    case OP.waitEmitters: return vm.until(() => !vm.particlesBusy)
    case OP.loadParticles: {
      const b = vm.bundle.particles[a[1]]
      if (!b) {
        vm.missing.add('particules ' + a[1])
        return false
      }
      let spa = vm.spas.get(a[1])
      if (!spa) vm.spas.set(a[1], (spa = parseSpa(b)))
      vm.systems.set(a[0], { sys: new ParticleSystem(spa, a[1]), flip: false, projection: 1, slots: new Map() })
      vm.wait = 1
      return true
    }
    case OP.unloadParticles: vm.systems.delete(a[0]); return false
    case OP.projection: {
      const s = vm.systems.get(a[0])
      if (s) s.projection = a[1]
      return false
    }
    case OP.cameraFlip: {
      const s = vm.systems.get(a[0])
      if (s) s.flip = a[1] !== 0
      return false
    }
    case OP.addSprite: addSprite(vm, a[1], a[0], a[2], a[3], a[4], a[5]); return false
    case OP.addSpriteFunc: {
      const s = addSprite(vm, vm.spriteId++, a[0], a[2], a[3], a[4], a[5])
      vm.vars = Array.from({ length: 10 }, (_, i) => a[9 + i] ?? 0)
      runSpriteFunc(vm, a[1], s)
      return false
    }
    case OP.freeSprites:
      for (const [id, s] of vm.sprites) if (s.manager === a[0]) vm.sprites.delete(id)
      return false
    case OP.monSpriteVisible: return false
    case 68: case 69: slide(vm, c.op === 68); return false // entrée / sortie glissée de l'attaquant
    default: return false // gestionnaires d'images, couches, mélange : rien à calculer ici
  }
}

function slide(vm: G4Vm, into: boolean): void {
  const b = vm.attacker
  const [hx, hy] = homeOf(b, vm.doubles)
  const out = vm.dir(b) > 0 ? -40 : 296
  if (into) vm.moveMon(b, out, hy)
  const next = lerp(into ? out : hx, into ? hx : out, hy, hy, 12)
  vm.start(() => {
    const p = next()
    if (p) vm.moveMon(b, p.x, p.y)
    return p !== null
  })
}

function addSprite(vm: G4Vm, id: number, manager: number, chr: number, pltt: number, cell: number, anim: number): G4Sprite & { manager: number; auto: boolean } {
  const p = vm.monAt(vm.defender)
  const s = {
    sheet: `${chr}.${pltt}.${cell}.${anim}`, anim: 0, frame: 0, time: 0, x: p.x, y: p.y, sx: 1, sy: 1, rot: 0, alpha: 1,
    visible: true, manager, auto: true
  }
  if (!vm.bundle.sheets[s.sheet]) vm.missing.add('image ' + s.sheet)
  vm.sprites.set(id, s)
  return s
}

function emitter(vm: G4Vm, slot: number, index: number, res: number, cb: number): void {
  // les réglages suivent la commande : on les consomme même si le système manque
  const extra = (): number[] => {
    if (vm.at >= vm.words.length || vm.words[vm.at] !== OP.extra) return []
    const n = vm.words[vm.at + 1]
    const out = Array.from(vm.words.subarray(vm.at + 2, vm.at + 2 + n))
    vm.at += 2 + n
    return out
  }
  const p = vm.systems.get(slot)
  const ctx: EmitterCtx = { attacker: vm.attacker, defender: vm.defender, type: (b) => vm.type(b), table: vm.bundle.positions, extra }
  if (p && p.sys.spa.resources[res]) {
    p.slots.set(index, p.sys.createEmitter(res, [0, 0, 0], (e) => setupEmitter(cb, e, ctx)))
    vm.lastSystem = slot
  } else {
    vm.missing.add('emetteur ' + res)
    while (extra().length) {
      /* rien */
    }
  }
}
