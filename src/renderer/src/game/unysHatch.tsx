// Éclosion à Unys : la scène de la console (unysHatchShow), puis la phrase et « donner un surnom ? » dans le cadre.
import { useEffect, useRef, useState } from 'react'
import type { Img } from '@shared/dsImg'
import { write } from '@shared/dsImg'
import { UnysHatchShow } from '@shared/unysHatchShow'
import { drawYesNo, YES_NO } from '@shared/unysGrowDraw'
import { tr } from '@shared/lang/tr'
import { audio, SE } from '../audio'
import { pixelsOf, useFrames } from './unysFrames'
import { unysStage } from './unysStage'
import type { UnysSkinKit } from './unysKit'

interface Props {
  kit: UnysSkinKit
  species: number
  shiny: boolean
  /** Phrase à montrer (vide pendant la scène) et, à la question du surnom, la réponse choisie. */
  message: string
  ask: boolean | null
  onShown: () => void
  onClick: () => void
  onHover: (yes: boolean) => void
  onPick: (yes: boolean) => void
}

export default function UnysHatch({ kit, species, shiny, message, ask, onShown, onClick, onHover, onPick }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [frame, setFrame] = useState<(() => (() => Img) | null) | null>(null)
  const state = useRef({ message, ask, onShown })
  state.current = { message, ask, onShown }

  useEffect(() => {
    let alive = true
    const load = async (dex: number, rare: boolean): Promise<Img> => pixelsOf((await window.api.getBattleSprites(dex, rare)).front!)
    void Promise.all([window.api.getEggGfx().then((g) => pixelsOf(g.front!)), load(species, shiny)]).then(
      ([egg, born]) => {
        if (!alive) return
        const data = kit.art.more.fx.hatch
        const stage = unysStage(data)
        const scene = new UnysHatchShow(data.spa, data.frames, egg, born)
        setFrame(() => () => {
          for (const c of scene.step()) {
            if (c === 'crack') void audio.playSe(SE.ball)
            else if (c === 'burst') void audio.playSe(SE.eggHatch)
            else if (c === 'cry') void audio.playCry(species)
            else state.current.onShown()
          }
          return () => {
            const s = state.current
            const out = scene.draw(kit, stage, kit.frame, s.message)
            if (s.ask !== null) drawYesNo(out, kit, kit.frame, [tr('OUI', 'YES'), tr('NON', 'NO')], s.ask, write)
            return out
          }
        })
      },
      () => state.current.onShown() // sprite illisible : on passe à la phrase
    )
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [species, shiny])
  useFrames(canvas, frame)

  return (
    <div className="relative aspect-[4/3] h-full max-h-screen max-w-full">
      <canvas ref={canvas} width={256} height={192} onClick={onClick} className="h-full w-full" style={{ imageRendering: 'pixelated' }} />
      {ask !== null &&
        [true, false].map((v, i) => (
          <button
            key={String(v)}
            type="button"
            tabIndex={-1}
            aria-label={v ? tr('OUI', 'YES') : tr('NON', 'NO')}
            onMouseEnter={() => onHover(v)}
            onClick={() => onPick(v)}
            className="absolute"
            style={{ left: `${(YES_NO.x / 256) * 100}%`, top: `${((YES_NO.y + i * YES_NO.h) / 192) * 100}%`, width: `${(YES_NO.w / 256) * 100}%`, height: `${(YES_NO.h / 192) * 100}%` }}
          />
        ))}
    </div>
  )
}
