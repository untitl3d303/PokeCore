import type { AnimSprite, AnimTask, BehaviorTable, MoveAnimVm, Point } from './moveAnimVm'

// Réécriture en JavaScript des fonctions compilées du jeu qui pilotent les sprites et les tâches d'animation.
// Chaque entrée est indexée par l'EMPREINTE de la fonction (voir fingerprint() dans gbaMoveAnim.ts) : la même
// fonction est reconnue dans une autre ROM (FR, USA) même si son adresse change. Noms entre parenthèses :
// ce que fait la fonction (lu dans son code Thumb avec scripts/thumbdis.mjs).

const sideOf = (vm: MoveAnimVm, n: number): 0 | 1 => (n === 0 ? vm.ctx.attacker : vm.ctx.target)
// Le décalage horizontal est inversé quand l'attaquant est l'adversaire (SetAnimSpriteInitialXOffset du jeu).
const flip = (vm: MoveAnimVm): number => (vm.ctx.attacker === 1 ? -1 : 1)

function placeAt(s: AnimSprite, vm: MoveAnimVm, side: 0 | 1, ox: number, oy: number): void {
  const c = vm.ctx.center(side)
  s.x = c.x + ox * flip(vm)
  s.y = c.y + oy
}

// Déplace un sprite en ligne droite vers (tx, ty) en `frames` images puis le détruit.
function flyTo(s: AnimSprite, tx: number, ty: number, frames: number): void {
  const from: Point = { x: s.x, y: s.y }
  let n = 0
  s.update = (sp) => {
    n++
    const k = Math.min(1, n / Math.max(1, frames))
    sp.x = from.x + (tx - from.x) * k
    sp.y = from.y + (ty - from.y) * k
    if (k >= 1) sp.dead = true
  }
}

// Durée d'un fondu de palette du jeu : |fin - début| × (délai + 1) images.
const fadeFrames = (delay: number, start: number, end: number): number => Math.abs(end - start) * (Math.max(0, delay) + 1) + 1

// Fait glisser le décalage d'un monstre vers (tx, ty) en frames images (puis appelle done).
function glideMon(vm: MoveAnimVm, side: 0 | 1, tx: number, ty: number, frames: number, done: () => void): (s: AnimSprite, v: MoveAnimVm) => void {
  const from = { ...vm.mons[side] }
  let n = 0
  return (_s, v) => {
    n++
    const k = Math.min(1, n / Math.max(1, frames))
    v.mons[side] = { x: from.x + (tx - from.x) * k, y: from.y + (ty - from.y) * k }
    if (k >= 1) done()
  }
}

// Mouvement elliptique d'un monstre (AnimTask_TranslateMonElliptical) : a = [monstre, x, y, tours, vitesse]
function ellipseTask(t: AnimTask, a: number[], vm: MoveAnimVm): void {
  if (a[0] !== 0 && a[0] !== 1) {
    t.dead = true
    return
  }
  const side = sideOf(vm, a[0])
  const speed = 1 << Math.min(5, Math.max(0, a[4]))
  let angle = 0
  let turns = a[3]
  t.update = (tk, v) => {
    const sin = Math.sin((angle * 2 * Math.PI) / 256)
    v.mons[side] = { x: a[1] * sin, y: a[2] - a[2] * sin }
    angle = (angle + speed) & 255
    if (angle === 0 && --turns <= 0) {
      v.mons[side] = { x: 0, y: 0 }
      tk.dead = true
    }
  }
}

function shakeTask(t: AnimTask, a: number[], vm: MoveAnimVm): void {
  // (AnimTask_ShakeMon) a = [monstre (0 attaquant, 1 cible), x, y, nombre, délai]
  if (a[0] !== 0 && a[0] !== 1) {
    t.dead = true
    return
  }
  const side = sideOf(vm, a[0])
  let x = a[1]
  let y = a[2]
  let count = a[3]
  const delay = a[4]
  let timer = 0
  vm.mons[side] = { x, y }
  t.update = (tk, v) => {
    timer++
    if (timer > delay) {
      timer = 0
      count--
      x = -x
      y = -y
      v.mons[side] = { x, y }
      if (count <= 0) {
        v.mons[side] = { x: 0, y: 0 }
        tk.dead = true
      }
    }
  }
}

function fadeTask(t: AnimTask, a: number[]): void {
  // (BeginNormalPaletteFade) a = [monstre, délai, début, fin, couleur] : seule la durée est reproduite
  let n = fadeFrames(a[1], a[2], a[3])
  t.update = (tk) => {
    if (--n <= 0) tk.dead = true
  }
}

export const BEHAVIORS: BehaviorTable = {
  sprites: {
    // Mâchoires (Morsure...) : posées sur la cible, agrandissement n° a[2], elles bougent de (a[3], a[4]) (8.8) par image pendant a[5] images
    b9ba178e: (s, a) => {
      s.x += a[0]
      s.y += a[1]
      s.affine.start(a[2])
      let px = 0
      let py = 0
      let n = 0
      const i8 = (v: number): number => ((((v & 0xffff) << 16) >> 24))
      s.update = (sp) => {
        px += a[3]
        py += a[4]
        sp.x2 = i8(px)
        sp.y2 = i8(py)
        if (++n >= a[5] && sp.affine.ended) sp.dead = true
      }
    },
    // Poudre qui tombe en ondulant (Poudre Toxik...) : a[2] images, descend de a[3] (8.8) par image, ondule de a[4] pixels
    '36019e8c': (s, a, vm) => {
      s.x += a[0]
      s.y += a[1]
      let n = a[2]
      let py = 0
      let angle = 0
      const amp = vm.ctx.attacker === 1 ? -a[4] : a[4]
      s.update = (sp) => {
        if (--n < 0) {
          sp.dead = true
          return
        }
        py += a[3]
        sp.y2 = (((py & 0xffff) << 16) >> 24)
        sp.x2 = amp * Math.sin((angle * 2 * Math.PI) / 256)
        angle = (angle + a[5]) & 255
      }
    },
    // Sprite posé sur l'attaquant (a[3] = 0) ou la cible, animation d'images n° a[4], visible a[2] images
    cae30fd7: (s, a, vm) => {
      placeAt(s, vm, sideOf(vm, a[3] === 0 ? 0 : 1), a[0], a[1])
      s.anim.start(a[4])
      let n = a[2]
      s.update = (sp) => {
        if (--n <= 0) sp.dead = true
      }
    },
    // Le monstre a[0] (0 attaquant, 1 cible) glisse de (a[1], a[2]) en a[4] images ; x inversé pour l'adversaire
    '7311e035': (s, a, vm) => {
      const side = sideOf(vm, a[0])
      const sgn = side === 1 ? -1 : 1
      const dy = a[3] === 1 ? a[2] * sgn : a[2]
      const m = vm.mons[side]
      s.update = glideMon(vm, side, m.x + a[1] * sgn, m.y + dy, a[4], () => (s.dead = true))
    },
    // Le monstre a[0] revient à sa place en a[2] images
    '420967d7': (s, a, vm) => {
      const side = sideOf(vm, a[0])
      s.update = glideMon(vm, side, 0, 0, a[2], () => (s.dead = true))
    },
    // Clignotement de palette (sprite invisible qui attend la fin) : a[2] clignotements espacés de a[1] images
    '59e2d4c0': (s, a) => {
      let n = Math.max(1, a[2] * (Math.max(0, a[1]) + 1))
      s.update = (sp) => {
        if (--n <= 0) sp.dead = true
      }
    },
    // AnimHitSplatBasic : tache d'impact sur l'attaquant (args[2] = 0) ou la cible, agrandissement n° args[3]
    '8f477714': (s, a, vm) => {
      placeAt(s, vm, sideOf(vm, a[2] === 0 ? 0 : 1), a[0], a[1])
      s.affine.start(a[3])
      s.update = (sp) => {
        if (sp.affine.ended) sp.dead = true
      }
    },
    // AnimSpriteOnMonPos : sprite posé sur l'attaquant ou la cible, détruit à la fin de son animation d'images
    '2c2fc25f': (s, a, vm) => {
      placeAt(s, vm, sideOf(vm, a[2] === 0 ? 0 : 1), a[0], a[1])
      s.update = (sp) => {
        if (sp.anim.ended) sp.dead = true
      }
    },
    // AnimSlideMonToOffset : l'attaquant glisse de args[1] pixels par image pendant args[0] images, puis revient
    '605ab0ab': (s, a, vm) => {
      const side = vm.ctx.attacker
      const dx = a[1] * (side === 1 ? -1 : 1)
      let phase = 0
      let n = 0
      s.update = (sp, v) => {
        n++
        v.mons[side] = { x: v.mons[side].x + (phase === 0 ? dx : -dx), y: v.mons[side].y }
        if (n >= a[0]) {
          n = 0
          phase++
          if (phase >= 2) {
            v.mons[side] = { x: 0, y: 0 }
            sp.dead = true
          }
        }
      }
    },
    // Projectile : part de l'attaquant (+args[0], args[1]) et file vers la cible (+args[2], args[3]) en args[4] images
    'a01eb24c': (s, a, vm) => {
      placeAt(s, vm, vm.ctx.attacker, a[0], a[1])
      const c = vm.ctx.center(vm.ctx.target)
      flyTo(s, c.x + a[2] * flip(vm), c.y + a[3], a[4])
    },
    // Fondu de couleur sur les monstres (sprite invisible qui attend la fin du fondu)
    '081e231a': (s, a) => {
      let n = fadeFrames(a[1], a[2], a[3])
      s.update = (sp) => {
        if (--n <= 0) sp.dead = true
      }
    }
  },
  tasks: {
    // AnimTask_WindUpLunge : comme l'ellipse, mais x inversé si l'attaquant est l'adversaire
    '8ca814a8': (t, a, vm) => ellipseTask(t, [a[0], a[1] * flip(vm), a[2], a[3], a[4]], vm),
    dec1bb84: ellipseTask,
    // Fondu de palette de l'écran (BlendBattleAnimPal) : seule la durée est reproduite
    '790d4f5e': (t, a) => {
      let n = Math.max(2, Math.abs(a[4] - a[3]) * (Math.max(0, a[1]) + 1))
      t.update = (tk) => {
        if (--n <= 0) tk.dead = true
      }
    },
    '7916426c': shakeTask,
    '8bdb6742': shakeTask,
    fb89c0ff: fadeTask
  }
}
