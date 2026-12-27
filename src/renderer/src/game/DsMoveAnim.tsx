// Animation d'attaque de Blanc 2 en combat (mode « Blanc 2 uniquement ») : la machine d'effets DS joue le script
// à 60 images par seconde ; particules en WebGL par-dessus les monstres, effets sur les monstres (place, taille,
// rotation, transparence) renvoyés à l'écran de combat ; fond plein écran (BG 3) dessiné sous le décor 3D, qui peut
// être caché ou teinté. Caméra mobile (prop camera) : décor, particules et monstres vus par la caméra du script ;
// sinon caméra fixe (rythme gardé). La machine avance à 60 images/s ; la caméra est lissée entre deux de ses images
// (écrans à 120/144 Hz : sinon pas inégaux, saccades pendant les zooms). Sons : bruitages Blanc 2 rendus côté main
// (un par « joueur » du script : un nouveau remplace l'ancien ; arrêt, glissements de hauteur, volume et côté) ;
// à défaut, ceux de l'animation GBA de l'attaque.
import { useEffect, useRef } from 'react'
import { bundleFiles, type DsAnimBundle } from '@shared/dsEffect/bundle'
import { bgPalette, drawBg } from '@shared/dsEffect/bgDraw'
import type { VmScreen } from '@shared/dsEffect/vmScreen'
import { dsMonFx, vmCamFrame, type DsMonFx } from '@shared/dsEffect/monFx'
import type { DsCamFrame } from '@shared/dsStage'
import { DsEffectVm } from '@shared/dsEffect/vm'
import type { TerrainFx, TerrainView } from './dsTerrainGl'
import { ParticleRenderer } from './dsParticleGl'
import type { SceneRemap } from './monPlace'
import { audio, type PcmSeHandle } from '../audio'

interface Props {
  bundle: DsAnimBundle
  view: TerrainView
  sounds: number[] // sons GBA empruntés, joués dans l'ordre aux sons du script DS quand le bruitage Blanc 2 manque
  cry: (pos: number) => void
  camera?: boolean // caméra mobile de Blanc 2 (sinon fixe)
  remap?: SceneRemap // plus ancienne génération : particules recalées des places DS vers les places GBA
  // à chaque image dessinée : caméra du moment et effets sur les monstres ; (null, null) à la fin = tout au repos
  onFrame: (cam: DsCamFrame | null, mons: Map<number, DsMonFx> | null) => void
  bgBack?: React.RefObject<HTMLCanvasElement | null> // fond sous la scène (DS x 0-256, lignes 0-144)
  bgSide?: React.RefObject<HTMLCanvasElement | null> // écran large : même chose sur toute la largeur
  sidePad?: number // marge de bgSide de chaque côté, en pixels de la scène
  onTerrain: (fx: TerrainFx | null) => void
  onDone: () => void
  className?: string
  style?: React.CSSProperties // écran large : le dessin déborde de la scène (view.originX)
}

const FRAME = 1000 / 60
const BG_LINES = 144 // lignes de l'écran DS au-dessus de la boîte de texte : hauteur de la scène

/** Décor 3D pendant l'animation : parties cachées (commande 43) et fondus (commande 42). */
function terrainFx(sc: VmScreen): TerrainFx | null {
  const h = sc.hide
  const fade = (f: VmScreen['stageFade']): TerrainFx['fieldFade'] => (f && f.shown ? { evy: f.shown, color: f.color } : null)
  const fx: TerrainFx = {
    hideField: h.field,
    hideStage: [h.stage || h.stageSide[0], h.stage || h.stageSide[1]],
    fieldFade: fade(sc.fieldFade),
    stageFade: fade(sc.stageFade)
  }
  return fx.hideField || fx.hideStage[0] || fx.hideStage[1] || fx.fieldFade || fx.stageFade ? fx : null
}
const MAX_FRAMES = 3000

export default function DsMoveAnim(p: Props): React.JSX.Element {
  const ref = useRef<HTMLCanvasElement>(null)
  const cb = useRef(p)
  cb.current = p
  useEffect(() => {
    const { bundle } = cb.current
    const canvas = ref.current
    const vm = new DsEffectVm(bundleFiles(bundle), bundle.battle)
    vm.camera.fixed = !cb.current.camera
    let gl: ParticleRenderer | null = null
    try {
      if (canvas) gl = new ParticleRenderer(canvas)
    } catch (e) {
      console.error('particules DS :', e)
    }
    let finished = false
    // bruitages Blanc 2 en cours, par joueur du script
    const playing = new Map<number, { h: PcmSeHandle; loop: boolean }>()
    const stopPlayer = (player: number): void => {
      playing.get(player)?.h.stop()
      playing.delete(player)
    }
    const stopLoops = (): void => {
      for (const [pl, x] of playing) if (x.loop) stopPlayer(pl)
    }
    const finish = (): void => {
      if (finished) return
      finished = true
      stopLoops()
      cb.current.onFrame(null, null)
      cb.current.onTerrain(null)
      for (const c of [cb.current.bgBack?.current, cb.current.bgSide?.current]) {
        c?.getContext('2d')?.clearRect(0, 0, c.width, c.height)
        if (c) c.style.zIndex = ''
      }
      cb.current.onDone()
    }
    if (!vm.start(bundle.move)) {
      finish()
      return
    }
    let heard = 0
    let seCount = 0
    let gba = false // un son GBA emprunté a été joué
    const playSounds = (): void => {
      const list = vm.screen.sounds
      while (heard < list.length && list[heard].at <= vm.frame) {
        const s = list[heard++]
        if (s.kind === 'se') {
          const ds = bundle.ses?.[s.id]
          if (ds) {
            stopPlayer(s.player)
            // volume 0 dans le script : volume par défaut (supposé, beaucoup de bruitages sinon muets)
            const h = audio.playPcmSe(ds, { pan: s.pan / 128, pitch: s.pitch, volume: s.volume || 127 })
            if (h) playing.set(s.player, { h, loop: ds.loop })
            continue
          }
          const ids = cb.current.sounds
          const id = ids[Math.min(seCount++, ids.length - 1)]
          if (id !== undefined) (void audio.playSe(id, s.pan / 128)), (gba = true)
        } else if (s.kind === 'stopSe') {
          stopPlayer(s.player)
          if (gba) audio.stopSe()
        } else if (s.kind === 'slideSe') {
          const x = playing.get(s.player)
          const k = s.param === 'pan' ? 1 / 128 : 1
          x?.h.slide(s.param, s.from * k, s.to * k, s.frames / 60)
        } else if (s.kind === 'cry') cb.current.cry(s.pos)
      }
    }
    const monFx = (cam: DsCamFrame): Map<number, DsMonFx> => {
      const out = new Map<number, DsMonFx>()
      for (const [pos, m] of vm.mons.mons) if (pos < 8) out.set(pos, dsMonFx(m, pos, cam, vm.scene.style))
      return out
    }
    // caméra lissée : entre l'avant-dernière et la dernière image de la machine
    let prevView = vm.camera.view()
    let curView = prevView
    const same = (a: typeof prevView, b: typeof prevView): boolean => a.eye.every((v, i) => v === b.eye[i]) && a.target.every((v, i) => v === b.target[i])
    const lerp = (a: number[], b: number[], t: number): [number, number, number] => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t) as [number, number, number]
    // fond plein écran : redessiné quand sa place, sa vague ou ses couleurs changent
    let bgKey = ''
    let pal: Uint8Array | null = null
    let palKey = ''
    let terrainKey = 'null'
    const paintBg = (): void => {
      const sc = vm.screen
      const bg = sc.bg && !sc.hide.bg3 ? bundle.bgs[sc.bg.file] : undefined
      const pk = bg ? `${sc.bg!.file}:${sc.palAnim?.file}:${sc.palAnim?.row}:${sc.bgPalFade?.shown}:${sc.bgPalFade?.color}` : ''
      if (bg && pk !== palKey) (pal = bgPalette(bg, sc.palAnim, bundle.palColors, sc.bgPalFade)), (palKey = pk)
      const key = bg ? `${pk}:${sc.bg!.x}:${sc.bg!.y}:${sc.wave ? sc.wave.counter : -1}:${sc.bg!.priority}` : ''
      if (key === bgKey) return
      bgKey = key
      const pad = cb.current.sidePad ?? 0
      for (const [c, left] of [[cb.current.bgBack?.current, 0], [cb.current.bgSide?.current, -Math.round((pad * 256) / 240)]] as const) {
        if (!c) continue
        const w = Math.round(256 - 2 * left)
        if (c.width !== w || c.height !== BG_LINES) (c.width = w), (c.height = BG_LINES)
        const g = c.getContext('2d')
        if (!g) continue
        if (!bg || !pal) {
          g.clearRect(0, 0, c.width, c.height)
          continue
        }
        const img = g.createImageData(w, BG_LINES)
        drawBg(img.data, w, BG_LINES, left, bg, pal, sc.bg!.x, sc.bg!.y, sc.wave)
        g.putImageData(img, 0, 0)
      }
      const back = cb.current.bgBack?.current
      if (back) back.style.zIndex = bg && sc.bg!.priority === 0 ? '15' : '' // priorité 0 : devant les monstres
    }
    const paintTerrain = (): void => {
      const fx = terrainFx(vm.screen)
      const k = JSON.stringify(fx)
      if (k !== terrainKey) (terrainKey = k), cb.current.onTerrain(fx)
    }
    const paint = (cam: DsCamFrame, stepped: boolean): void => {
      if (stepped) {
        paintBg()
        paintTerrain()
      }
      if (!gl || !canvas) return
      const k = window.devicePixelRatio || 1
      const w = Math.max(1, Math.round(canvas.clientWidth * k))
      const h = Math.max(1, Math.round(canvas.clientHeight * k))
      if (canvas.width !== w || canvas.height !== h) (canvas.width = w), (canvas.height = h)
      gl.draw(vm.parts, cb.current.view, w, h, cam, cb.current.remap)
    }
    let raf = 0
    let last = performance.now()
    let acc = 0
    const tick = (now: number): void => {
      acc = Math.min(acc + now - last, FRAME * 4)
      last = now
      let stepped = false
      while (acc >= FRAME && !vm.done) {
        acc -= FRAME
        prevView = curView
        vm.step()
        curView = vm.camera.view()
        playSounds()
        stepped = true
        if (vm.frame > MAX_FRAMES) vm.stopped = true
      }
      if (vm.done) {
        finish()
        return
      }
      const still = same(prevView, curView)
      if (stepped || !still) {
        const t = still ? 1 : Math.min(1, acc / FRAME)
        const cam = vmCamFrame({ eye: lerp(prevView.eye, curView.eye, t), target: lerp(prevView.target, curView.target, t) })
        paint(cam, stepped)
        cb.current.onFrame(cam, monFx(cam))
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      stopLoops()
      gl?.dispose()
    }
  }, [])
  return <canvas ref={ref} className={p.className ?? 'pointer-events-none absolute top-0 h-full w-full'} style={{ left: 0, ...p.style }} />
}
