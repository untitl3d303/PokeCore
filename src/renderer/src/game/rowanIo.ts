// Branche le déroulé du discours de Sinnoh sur l'écran : texte lettre à lettre, menus, touches et sons.
// Un appui qui n'est attendu par rien est perdu : aucun texte ne peut être sauté d'avance.
import type { Img } from '@shared/dsImg'
import type { RowanIo } from '@shared/rowanFlow'
import { rowanFill, rowanPages, type RowanData, type RowanPage } from '@shared/rowanIntro'
import { menuHeight, menuWidth, SCREEN, type Menu, type Stage } from '@shared/rowanStage'
import { DS_DIALOG, DS_MENU, type DsUi } from '@shared/dsUi'
import { tr } from '@shared/lang/tr'
import { audio } from '../audio'
import { getDialogStyle } from './dialogStyle'

export type Press = 'ok' | 'back' | 'up' | 'down' | 'left' | 'right' | 'boy' | 'girl' | { menu: number }

const FRAME = 1000 / 60
const PADDING = 8

export interface RowanHost {
  data: RowanData
  ui: DsUi<Img>
  alive: () => boolean
  stage: () => Stage
  set: (patch: Partial<Stage>) => void
  /** Le prochain appui du joueur. */
  press: (handle: ((p: Press) => void) | null) => void
  askName: (who: 'player' | 'rival', def: string) => Promise<string>
}

export function createRowanIo(h: RowanHost): RowanIo {
  let player = ''
  let rival = ''
  const { data, ui } = h
  // Horloge à 60 pas par seconde, calée sur les images de l'écran : un pas en retard est rattrapé au suivant.
  // (Des minuteurs mis bout à bout s'ajoutaient leurs retards : tout saccadait.)
  let last = 0 // heure prévue du dernier pas
  const wait = (frames: number): Promise<void> =>
    new Promise((r) => {
      const now = performance.now()
      const at = (Math.abs(now - last) < 3 * FRAME ? last : now) + frames * FRAME
      const tick = (): void => {
        if (!h.alive()) return
        if (performance.now() < at - 1) return void requestAnimationFrame(tick)
        last = at
        r()
      }
      requestAnimationFrame(tick)
    })
  const next = (): Promise<Press> =>
    new Promise((resolve) =>
      h.press((p) => {
        h.press(null)
        resolve(p)
      })
    )
  const confirm = async (accept: (p: Press) => boolean = (p) => p === 'ok'): Promise<void> => {
    while (!accept(await next()));
  }
  const se = (id: number): void => void (id >= 0 && audio.playSe(id))
  const fill = (t: number | string): string => (typeof t === 'string' ? t : rowanFill(data.texts[t], player, rival))

  // une page s'écrit lettre à lettre, après ce qui est déjà à l'écran (kept) ; un appui la finit d'un coup
  const type = ({ lines, kept }: RowanPage): Promise<void> =>
    new Promise((resolve) => {
      const total = [...lines.join('')].length
      let shown = kept
      const show = (): void => h.set({ page: { lines, shown, waiting: false } })
      show()
      const end = (): void => {
        window.clearInterval(timer)
        h.press(null)
        shown = total
        show()
        resolve()
      }
      const timer = window.setInterval(() => {
        if (!h.alive()) return window.clearInterval(timer)
        shown++
        if (shown >= total) end()
        else show()
      }, getDialogStyle().speed)
      // un clic sur un personnage pendant l'écriture finit aussi la page
      h.press((p) => (p === 'ok' || p === 'back' || p === 'boy' || p === 'girl') && end())
    })

  return {
    stage: h.stage,
    set: h.set,
    wait,
    say: async (t) => {
      for (const page of rowanPages(fill(t))) {
        await type(page)
        if (!page.wait) continue
        h.set({ page: { ...h.stage().page!, waiting: true } })
        await confirm((p) => p === 'ok' || p === 'back')
        se(data.sounds.select)
        h.set({ page: { ...h.stage().page!, waiting: false } })
      }
    },
    block: async (t, x, top, ink) => {
      const lines = fill(t).replace(/[\r\f]+$/, '').split(/[\n\r\f]/)
      const block = { lines, x: x * 8, y: top(lines.length) * 8, ink }
      h.set({ page: null })
      const fade = async (from: number, to: number): Promise<void> => {
        for (let i = 1; i <= 16; i++) {
          await wait(1)
          h.set({ block: { ...block, a: from + ((to - from) * i) / 16 } })
        }
      }
      await fade(0, 1)
      await confirm((p) => p === 'ok' || p === 'back')
      se(data.sounds.select)
      await fade(1, 0)
      h.set({ block: null })
    },
    menu: async (kind, ids, back) => {
      const options = ids.map((t) => fill(t).trim())
      const w = menuWidth(ui, options)
      const middle = kind === 'yesnoMiddle' // au milieu, au-dessus de la boîte
      const at: Menu = {
        options,
        cursor: 0,
        w,
        x: middle ? Math.floor((SCREEN.w - w) / 16) * 8 : kind === 'info' ? 0 : PADDING,
        y: middle ? Math.floor((DS_DIALOG.box.y - menuHeight(options)) / 16) * 8 : DS_MENU.lineHeight
      }
      h.set({ menu: at })
      let cursor = 0
      for (;;) {
        const p = await next()
        const move = p === 'up' || p === 'left' ? -1 : p === 'down' || p === 'right' ? 1 : 0
        if (move) {
          cursor = (cursor + move + options.length) % options.length
          se(data.sounds.select)
          h.set({ menu: { ...at, cursor } })
          continue
        }
        if (p === 'ok' || typeof p === 'object') {
          if (typeof p === 'object') cursor = p.menu
          break
        }
        if (p === 'back' && back) {
          cursor = -1
          break
        }
      }
      se(data.sounds.select)
      h.set({ menu: null })
      return cursor
    },
    input: async () => {
      for (;;) {
        const p = await next()
        if (p === 'ok' || p === 'left' || p === 'right' || p === 'boy' || p === 'girl') return p
      }
    },
    hint: (on) => h.set({ hint: on ? tr('Appuie pour ouvrir', 'Press to open') : null }),
    askName: h.askName,
    names: (p, r) => {
      player = p
      rival = r
    },
    sound: (s) => {
      if (s === 'bgm') void (data.sounds.bgm >= 0 && audio.playSong(data.sounds.bgm, { loop: true, fadeMs: 0 }))
      else if (s === 'oak') void ((data.sounds.oak ?? -1) >= 0 && audio.playSong(data.sounds.oak!, { loop: true, fadeMs: 0 }))
      else if (s === 'stop') audio.stopSong(800)
      else if (s === 'cry') void audio.playCry(data.creature)
      else se(data.sounds[s] ?? -1)
    }
  }
}
