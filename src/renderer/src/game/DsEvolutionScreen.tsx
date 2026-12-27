import { useCallback, useEffect, useRef, useState } from 'react'
import { EvolutionShow, type EvoCue } from '@shared/dsEvolution'
import type { Img } from '@shared/dsImg'
import type { EvoInfo } from '@shared/evolution'
import { tr } from '@shared/lang/tr'
import type { PendingLearn } from '@shared/moveLearn'
import { audio, SCENE_BGM } from '../audio'
import EvoStage, { imageOf } from './EvoStage'
import MoveLearnPanel from './MoveLearnPanel'
import ModernTextbox from './ModernTextbox'
import { useBoxLook } from './DialogBox'
import type { DsSkin } from './dsSkin'

// Évolution « comme la ROM » : la scène de la console (Platine, HeartGold) sur toute la fenêtre.
// Rien n'attend l'autre joueur, et tout avance seul (seul le choix d'attaque demande une réponse).
async function frameOf(dex: number, shiny: boolean, look: EvoInfo['fromLook']): Promise<Img> {
  const sprites = await window.api.getBattleSprites(dex, shiny, { ...look, scene: true })
  return imageOf(sprites.gen4?.front.frames[0] ?? sprites.front!)
}

interface Props {
  skin: DsSkin
  evo: EvoInfo
  onDone: (evolved: boolean, message: string) => void
  onFail: () => void // image absente : l'écran ordinaire prend la suite
}

export default function DsEvolutionScreen({ skin, evo, onDone, onFail }: Props) {
  const show = useRef<EvolutionShow | null>(null)
  const [lines, setLines] = useState<string[]>([])
  const [learn, setLearn] = useState<{ pending: PendingLearn; message: string } | null>(null)
  const look = useBoxLook()
  const props = useRef({ onDone, onFail })
  props.current = { onDone, onFail }
  const result = useRef<{ ok: boolean; message: string; learn?: PendingLearn }>({ ok: false, message: '' })

  useEffect(() => {
    const data = skin.menus!.evolution!
    let alive = true
    void Promise.all([frameOf(evo.fromDex, evo.shiny, evo.fromLook), frameOf(evo.toDex, evo.shiny, evo.toLook)]).then(
      (mons) => {
        if (!alive) return
        const spa = Uint8Array.from(atob(data.spa), (ch) => ch.charCodeAt(0))
        show.current = new EvolutionShow(spa, data.texts, evo.fromName, evo.toName, mons as [Img, Img])
      },
      () => alive && props.current.onFail()
    )
    return () => {
      alive = false
      show.current = null
    }
  }, [evo, skin])

  const cue = (c: EvoCue, scene: EvolutionShow): void => {
    if (c.kind === 'cry') void audio.playCry(c.which ? evo.toDex : evo.fromDex)
    else if (c.kind === 'se') void audio.playSe(c.id)
    else if (c.kind === 'bgm') void audio.playChain(SCENE_BGM.evolutionIntro, SCENE_BGM.evolution)
    else if (c.kind === 'stopBgm') audio.stopSong(0)
    else if (c.kind === 'fanfare') (audio.stopSong(150), void audio.fanfare(259))
    else if (c.kind === 'evolve')
      void window.api.evoDo(evo.uid, evo.to, evo.item).then((r) => {
        result.current = r
        scene.result(r.ok, r.message)
      })
    else {
      const r = result.current
      if (scene.cancelled) {
        void window.api.evoDecline(evo.uid)
        props.current.onDone(false, tr(`${evo.fromName} n’évolue plus.`, `${evo.fromName} stopped evolving.`))
      } else if (r.learn) setLearn({ pending: r.learn, message: r.message })
      else props.current.onDone(r.ok, r.message)
    }
  }

  const ended = useRef(false)
  const shownText = useRef('')
  const tick = (): ((cols: number, rows: number) => Img) | null => {
    const scene = show.current
    if (!scene) return (cols, rows) => ({ width: cols, height: rows, rgba: new Uint8Array(cols * rows * 4) })
    if (ended.current) return null
    for (const c of scene.step()) {
      cue(c, scene)
      if (c.kind === 'end') ended.current = true
    }
    const text = scene.lines(skin).join('\n')
    if (text !== shownText.current) {
      shownText.current = text
      setLines(scene.lines(skin))
    }
    const data = skin.menus!.evolution!
    return (cols, rows) => scene.draw(skin, data.bg, cols, rows, look === 'rom')
  }
  const cancel = useCallback(() => show.current?.cancel(), [])

  return (
    <EvoStage screen={[256, 192]} fps={30} tick={tick} keys={!learn} onCancel={cancel} box={look === 'hud' ? () => <ModernTextbox layout={0} lines={lines} /> : undefined}>
      {learn && <MoveLearnPanel uid={learn.pending.uid} only={learn.pending.moves} onDone={(m) => props.current.onDone(true, [learn.message, m].filter(Boolean).join(' '))} />}
    </EvoStage>
  )
}
