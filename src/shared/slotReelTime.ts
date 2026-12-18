// Fenêtre « Reel Time » de la machine à sous (bonus Pikachu), image par image (60 par seconde) : la fenêtre glisse depuis
// la droite, Pikachu se charge, le rouleau de chiffres tourne puis s'arrête sur le tirage, ou la machine explose.
// Pur : donne la liste des images à poser (coordonnées de l'écran 240x160) ; le dessin est dans le renderer.
import type { RtName, SlotReelTimeMeta } from './slotReelTimeTypes'
import { RT_ORDER, S, SYM_H, WIN_X0, WIN_Y, animate, newReelTime, startAnim, symbolAt, task, type RtState } from './slotReelTimeTask'

export { RT_ORDER, newReelTime, type RtState }

export interface RtDraw {
  name: RtName | 'auraFlash'
  frame: number
  x: number // coin haut gauche de l'image dessinée (déjà agrandie)
  y: number
  z: number // plus petit = devant
  hFlip: boolean
  scale: number
}
export interface RtFrame {
  draws: RtDraw[]
  window: { x: number; y: number; cols: number } | null // coin haut gauche de la fenêtre, colonnes visibles
  done: boolean
  cheer: boolean // vrai à l'image où Pikachu fête un tirage gagnant
}

// sprites : mouvements puis animations (après la tâche, comme la console)
function sprites(rt: RtState, meta: SlotReelTimeMeta): void {
  const s = meta.sprites
  const a = rt.pika
  animate(a, s.pikachu.anims)
  for (const b of rt.bolts) {
    if (b.timer) {
      b.timer--
      b.x2 = 0
      b.y2 = 0
    } else {
      b.x2 += b === rt.bolts[0] ? -1 : 1
      b.y2 -= 1
      if (++b.counter >= 8) {
        b.timer = rt.boltDelay
        b.counter = 0
      }
    }
    animate(b.anim, s.bolt.anims)
  }
  if (rt.auraOn && --rt.auraTimer <= 0) {
    rt.auraWhite = rt.auraIdx === 0
    rt.auraIdx ^= 1
    rt.auraTimer = rt.auraDelay
  }
  if (rt.explosion) animate(rt.explosion, s.explosion.anims)
  if (rt.ducks) {
    rt.duckT++
    rt.ducks = rt.ducks.map((d) => (d - 2) & 0xff)
  }
  const sm = rt.smoke
  if (sm) {
    if (sm.state === 0) {
      if (sm.t >= 255) sm.state = 1
    } else if (sm.state === 1) {
      sm.invisible = !sm.invisible
      if (++sm.timer >= 24) [sm.state, sm.timer] = [2, 0]
    } else {
      sm.invisible = true
      if (++sm.timer >= 16) sm.finished = true
    }
    sm.moveY = (sm.moveY & 0xff) + 16
    sm.y2 -= sm.moveY >> 8
    if (sm.state === 0) sm.t++
  }
}

export function stepReelTime(rt: RtState, meta: SlotReelTimeMeta, busy = false): RtFrame {
  rt.cheer = false
  const done = task(rt, meta, busy)
  sprites(rt, meta)
  const draws: RtDraw[] = []
  const sp = meta.sprites
  const at = (n: RtName, k = 0): { x: number; y: number; z: number } => {
    const p = sp[n].at[k] ?? { x: 0, y: 0, z: 0 }
    return { x: p.x ?? 0, y: p.y ?? 0, z: p.z }
  }
  const put = (name: RtName, x: number, y: number, z: number, frame = 0, hFlip = false, scale = 1, flash = false): void => {
    const d = sp[name]
    draws.push({ name: flash ? 'auraFlash' : name, frame, x: x + d.ox * scale, y: y + d.oy * scale, z, hFlip, scale })
  }
  if (!done) {
    const ox = rt.offX
    const oy = rt.offY
    const pk = at('pikachu')
    let px = 0
    let py = 0
    if (rt.pika.n === 4) {
      const lo = (rt.pika.cmd !== 0 && rt.pika.delay !== 0) || (rt.pika.cmd === 0 && rt.pika.delay === 0)
      px = 8
      py = lo ? -8 : 8
    }
    put('pikachu', pk.x + ox + px, pk.y + oy + py, pk.z, rt.pika.img)
    if (rt.machine) {
      for (const n of ['antennae', 'machine', 'gap'] as const) put(n, at(n).x + ox, at(n).y + oy, at(n).z)
      for (let i = 0; i < 3; i++) {
        const r0 = (rt.off + i * SYM_H) % (2 * SYM_H)
        put('numbers', at('numbers').x + ox, r0 + 59 + oy, at('numbers').z, symbolAt(rt, Math.floor(r0 / SYM_H)))
      }
    }
    if (rt.shadow0) put('shadow', at('shadow', 0).x + ox, at('shadow', 0).y + oy, at('shadow', 0).z)
    put('shadow', at('shadow', 1).x + ox, at('shadow', 1).y + oy, at('shadow', 1).z)
    if (rt.boltsOn)
      rt.bolts.forEach((b, i) => {
        if (b.timer) return
        const p = at('bolt', i)
        put('bolt', p.x + b.x2, p.y + b.y2, p.z, b.anim.img, i === 0)
      })
    if (rt.auraOn) for (let i = 0; i < 2; i++) put('aura', at('aura', i).x, at('aura', i).y, at('aura', i).z, 0, i === 1, 1, rt.auraWhite)
    if (rt.explosion) put('explosion', at('explosion').x, at('explosion').y + rt.offY, at('explosion').z, rt.explosion.img)
    if (rt.broken) put('broken', rt.brokenX + ox, at('broken').y + oy, at('broken').z)
    if (rt.ducks)
      rt.ducks.forEach((d) => {
        const p = at('duck')
        const rad = (d * Math.PI * 2) / 256
        const flip = Math.floor(rt.duckT / 16) % 2 === 1
        put('duck', rt.duckX + ox + Math.floor(Math.cos(rad) * 20), p.y + oy + Math.floor(Math.sin(rad) * 6), d >= 0x80 ? 2 : 0, 0, flip)
      })
    const sm = rt.smoke
    if (sm && !sm.invisible) put('smoke', at('smoke').x, at('smoke').y + sm.y2, at('smoke').z, 0, false, (16 + Math.min(sm.t, 255)) / 256)
    draws.sort((a, b) => b.z - a.z)
  }
  const wx = WIN_X0 - rt.hofs
  const cols = rt.st === S.enter ? Math.min(20, (rt.hofs >> 3) + 1) : 20
  return { draws, window: done ? null : { x: wx, y: WIN_Y - rt.vofs, cols }, done, cheer: rt.cheer }
}
