// Commandes « d'écran » de la machine d'effets DS : caméra, particules, monstres, fond, acteurs 2D, sons.
// Chaque commande renvoie vm.ret (vrai = l'image s'arrête là), sauf ParticleLoad qui attend toujours.
import type { EffectCmd } from './script'
import type { DsEffectVm } from './vm'
import { presetPose } from './vmCamera'
import { emitParam, EMIT, OFFSET, projectToScreen, VmParticles, type EmitParam } from './vmEmitters'
import { newFade } from './vmScreen'
import { defaultPos, targetPosition, targetPositions, CODE } from './vmPlace'
import { MOVE, type V3 } from './vmTween'

const fx = (v: number): number => Math.round(v * 4096)

export function runCommand(vm: DsEffectVm, c: EffectCmd): boolean {
  const a = c.args
  const s = vm.scene
  const mons = vm.mons
  const each = (code: number, f: (pos: number) => void): void => targetPositions(s, code).forEach(f)
  const slotOf = (id: number): number => vm.parts.find(VmParticles.ballFile(id, vm.battle.ball ?? 4))
  const sideOf = (code: number): number => {
    if (code === 0) return -128
    if (code === 1) return 127
    if (code === 2) return 0
    return targetPosition(s, code) & 1 ? 127 : -128
  }
  switch (c.op) {
    case 0: {
      // CameraMovePreset : type, préréglage, images, attente, frein
      if (vm.variable(56)) break
      // préréglages « repos » (défaut, places, vue large) : les monstres repasseront à plat après l'attente caméra
      if ([8, 14, 15, 16, 17].includes(a[1])) vm.cameraReset = true
      else vm.depth = vm.camDepth
      const pose = presetPose(s, a[1], vm.cameraSaved)
      if (!pose) break
      if (pose.kind === 'wide' && vm.cameraReset) scaleAll(vm, fx(0.65), fx(0.725), a[2], a[3]), (vm.monsScaled = true)
      if (pose.kind === 'default' && vm.monsScaled) scaleAll(vm, 4096, 4096, a[2], a[3]), (vm.monsScaled = false)
      if (a[0] === 0) vm.camera.set(pose.pos, pose.target)
      else if (a[0] === 1) vm.camera.moveTo(pose.pos, pose.target, a[2], a[3], a[4])
      break
    }
    case 1: {
      const pos: V3 = [a[1], a[2], a[3]]
      const target: V3 = [a[4], a[5], a[6]]
      vm.depth = vm.camDepth
      if (a[0] === 0) vm.camera.set(pos, target)
      else if (a[0] === 1) vm.camera.moveTo(pos, target, a[7], a[8], a[9])
      else if (a[0] === 2) {
        const cur = vm.camera
        vm.camera.moveTo(add(cur.pos, pos), add(cur.target, target), a[7], a[8], a[9])
      }
      break
    }
    case 2: {
      vm.depth = vm.camDepth
      if (a[0] === 0) {
        const r = vm.camera.rotated(a[1], a[2])
        vm.camera.set(r.pos, r.target)
      } else if (a[0] === 1) {
        const r = vm.camera.rotated(a[1], a[2])
        vm.camera.moveTo(r.pos, r.target, a[3], a[4], a[5])
      }
      break
    }
    case 3:
      vm.camera.shake(a[0], a[1], a[3], a[4], a[5])
      break
    case 4:
      if (a[1] === 0) vm.depth = vm.camDepth = a[0] === 1
      break
    case 5:
      vm.cameraSaved = { pos: [...vm.camera.pos], target: [...vm.camera.target] }
      vm.setVar(54, 1)
      break
    case 6: {
      // ParticleLoad : attend toujours une image, deux si le fichier est nouveau
      if (vm.parts.loadFile(VmParticles.ballFile(a[0], vm.battle.ball ?? 4))) vm.native = () => true
      return true
    }
    case 7:
    case 8:
    case 9:
    case 10:
      addEmitters(vm, c.op, a)
      break
    case 11: {
      const i = slotOf(a[0])
      if (i >= 0) vm.parts.slots[i] = null
      break
    }
    case 12:
    case 13:
    case 14:
    case 15:
      moveEmitter(vm, c.op, a)
      break
    case 16:
    case 17: {
      const i = slotOf(a[0])
      if (i < 0) break
      if (c.op === 17) vm.parts.setOrtho(i)
      vm.parts.orbit(s, i, a[1], a.slice(2), c.op === 17)
      break
    }
    case 18:
      each(a[0], (p) => mons.movePosition(p, a[1], [a[2], a[3], 0], a[4], a[5], a[6]))
      break
    case 19: {
      const count = a[7] >> 12
      if (count) each(a[0], (p) => mons.circle(p, a[1], a[2], a[3], a[4], a[5] >> 12, a[6] >> 12, count, a[8]))
      break
    }
    case 20:
      each(a[0], (p) => mons.shake(p, a[1], a[2], a[3], a[4], a[5]))
      break
    case 21:
      each(a[0], (p) => mons.moveVec(p, 'scaleOff', a[1], [a[2], a[3], 4096], a[4], a[5], a[6]))
      break
    case 22:
      each(a[0], (p) => mons.moveScalar(p, 'rot', a[1], a[2], a[3], a[4], a[5]))
      break
    case 23:
      each(a[0], (p) => mons.moveScalar(p, 'alpha', a[1], a[2], a[3], a[4], a[5]))
      break
    case 24:
      each(a[0], (p) => mons.moveScalar(p, 'mosaic', a[1], a[2], a[3], a[4], a[5]))
      break
    case 25:
      each(a[0], (p) => mons.blink(p, a[1], a[2], a[3] || 1))
      break
    case 26: // « SetVanish » des macros : en vrai, pause de l'animation du monstre
      each(a[0], (p) => {
        const m = mons.get(p)
        if (m) m.pause = a[1]
      })
      break
    case 27:
      each(a[0], (p) => mons.fade(p, a[1], a[2], a[3], a[4]))
      break
    case 28: // « SetMode » : visibilité ; 5 = tout rétablir
      if (a[1] === 5) mons.restoreAll()
      else each(a[0], (p) => mons.vanish(p, a[1]))
      break
    case 29: // « SetValue » : ombre cachée
      each(a[0], (p) => {
        const m = mons.get(p)
        if (m) m.noShadow = a[1] !== 0
      })
      break
    case 30: // « ScaleTo » : taille de l'ombre
      each(a[0], (p) => mons.moveVec(p, 'shadowScale', a[1], [a[2], a[3], 4096], a[4], a[5], a[6]))
      break
    case 31: // « GaugeHide » : retire le monstre
      each(a[0], (p) => {
        const m = mons.get(p)
        if (m) m.removed = true
      })
      break
    case 32: {
      // SetTrainer : dresseur (type, -1 = valeur courante) à la place 8-13
      const pos = targetPosition(s, a[1])
      if (pos >= 8 && pos < 14) mons.addTrainer(pos, a[0] === -1 ? vm.value : a[0], [a[2], a[3], a[4]])
      break
    }
    case 33: {
      const m = mons.get(a[0])
      if (m) (m.anim = 1), mons.movePosition(a[0], a[1], [a[2], a[3], a[4]], a[5], a[6], a[7])
      break
    }
    case 34: {
      const m = mons.get(a[0])
      if (m) m.anim = a[1]
      break
    }
    case 35: {
      const m = mons.get(a[0])
      if (m) m.removed = true
      break
    }
    case 36:
      vm.screen.loadBg(a[0])
      break
    case 37:
      vm.screen.moveBg(targetPosition(s, CODE.attacker), a[0], a[1], a[2], a[3], a[4], a[5])
      break
    case 38:
      vm.screen.startWave(a[0], a[1], a[2], a[3], a[4], a[5])
      break
    case 39:
      vm.screen.startPalAnim(a[0], vm.files.palAnim?.(a[0]) ?? null, a[1])
      break
    case 40:
      if (vm.screen.bg) vm.screen.bg.priority = a[0]
      break
    case 41:
      vm.screen.alpha = a[2]
      break
    case 42: {
      const [t, evy, end, wait, color] = a
      const f = (): ReturnType<typeof newFade> => newFade(evy, end, wait, color)
      if (t === 0 || t === 2 || t === 4) vm.screen.stageFade = f()
      if (t === 1 || t === 2 || t === 4) vm.screen.fieldFade = f()
      if (t === 3 || t === 4) vm.screen.bgPalFade = f()
      break
    }
    case 43: {
      const h = vm.screen.hide
      const v = a[1] !== 0
      if (a[0] === 0) h.stage = v
      else if (a[0] === 1) h.field = v
      else if (a[0] === 2) h.bg3 = v
      else if (a[0] === 3 || a[0] === 4) h.stageSide[a[0] - 3] = v
      break
    }
    case 44:
      vm.screen.startWindow(a)
      break
    case 45:
      vm.screen.addActor(a[0], { file: a[1], ball: null, target: targetPosition(s, a[2]), offset: [a[3], a[4], 0], pos: actorAt(vm, a[2], a[3], a[4]), scale: [a[5] || 4096, a[6] || 4096, 4096] })
      break
    case 46:
    case 47:
      vm.screen.moveActor(a[0], c.op === 46 ? 'pos' : 'scale', a[1], a[2], a[3], a[4], a[5], a[6])
      break
    case 48: {
      const ac = vm.screen.actors[a[0]]
      if (ac) ac.anim = a[1]
      break
    }
    case 49: {
      const ac = vm.screen.actors[a[0]]
      if (ac) ac.fade = newFade(a[1], a[2], a[3], a[4])
      break
    }
    case 50:
      if (a[0] >= 0 && a[0] < 4) vm.screen.actors[a[0]] = null
      break
    case 51: {
      // Gauge : 0 cacher, 1 montrer, 2 hors écran, 3+ petit décalage ; cible 0 joueur, 1 adversaire, 2 les deux, 3 attaquant, 4 défenseur
      const g = vm.screen.gauges
      const sides = a[1] === 2 ? [0, 1] : a[1] === 3 ? [s.attacker & 1] : a[1] === 4 ? [s.defender & 1] : [a[1] & 1]
      for (const sd of sides) {
        if (a[0] === 0) g.hidden[sd] = true
        else if (a[0] === 1) (g.hidden[sd] = false), (g.shift[sd] = 0)
        else g.shift[sd] = (a[0] === 2 ? 128 : -16) * (sd ? -1 : 1)
      }
      break
    }
    case 52:
      vm.screen.sounds.push({ kind: 'se', id: a[0], player: a[1], pan: sideOf(a[2]), pitch: a[4], volume: a[5], at: vm.frame + Math.max(0, a[3]) })
      break
    case 53:
      vm.screen.sounds.push({ kind: 'stopSe', player: a[0], at: vm.frame })
      break
    case 54:
      vm.screen.sounds.push({ kind: 'slideSe', player: a[0], param: 'pan', from: sideOf(a[2]), to: sideOf(a[3]), frames: a[5], at: vm.frame + a[4] })
      break
    case 55:
      vm.screen.sounds.push({ kind: 'slideSe', player: a[0], param: (['pitch', 'volume', 'pan'] as const)[a[2]] ?? 'pitch', from: a[3], to: a[4], frames: a[6], at: vm.frame + a[5] })
      break
    case 65: // Effect : poupée de clonage
      each(a[1], (p) => {
        const m = mons.get(p)
        if (m) m.substitute = a[0] !== 0
      })
      break
    case 66: {
      // Swap : Morphing, l'attaquant prend l'image du défenseur
      const m = mons.get(s.attacker)
      if (m) m.transform = s.defender
      break
    }
    case 67:
      each(a[0], (p) => vm.screen.cry({ kind: 'cry', pos: p, speed: a[1], volume: a[2], reverse: a[5] !== 0, at: vm.frame + a[6] }))
      break
    case 68:
      vm.ballSource = a[0]
      break
    case 69:
      vm.screen.addActor(a[0], { file: 231, ball: vm.battle.ball ?? 4, target: targetPosition(s, a[1]), offset: [a[2], a[3], 0], pos: actorAt(vm, a[1], a[2], a[3]), scale: [a[4] || 4096, a[5] || 4096, 4096] })
      break
    case 75:
      vm.sideTasks.push({ side: a[0], done: new Set() })
      break
    case 76: // Reset : ordre des pièces des monstres en double (dessin)
      break
    default:
      vm.unknown.add(c.op)
  }
  return vm.ret
}

const add = (p: V3, q: V3): V3 => [p[0] + q[0], p[1] + q[1], p[2] + q[2]]

// Place à l'écran (pixels DS, virgule fixe) d'un acteur 2D posé sur un monstre.
function actorAt(vm: DsEffectVm, code: number, ox: number, oy: number): V3 {
  const pos = targetPosition(vm.scene, code)
  const p = defaultPos(pos, vm.scene.style)
  const q = projectPixel(add(p, [ox, oy, 0]), vm)
  return [q[0], q[1], 0]
}

function projectPixel(p: V3, vm: DsEffectVm): V3 {
  // repère « écran » 8 x 6 -> pixels 256 x 192
  const v = projectToScreen(p, vm.camera.view())
  return [Math.round((128 + (v[0] / 4096) * 32) * 4096), Math.round((96 - (v[1] / 4096) * 32) * 4096), 0]
}

function scaleAll(vm: DsEffectVm, sx: number, sy: number, frames: number, wait: number): void {
  for (let p = 0; p < 8; p++) if (vm.mons.exists(p)) vm.mons.moveVec(p, 'scale', MOVE.step, [p & 1 ? sy : sx, p & 1 ? sy : sx, 4096], frames, wait, 0)
}

function addEmitters(vm: DsEffectVm, op: number, a: number[]): void {
  const i = vm.parts.find(VmParticles.ballFile(a[0], vm.battle.ball ?? 4))
  if (i < 0) return
  const res = op === 10 ? -1 : a[1]
  let p: EmitParam
  if (op === 7) p = emitParam({ from: a[2], to: a[3], offset: [0, a[4], 0], radiusScale: a[7], lifeScale: a[8], scaleScale: a[9], cameraScale: a[10] })
  else if (op === 8)
    p = emitParam({ from: EMIT.explicit, to: EMIT.explicit, fromPos: [a[2], a[3], a[4]], toPos: [a[5], a[6], a[7]], offset: [0, a[8], 0], radiusScale: a[11], lifeScale: a[12], scaleScale: a[13], cameraScale: a[14] })
  else if (op === 9) {
    p = emitParam({ from: a[2], to: a[3], offset: [a[4], a[5], a[6]], radiusScale: a[7], lifeScale: a[8], scaleScale: a[9], cameraScale: a[10], offsetMode: OFFSET.projectMirror })
    if (p.from === EMIT.screenAttacker) (p.from = EMIT.attacker), (p.offsetMode = OFFSET.project)
    vm.parts.setOrtho(i)
  } else {
    p = emitParam({ from: a[1], to: a[2], offset: [0, a[3], 0], radiusScale: a[6], lifeScale: a[7], scaleScale: a[8], cameraScale: a[9] })
    if (a[5]) vm.parts.setOrtho(i), (p.offsetMode = OFFSET.project)
  }
  if (p.to === EMIT.explicit && op !== 8) p.to = p.from
  const hidden = (pos: number): boolean => vm.mons.get(pos)?.hidden ?? false
  if (op === 8) {
    vm.parts.addOne(vm.scene, i, res, p)
    return
  }
  const n = op === 10 ? vm.parts.slots[i]!.sys.spa.resources.length : 1
  for (let r = 0; r < n; r++) vm.parts.add(vm.scene, hidden, i, op === 10 ? r : res, { ...p })
}

function moveEmitter(vm: DsEffectVm, op: number, a: number[]): void {
  const i = vm.parts.find(VmParticles.ballFile(a[0], vm.battle.ball ?? 4))
  if (i < 0) return
  const explicit = op === 13 || op === 15
  const o = explicit ? 2 : 0 // décalage des arguments après « from »
  const p = emitParam({
    motion: a[2],
    from: explicit ? EMIT.explicit : a[3],
    fromPos: explicit ? [a[3], a[4], a[5]] : [0, 0, 0],
    to: a[4 + o],
    offset: [0, a[5 + o], 0],
    motionFrames: a[6 + o],
    motionHeight: a[7 + o],
    lifeScale: a[8 + o],
    cameraScale: a[9 + o],
    radiusScale: op === 14 ? fx(0.75) : 4096,
    scaleScale: op === 14 ? fx(0.75) : op === 15 ? a[10 + o] : 4096,
    turns: op === 15 ? 1 : a[10 + o] || 1,
    offsetMode: op === 14 || op === 15 ? OFFSET.projectStart : OFFSET.world
  })
  if (op === 14 || op === 15) vm.parts.setOrtho(i)
  vm.parts.addOne(vm.scene, i, a[1], p)
}
