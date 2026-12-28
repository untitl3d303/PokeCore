// Film de Ho-Oh et de Lugia à l'écran : posé dans le cadre du jeu, par-dessus le fondu du script.
// À la moindre panne, ou si rien n'avance (fenêtre cachée), le script continue : le combat doit partir.
import { FALLS_VOLUME, FILM_FPS, FILM_SOUNDS, LegendFilm, LUGIA, type FilmEvent, type LegendFilmData } from '@shared/johtoLegendFilm'
import { audio } from '../audio'
import { DemoGl } from './demoGl'
import { LegendFilmScene } from './johtoLegendFilmScene'

const MAX_TICKS = 3000 // le film en dure bien moins
const GIVE_UP_MS = 45000
const OUT_MS = 200 // le voile s'efface en 6 images, le script rouvre derrière

const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms))

function sound(e: FilmEvent): void {
  // volume de la console au carré, comme les fondus des scripts
  if (e.kind === 'se') void audio.playSe(e.id, 0, e.volume === FALLS_VOLUME ? (e.volume / 127) ** 2 : 1)
  else if (e.kind === 'cry') void audio.playCry(e.id)
  else if (e.kind === 'music') void audio.playSong(e.id, { loop: true, fadeMs: 0 })
  else audio.stopSe()
}

function run(film: LegendFilm, scene: LegendFilmScene, gl: DemoGl, view: HTMLCanvasElement, kept: HTMLCanvasElement): Promise<void> {
  const screen = view.getContext('2d')!
  const past = kept.getContext('2d')!
  return new Promise((resolve, reject) => {
    let last = 0
    let owed = 0
    let ticks = 0
    let over = false
    const end = (error?: Error): void => {
      if (over) return
      over = true
      clearTimeout(guard)
      if (error) reject(error)
      else resolve()
    }
    const guard = setTimeout(() => end(new Error('film trop long')), GIVE_UP_MS)
    const step = (now: number): void => {
      if (over) return
      try {
        if (!view.isConnected) return end()
        owed = Math.min(4, owed + (last ? ((now - last) / 1000) * FILM_FPS : 1))
        last = now
        let drawn = false
        for (; owed >= 1; owed--) {
          const more = film.tick()
          for (const e of film.take()) sound(e)
          if (!more || ++ticks > MAX_TICKS) return end()
          drawn = true
        }
        if (drawn) {
          const { view: camera, parts } = scene.parts(film)
          gl.draw(parts, camera, 0)
          past.globalAlpha = film.blur ? 5 / 16 : 1
          past.drawImage(gl.canvas, 0, 0)
          screen.drawImage(kept, 0, 0)
          screen.globalAlpha = Math.min(1, Math.abs(film.level) / 16)
          screen.fillStyle = film.level > 0 ? '#fff' : '#000'
          screen.fillRect(0, 0, view.width, view.height)
          screen.globalAlpha = 1
        }
      } catch (e) {
        return end(e as Error)
      }
      requestAnimationFrame(step)
    }
    gl.canvas.addEventListener('webglcontextlost', () => end(new Error('contexte 3D perdu')), { once: true })
    requestAnimationFrame(step)
  })
}

export async function playLegendFilm(data: LegendFilmData, box: HTMLElement): Promise<number> {
  const root = document.createElement('div')
  const dark = data.scene === LUGIA ? '#000' : '#fff'
  root.style.cssText = `position:absolute;inset:0;z-index:8;background:${dark};transition:opacity ${OUT_MS}ms linear`
  const view = document.createElement('canvas')
  view.style.cssText = 'width:100%;height:100%;display:block;object-fit:contain;image-rendering:pixelated'
  let gl: DemoGl | null = null
  try {
    const scene = new LegendFilmScene(data)
    const film = new LegendFilm(data.scene, scene.lengths)
    const [w, h] = [box.clientWidth, box.clientHeight]
    const width = Math.round(Math.min(1024, Math.max(256, Math.min(w, (h * 4) / 3) * window.devicePixelRatio)) / 4) * 4
    const canvases = [view, document.createElement('canvas'), document.createElement('canvas')]
    for (const c of canvases) Object.assign(c, { width, height: (width * 3) / 4 })
    gl = new DemoGl(canvases[2])
    box.append(root)
    // sons rendus d'avance (quelques secondes au plus) pour tomber à l'image
    await Promise.race([Promise.all(FILM_SOUNDS.map((id) => audio.warmSong(id).catch(() => {}))), wait(4000)])
    root.append(view)
    await run(film, scene, gl, view, canvases[1])
    root.style.opacity = '0'
    await wait(OUT_MS)
  } catch (e) {
    console.error('[film légendaire]', e)
    audio.stopSe()
  } finally {
    root.remove()
    gl?.dispose()
  }
  return 0
}
