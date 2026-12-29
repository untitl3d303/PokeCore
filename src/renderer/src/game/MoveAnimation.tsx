import { useEffect, useRef } from 'react'
import type { MoveAnimGfx } from '@shared/api'
import type { AnimEngine } from '@shared/animEngine'
import { animBgLayers, objWindowSide, renderBg, spriteAlpha } from '@shared/animBg'
import { bgFade, cssMatrix, monState } from '@shared/animMons'
import { loadMonImage, recolor, type MonImage } from './monPics'
import { BEHAVIORS } from '@shared/moveAnimBehaviors'
import { MoveAnimVm, type AnimSprite, type Point } from '@shared/moveAnimVm'
import type { MoveAnimData } from '@shared/moveAnimTypes'
import { audio } from '../audio'

export interface MoveAnimAssets {
  data: MoveAnimData
  gfx: MoveAnimGfx
  engine: AnimEngine | null // exécute le code de la ROM ; absent : comportements réécrits à la main
}

interface Props {
  assets: MoveAnimAssets
  moveId: number
  attacker: 0 | 1
  target: 0 | 1
  animArg?: number // animation générale : argument lu par le code du jeu (changement de stats)
  statusAnim?: boolean // animation de statut
  center: (side: 0 | 1) => Point
  sceneW: number
  sceneH: number
  species: [number | null, number | null] // espèce de chaque côté (cris des attaques)
  monSrc?: [string | null, string | null] // image de chaque monstre (64x64, centrée) : forme des fonds « fenêtre OBJ »
  monSize?: [number, number] // côté de ces images dans la scène (taille d'origine si absent)
  back?: React.RefObject<HTMLCanvasElement | null> // toile sous les monstres : fond d'attaque (fadetobg) et fondu du décor
  side?: React.RefObject<HTMLCanvasElement | null> // écran large : toile de toute la largeur derrière la scène (largeur = scène + 2 marges)
  onMons: (fx: [MonFx, MonFx]) => void
  onDone: () => void
  se?: (id: number, pan: number) => void // bruitages d'un autre jeu (style choisi)
}

// Effets du jeu sur un monstre pendant l'animation (déplacement, rotation/zoom, caché, transparence, couleurs).
export interface MonFx extends Point {
  transform?: string
  hidden?: boolean
  alpha?: number
  src?: () => string // image recoloriée (fabriquée seulement si elle sert)
  colors?: [number[], number[]] // palette d'origine et palette affichée par le jeu
}

// Numéros des sons utilisés par les scripts d'attaques (préparés une fois, en arrière-plan).
const warmed = new WeakSet<MoveAnimData>()
const SOUND_OPS = new Set([0x09, 0x19, 0x1b, 0x1c, 0x1d, 0x26, 0x27])
function warmSounds(data: MoveAnimData): void {
  if (warmed.has(data)) return
  warmed.add(data)
  const ids = new Set<number>()
  for (const cmds of Object.values(data.scripts)) for (const c of cmds) if (SOUND_OPS.has(c[0] as number)) ids.add(((c[1] as number) | ((c[2] as number) << 8)) & 0xffff)
  void audio.warmSe([...ids])
}

const tileCache = new WeakMap<MoveAnimGfx, Map<string, HTMLCanvasElement | null>>()

function decode(b64: string): Uint8Array {
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

// Dessine une image de sprite (tuiles 4 bits de la ROM, palette de 16 couleurs, couleur 0 transparente).
export function frameCanvas(gfx: MoveAnimGfx, tpl: Pick<AnimSprite['tpl'], 'tile' | 'pal' | 'w' | 'h'>, img: number): HTMLCanvasElement | null {
  let cache = tileCache.get(gfx)
  if (!cache) {
    cache = new Map()
    tileCache.set(gfx, cache)
  }
  const { tile, pal, w, h } = tpl
  const key = `${tile}:${pal}:${img}:${w}x${h}`
  if (cache.has(key)) return cache.get(key) ?? null
  const pic = gfx.pics[tile]
  const colors = gfx.pals[pal]
  let canvas: HTMLCanvasElement | null = null
  if (pic && colors) {
    const tiles = decode(pic)
    canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const c2 = canvas.getContext('2d')
    if (c2) {
      const data = c2.createImageData(w, h)
      const perRow = w / 8
      for (let t = 0; t < perRow * (h / 8); t++) {
        const base = (img + t) * 32
        const tx = (t % perRow) * 8
        const ty = Math.floor(t / perRow) * 8
        for (let y = 0; y < 8; y++)
          for (let x = 0; x < 8; x++) {
            const byte = tiles[base + y * 4 + (x >> 1)] ?? 0
            const ci = x & 1 ? byte >> 4 : byte & 15
            if (ci === 0) continue
            const col = colors[ci] ?? 0
            const o = ((ty + y) * w + tx + x) * 4
            data.data[o] = Math.round(((col & 31) * 255) / 31)
            data.data[o + 1] = Math.round((((col >> 5) & 31) * 255) / 31)
            data.data[o + 2] = Math.round((((col >> 10) & 31) * 255) / 31)
            data.data[o + 3] = 255
          }
      }
      c2.putImageData(data, 0, 0)
    }
  }
  cache.set(key, canvas)
  return canvas
}

export function canPlayMove(assets: MoveAnimAssets | null, moveId: number): boolean {
  if (assets === null) return false
  if (assets.engine) return Boolean(assets.data.moves[moveId])
  return MoveAnimVm.supports(assets.data, moveId, BEHAVIORS)
}

// Joue l'animation d'une attaque lue dans la ROM, par-dessus la scène de combat.
export default function MoveAnimation({ assets, moveId, attacker, target, animArg, statusAnim, center, species, monSrc, monSize, back, side, sceneW, sceneH, onMons, onDone, se }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const cb = useRef({ onMons, onDone, center, species, monSrc, monSize, se })
  cb.current = { onMons, onDone, center, species, monSrc, monSize, se }
  warmSounds(assets.data)

  useEffect(() => {
    const canvas = ref.current
    const g = canvas?.getContext('2d')
    if (!canvas || !g) {
      cb.current.onDone()
      return
    }
    g.imageSmoothingEnabled = false
    const ctx = {
      attacker,
      target,
      animArg,
      statusAnim,
      center: (s: 0 | 1) => cb.current.center(s),
      sound: (se: number, pan: number) => (cb.current.se ? cb.current.se(se, pan) : void audio.playSe(se, pan)),
      stopSound: () => audio.stopSe(),
      cry: (side: 0 | 1, mode: number) => {
        const sp = cb.current.species[side]
        if (sp) void audio.playCry(sp, { mode, pan: side === 0 ? -0.75 : 0.75 })
      }
    }
    let raf = 0
    let cancelled = false
    const clearOut = (): void => {
      for (const c of [back?.current, side?.current]) c?.getContext('2d')?.clearRect(0, 0, c.width, c.height)
    }
    const monImgs: [MonImage | null, MonImage | null] = [null, null]
    const start = (): void => {
    if (assets.engine) assets.engine.mons = [monImgs[0]?.pic ?? null, monImgs[1]?.pic ?? null]
    const vm = new MoveAnimVm(assets.data, moveId, ctx, assets.engine ? { sprites: {}, tasks: {} } : BEHAVIORS, assets.engine)
    let last = performance.now()
    let acc = 0
    let finished = false
    const engine = assets.engine
    // fonds dessinés sur toute la largeur (marge de chaque côté en écran large), puis le milieu va dans la scène
    const mk = (): HTMLCanvasElement => {
      const c = document.createElement('canvas')
      c.width = sceneW
      c.height = sceneH
      return c
    }
    const layer = mk()
    const wideBack = mk()
    const wideFront = mk()
    const lg = layer.getContext('2d')
    const wb = wideBack.getContext('2d')
    const wf = wideFront.getContext('2d')
    let pad = 0
    let W = sceneW
    const fit = (): void => {
      const sc = side?.current
      pad = sc ? Math.max(0, (sc.width - sceneW) >> 1) : 0
      W = sceneW + 2 * pad
      for (const c of [layer, wideBack, wideFront]) if (c.width !== W) c.width = W
    }
    const mons: [HTMLImageElement | null, HTMLImageElement | null] = [null, null]
    cb.current.monSrc?.forEach((src, i) => {
      if (!src) return
      const im = new Image()
      im.src = src
      mons[i] = im
    })
    // fonds (BG) des animations, lus dans la mémoire vidéo émulée, sous les sprites d'effets
    const drawBgs = (): void => {
      if (!wf) return
      wf.clearRect(0, 0, W, sceneH)
      if (!engine || !lg) return
      for (const l of animBgLayers(engine, W, sceneH, -pad)) {
        lg.globalCompositeOperation = 'source-over'
        lg.putImageData(new ImageData(l.rgba as Uint8ClampedArray<ArrayBuffer>, W, sceneH), 0, 0)
        if (l.objWindow) {
          // visible seulement dans la forme du monstre (fenêtre OBJ du jeu)
          const side = objWindowSide(engine)
          const im = mons[side]
          const c = cb.current.center(side)
          lg.globalCompositeOperation = 'destination-in'
          const s = cb.current.monSize?.[side] ?? im?.naturalWidth ?? 0
          if (im?.complete) lg.drawImage(im, Math.round(pad + c.x + vm.mons[side].x - s / 2), Math.round(c.y + vm.mons[side].y - s / 2), s, s)
          else lg.clearRect(0, 0, W, sceneH)
        }
        wf.globalAlpha = l.alpha
        wf.drawImage(layer, 0, 0)
        wf.globalAlpha = 1
      }
      g.drawImage(wideFront, -pad, 0)
    }
    // sous les monstres : fond d'attaque chargé dans le fond 3, puis voile du fondu matériel
    const drawBack = (): void => {
      if (!wb) return
      wb.clearRect(0, 0, W, sceneH)
      if (engine?.animBg) {
        const rgba = renderBg(engine, 3, W, sceneH, undefined, undefined, -pad)
        if (rgba) wb.putImageData(new ImageData(rgba as Uint8ClampedArray<ArrayBuffer>, W, sceneH), 0, 0)
      }
      const fade = engine ? bgFade(engine) : null
      if (fade) {
        wb.fillStyle = fade.white ? '#fff' : '#000'
        wb.globalAlpha = fade.alpha
        wb.fillRect(0, 0, W, sceneH)
        wb.globalAlpha = 1
      }
      const bc = back?.current
      const bg = bc?.getContext('2d')
      if (bc && bg) {
        bg.clearRect(0, 0, bc.width, bc.height)
        bg.drawImage(wideBack, -pad, 0)
      }
    }
    // côtés de l'écran large : fond d'attaque + voile + fonds d'animation (le milieu est caché par la scène)
    const drawSide = (): void => {
      const sc = side?.current
      const sg = sc?.getContext('2d')
      if (!sc || !sg) return
      sg.clearRect(0, 0, sc.width, sc.height)
      sg.drawImage(wideBack, 0, 0)
      sg.drawImage(wideFront, 0, 0)
    }
    const monFx = (side: 0 | 1): MonFx => {
      const fx: MonFx = { ...vm.mons[side] }
      if (!engine) return fx
      const st = monState(engine, side)
      const im = monImgs[side]
      if (st.matrix) fx.transform = cssMatrix(st.matrix)
      if (st.hidden) fx.hidden = true
      if (st.semi) fx.alpha = spriteAlpha(engine)
      const pal = st.pal
      if (pal && im) {
        fx.src = () => recolor(im, pal)
        fx.colors = [im.pic.pal, pal]
      }
      return fx
    }
    const draw = (): void => {
      g.clearRect(0, 0, sceneW, sceneH)
      fit()
      drawBack()
      drawBgs()
      drawSide()
      const blendAlpha = engine ? spriteAlpha(engine) : 1
      const list = [...vm.sprites].sort((a, b) => b.priority - a.priority)
      for (const s of list) {
        if (s.hidden) continue
        const f = s.anim.frame
        const img = frameCanvas(assets.gfx, s.tpl, f.img)
        if (!img) continue
        g.save()
        if (s.tpl.blend) g.globalAlpha = blendAlpha
        g.translate(Math.round(s.x + s.x2), Math.round(s.y + s.y2))
        // angle GBA positif = sens inverse des aiguilles d'une montre à l'écran (ObjAffineSet) ; rotate() du canvas tourne dans l'autre sens
        if (s.affine.angle !== 0) g.rotate(-s.affine.angle * Math.PI * 2)
        g.scale(s.affine.sx * (f.h ? -1 : 1), s.affine.sy * (f.v ? -1 : 1))
        g.drawImage(img, -s.tpl.w / 2, -s.tpl.h / 2)
        g.restore()
      }
    }
    const loop = (now: number): void => {
      acc += Math.min(100, now - last)
      last = now
      while (acc >= 1000 / 60 && !vm.done) {
        acc -= 1000 / 60
        vm.step()
      }
      cb.current.onMons([monFx(0), monFx(1)])
      draw()
      if (vm.done) {
        if (!finished) {
          finished = true
          g.clearRect(0, 0, sceneW, sceneH)
          clearOut()
          cb.current.onDone()
        }
        return
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    }
    void Promise.all((cb.current.monSrc ?? [null, null]).map((src) => loadMonImage(src))).then((imgs) => {
      if (cancelled) return
      monImgs[0] = imgs[0] ?? null
      monImgs[1] = imgs[1] ?? null
      start()
    })
    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
      clearOut()
    }
  }, [assets, moveId, attacker, target, animArg, statusAnim, sceneW, sceneH])

  return (
    <canvas
      ref={ref}
      width={sceneW}
      height={sceneH}
      className="pointer-events-none absolute left-0 top-0 h-full w-full"
      style={{ imageRendering: 'pixelated' }}
    />
  )
}
