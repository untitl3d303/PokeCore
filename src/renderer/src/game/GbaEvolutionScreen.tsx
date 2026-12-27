import { useCallback, useEffect, useRef, useState } from 'react'
import type { BattleUi } from '@shared/battleUi'
import type { EvoInfo } from '@shared/evolution'
import { GbaEvolutionShow, GBA_SCENE, type GbaCue, type GbaEvolutionArt, type MonImage } from '@shared/gbaEvolution'
import { drawTick, AFFINE_SIZE } from '@shared/monAnim'
import { tr } from '@shared/lang/tr'
import type { PendingLearn } from '@shared/moveLearn'
import { audio } from '../audio'
import EvoStage, { imageOf } from './EvoStage'
import MoveLearnPanel from './MoveLearnPanel'
import GbaTextbox from './GbaTextbox'
import ModernTextbox from './ModernTextbox'
import { useBoxLook } from './DialogBox'

// Image d'un monstre et, à Émeraude, son entrée animée image par image.
async function monOf(dex: number, shiny: boolean, look: EvoInfo['fromLook'], animated: boolean): Promise<MonImage> {
  const s = await window.api.getBattleSprites(dex, shiny, look)
  const still = await imageOf(s.front!)
  const front = animated ? s.anim?.front : undefined
  if (!front) return { still }
  const sheet = await imageOf(front.sheet)
  const src = new Uint8ClampedArray(sheet.rgba.buffer)
  const anim = front.ticks.map((t) => {
    const out = new Uint8ClampedArray(AFFINE_SIZE * AFFINE_SIZE * 4)
    drawTick(src, sheet.width, t, out)
    return { img: { width: AFFINE_SIZE, height: AFFINE_SIZE, rgba: new Uint8Array(out.buffer) }, dx: t[1], dy: t[2] }
  })
  return { still, anim }
}

interface Props {
  art: GbaEvolutionArt
  evo: EvoInfo
  onDone: (evolved: boolean, message: string) => void
  onFail: () => void // image absente : l'écran ordinaire prend la suite
}

export default function GbaEvolutionScreen({ art, evo, onDone, onFail }: Props) {
  const show = useRef<GbaEvolutionShow | null>(null)
  const [lines, setLines] = useState<string[]>([])
  const [learn, setLearn] = useState<{ pending: PendingLearn; message: string } | null>(null)
  const [ui, setUi] = useState<BattleUi | null>(null)
  const look = useBoxLook()
  const result = useRef<{ ok: boolean; message: string; learn?: PendingLearn }>({ ok: false, message: '' })
  const props = useRef({ onDone, onFail })
  props.current = { onDone, onFail }

  useEffect(() => {
    let alive = true
    void window.api.getBattleUi().then((u) => alive && setUi(u))
    void Promise.all([imageOf(art.terrain), monOf(evo.fromDex, evo.shiny, evo.fromLook, art.emerald), monOf(evo.toDex, evo.shiny, evo.toLook, art.emerald)]).then(
      ([terrain, from, to]) => {
        if (alive) show.current = new GbaEvolutionShow(art, evo.fromName, evo.toName, terrain, [from, to])
      },
      () => alive && props.current.onFail()
    )
    return () => {
      alive = false
      show.current = null
      audio.stopSe()
    }
  }, [art, evo])

  const cue = (c: GbaCue, scene: GbaEvolutionShow): void => {
    if (c.kind === 'cry') void audio.playCry(c.which ? evo.toDex : evo.fromDex)
    else if (c.kind === 'intro') {
      audio.stopSong(0)
      void audio.playSe(art.sounds.intro).then((s) => scene.introLength(Math.round(s * 60)))
    } else if (c.kind === 'bgm') void audio.playSong(art.sounds.loop, { loop: true, fadeMs: 0 })
    else if (c.kind === 'se') void audio.playSe(c.id)
    else if (c.kind === 'stopBgm') (audio.stopSong(0), audio.stopSe())
    else if (c.kind === 'fanfare') void audio.fanfare(art.sounds.done)
    else if (c.kind === 'evolve')
      void window.api.evoDo(evo.uid, evo.to, evo.item).then((r) => {
        result.current = r
        scene.result(r.ok, r.message)
      })
    else if (c.kind === 'end') {
      const r = result.current
      if (scene.cancelled) {
        void window.api.evoDecline(evo.uid)
        props.current.onDone(false, tr(`${evo.fromName} n'a pas évolué.`, `${evo.fromName} did not evolve.`))
      } else if (r.learn) setLearn({ pending: r.learn, message: r.message })
      else props.current.onDone(r.ok, r.message)
    }
  }

  const ended = useRef(false)
  const shownText = useRef('')
  const tick = (): ((cols: number, rows: number) => ReturnType<GbaEvolutionShow['draw']>) | null => {
    const scene = show.current
    if (!scene) return (cols, rows) => ({ width: cols, height: rows, rgba: new Uint8Array(cols * rows * 4) })
    if (ended.current) return null
    for (const c of scene.step()) {
      cue(c, scene)
      if (c.kind === 'end') ended.current = true
    }
    const text = scene.lines().join('\n')
    if (text !== shownText.current) {
      shownText.current = text
      setLines(scene.lines())
    }
    return (cols, rows) => scene.draw(cols, rows)
  }
  const cancel = useCallback(() => show.current?.cancel(), [])

  return (
    <EvoStage
      screen={[GBA_SCENE.w, GBA_SCENE.h + GBA_SCENE.box]}
      fps={60}
      tick={tick}
      keys={!learn}
      onCancel={cancel}
      box={() => (look === 'rom' && ui?.textbox && ui.fontNormal ? <GbaTextbox ui={ui} layout={0} lines={lines} /> : <ModernTextbox layout={0} lines={lines} />)}
    >
      {learn && <MoveLearnPanel uid={learn.pending.uid} only={learn.pending.moves} onDone={(m) => props.current.onDone(true, [learn.message, m].filter(Boolean).join(' '))} />}
    </EvoStage>
  )
}
