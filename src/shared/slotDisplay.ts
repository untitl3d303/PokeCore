// Écran numérique de la machine à sous, image par image comme la console : une scène = des sprites lus dans la ROM
// (slotDisplayTypes), chacun avec son rôle (fonction de mouvement de la console, réécrite ici) et son animation.
// - INSERT : texte fixe, croix qui clignote ; le bouton A s'ouvre dans une fenêtre (WIN0) dès la 1re mise ;
// - STOP : lettres qui tombent, bouton A révélé en mosaïque, Poké Ball qui tombe, rebondit puis se balance ;
// - WIN / BONUS : Poké Ball qui brille (palette de l'écran changée : 3 reflets de 4 images puis 25 images normales),
//   lettres BIG/REG BONUS qui arrivent (cercle qui se resserre / glissement en décalé) ;
// - LOSE : 4 bouffées de fumée ; REEL TIME : « REEL » et « TIME » qui se croisent, puis le nombre de tours.
// La console attend la fin de certaines scènes (REEL TIME) : sceneDone.
import type { DispAnimCmd, SceneId, SlotDisplayMeta } from './slotDisplayTypes'

export const SCREEN_W = 240
const SPRITE_DUMMY = -1 // rôle du bouton A ajouté par la scène INSERT (ne bouge pas)
const A_BUTTON = 5 // sprite du bouton A (ordre de la console)

export interface DispSpriteState {
  sp: number // sprite de l'écran
  role: number
  id: number // n° interne (lettre, coin de fumée)
  x: number
  y: number
  x2: number
  y2: number
  d: number[] // data[0..3] de la console (état, compteur, ...)
  wait: boolean // la scène attend ce sprite
  invisible: boolean
  hFlip: boolean
  vFlip: boolean
  sub: number // table de sous-sprites
  mosaic: boolean
  anim: number
  cmd: number
  delay: number
  begin: boolean
  paused: boolean
  img: number // image affichée
  ah: boolean // retournements de l'animation
  av: boolean
}

export interface SlotDisplay {
  scene: SceneId | -1
  sprites: DispSpriteState[]
  shine: number // palette de la Poké Ball qui brille (-1 = normale)
  mosaic: number // mosaïque des sprites marqués (0 = aucune)
  // fenêtre : sprites de l'écran cachés dedans (null = aucun cache)
  win: { l: number; r: number; t: number; b: number } | null
}

export const newDisplay = (): SlotDisplay => ({ scene: -1, sprites: [], shine: -1, mosaic: 0, win: null })

// table des sinus de la console : sin(i * π/128) en 8.8
const sine = (i: number): number => Math.trunc(Math.sin(((i & 255) * Math.PI) / 128) * 256)
const gbaSin = (i: number, a: number): number => (a * sine(i)) >> 8
const gbaCos = (i: number, a: number): number => (a * sine(i + 64)) >> 8

function addSprite(dsp: SlotDisplay, sp: number, role: number, x: number, y: number, id: number): void {
  dsp.sprites.push({
    sp, role, id, x, y, x2: 0, y2: 0, d: [0, 0, 0, 0], wait: true, invisible: false, hFlip: false, vFlip: false, sub: 0, mosaic: false,
    anim: 0, cmd: 0, delay: 0, begin: true, paused: false, img: 0, ah: false, av: false
  })
}

// Fin de la scène en cours (fonctions de sortie de la console).
export function clearScene(dsp: SlotDisplay): void {
  if (dsp.scene === 0) dsp.win = null
  if (dsp.scene === 1) dsp.mosaic = 0
  if (dsp.scene === 2 || dsp.scene === 5 || dsp.scene === 6) dsp.shine = -1
  dsp.scene = -1
  dsp.sprites = []
}

export function showScene(dsp: SlotDisplay, meta: SlotDisplayMeta, id: SceneId): void {
  clearScene(dsp)
  dsp.scene = id
  for (const [sp, role, n] of meta.scenes[id] ?? []) {
    const [x, y] = meta.coords[role] ?? [0, 0]
    addSprite(dsp, sp, role, x, y, n)
  }
}

export const sceneDone = (dsp: SlotDisplay): boolean => dsp.sprites.every((s) => !s.wait)

function startAnim(s: DispSpriteState, n: number): void {
  s.anim = n
  s.begin = true
}

// --- fonctions de mouvement (par rôle) ---------------------------------------------------------------------------

const SMOKE_X = [4, -4, 4, -4]
const SMOKE_Y = [4, 4, -4, -4]
const REG_X = [0, -40, 0, 0, 48, 0, 24, 0] // R E G B O N U S
const REG_Y = [-32, 0, -32, -48, 0, -48, 0, -48]
const REG_DELAY = [16, 12, 16, 0, 0, 4, 8, 8]
const BIG_ANGLE = [160, 192, 224, 104, 80, 64, 48, 24]

function smoke(s: DispSpriteState): void {
  if (s.d[1]++ >= 16) {
    s.sub ^= 1
    s.d[1] = 0
  }
  s.x2 = s.sub ? SMOKE_X[s.id] ?? 0 : 0
  s.y2 = s.sub ? SMOKE_Y[s.id] ?? 0 : 0
}

// « REEL » vers la droite, « TIME » vers la gauche, puis le nombre : arrêt au centre (x 208) 90 images, puis sortie ;
// états base .. base + 3
function slide(s: DispSpriteState, dir: number, out: number, base: number): void {
  const mid = SCREEN_W - 32
  const past = (v: number, lim: number): boolean => (dir > 0 ? v >= lim : v <= lim)
  const st = s.d[0] - base
  if (st === 0) {
    s.x += 4 * dir
    if (past(s.x, mid)) {
      s.x = mid
      s.d[0]++
    }
  } else if (st === 1) {
    if (++s.d[1] > 90) s.d[0]++
  } else if (st === 2) {
    s.x += 4 * dir
    if (past(s.x, out)) s.d[0]++
  } else s.wait = false
}

interface Ctx {
  bet: number
  rtLeft: number
}

function move(dsp: SlotDisplay, s: DispSpriteState, ctx: Ctx): void {
  const d = s.d
  switch (s.role) {
    case 0: case 7: case 8: case 16: // texte fixe
      s.wait = false
      return
    case 1: case 2: case 3: case 4: // lettres de STOP qui tombent
      if (d[0] === 0) {
        if (++d[1] > 8) d[0]++
      } else if (d[0] === 1) {
        s.y += 2
        if (s.y >= 0x30) {
          s.y = 0x30
          d[0]++
          s.wait = false
        }
      }
      return
    case 5: // bouton A révélé en mosaïque (5 -> 0, un cran toutes les 2 images)
      if (d[0] === 0) {
        s.invisible = true
        if (++d[1] > 0x20) {
          d[0]++
          d[1] = 5
          s.mosaic = true
          s.invisible = false
          startAnim(s, 1)
          dsp.mosaic = d[1]
        }
      } else if (d[0] === 1) {
        d[1] = Math.max(0, d[1] - (d[2] >> 8))
        dsp.mosaic = d[1]
        d[2] = (d[2] & 0xff) + 0x80
        if (d[1] === 0) {
          d[0]++
          s.wait = false
          s.mosaic = false
          startAnim(s, 0)
        }
      }
      return
    case 6: // Poké Ball qui tombe puis rebondit
      if (d[0] === 0) {
        s.paused = true
        d[0]++
      }
      if (d[0] === 1) {
        s.y += 8
        if (s.y >= 0x70) {
          s.y = 0x70
          d[1] = 16
          d[0]++
        }
      } else if (d[0] === 2) {
        if (d[2] === 0) {
          s.y -= d[1]
          d[1] = -d[1]
          if (++d[3] >= 2) {
            d[1] >>= 2
            d[3] = 0
            if (d[1] === 0) {
              d[0]++
              s.wait = false
              s.paused = false
            }
          }
        }
        d[2] = (d[2] + 1) & 7
      }
      return
    case 9: case 10: case 11: case 12: // fumée (NO, NE, SO, SE)
      if (s.role === 10 || s.role === 12) s.hFlip = true
      if (s.role === 11 || s.role === 12) s.vFlip = true
      smoke(s)
      return
    case 13: // « REEL »
      slide(s, 1, SCREEN_W + 32, 0)
      return
    case 14: // « TIME »
      slide(s, -1, 144, 0)
      return
    case 15: // nombre de tours de Reel Time
      if (d[0] === 0) {
        startAnim(s, Math.max(0, ctx.rtLeft - 1))
        d[0]++
      }
      if (d[0] === 1) {
        if (++d[1] >= 4) {
          d[0]++
          d[1] = 0
        }
      } else slide(s, 1, SCREEN_W + 8, 2)
      return
    case 17: // Poké Ball qui brille
      dsp.shine = d[1]
      if (d[1] < 3) {
        if (++d[2] >= 4) {
          d[1]++
          d[2] = 0
        }
      } else if (++d[2] >= 25) {
        d[1] = 0
        d[2] = 0
      }
      if (s.anim !== 1) startAnim(s, 1)
      s.wait = false
      return
    default:
  }
  if (s.role >= 18 && s.role <= 25) {
    // REG BONUS : chaque lettre glisse de 4 pixels par image, après son délai
    if (d[0] === 0) {
      s.x2 = REG_X[s.id] ?? 0
      s.y2 = REG_Y[s.id] ?? 0
      d[1] = REG_DELAY[s.id] ?? 0
      d[0]++
    }
    if (d[0] === 1) {
      if (d[1]-- === 0) d[0]++
    } else if (d[0] === 2) {
      s.x2 -= Math.sign(s.x2) * 4
      s.y2 -= Math.sign(s.y2) * 4
      if (s.x2 === 0 && s.y2 === 0) d[0]++
    }
  } else if (s.role >= 26 && s.role <= 33) {
    // BIG BONUS : chaque lettre sur un cercle de rayon 12 -> 0
    if (d[0] === 0) {
      d[0]++
      d[1] = 12
    }
    const a = BIG_ANGLE[s.id] ?? 0
    s.x2 = gbaCos(a, d[1])
    s.y2 = gbaSin(a, d[1])
    if (d[1] !== 0) d[1]--
  } else if (s.role === 34) aButtonStart(dsp, s, ctx)
}

// INSERT : fenêtre qui se referme sur le texte (sprites cachés dedans), puis le bouton A dès la 1re mise
function aButtonStart(dsp: SlotDisplay, s: DispSpriteState, ctx: Ctx): void {
  const d = s.d
  const range = (l: number, r: number, t: number, b: number): void => void (dsp.win = { l, r, t, b })
  if (d[0] === 0) {
    s.invisible = true
    d[0]++
  }
  if (d[0] === 1) {
    d[1] += 2
    range(Math.min(d[1] + 176, 208), Math.max(SCREEN_W - d[1], 208), 32, 136)
    if (d[1] > 51) {
      d[0]++
      dsp.win = null
    }
    return
  }
  if (d[0] === 2) {
    if (ctx.bet === 0) return
    addSprite(dsp, A_BUTTON, SPRITE_DUMMY, 208, 116, 0)
    range(192, 224, 104, 128)
    d[0]++
    d[1] = 0
  }
  if (d[0] === 3) {
    d[1] += 2
    range(Math.min(d[1] + 192, 208), Math.max(SCREEN_W - 16 - d[1], 208), 104, 128)
    if (d[1] > 15) {
      d[0]++
      dsp.win = null
    }
  }
}

// --- animations (moteur de sprites de la console) ------------------------------------------------------------------

function frame(s: DispSpriteState, c: DispAnimCmd | undefined): void {
  if (!c || !('img' in c)) return
  s.img = c.img
  s.ah = c.h
  s.av = c.v
  s.delay = c.dur ? c.dur - 1 : 0
}

function animate(s: DispSpriteState, meta: SlotDisplayMeta): void {
  const cmds = meta.sprites[s.sp]?.anims[s.anim]
  if (!cmds) return
  if (s.begin) {
    s.begin = false
    s.cmd = 0
    frame(s, cmds[0])
    return
  }
  if (s.delay) {
    if (!s.paused) s.delay--
    return
  }
  if (s.paused) return
  let c = cmds[s.cmd + 1]
  if (!c) return // fin : dernière image gardée
  s.cmd++
  if ('jump' in c) {
    s.cmd = c.jump
    c = cmds[s.cmd]
  }
  frame(s, c)
}

// Une image : mouvements puis animations, dans l'ordre des sprites.
export function stepDisplay(dsp: SlotDisplay, meta: SlotDisplayMeta, ctx: Ctx): void {
  for (let i = 0; i < dsp.sprites.length; i++) {
    const s = dsp.sprites[i]
    move(dsp, s, ctx)
    animate(s, meta)
  }
}
