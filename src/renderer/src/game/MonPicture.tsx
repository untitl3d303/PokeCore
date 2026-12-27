import { forwardRef, useEffect, useRef } from 'react'
import type { BattleMon, BattleSprites, PuppetSprite } from '@shared/battle'
import { dsBounds, dsPlace, dsArtScale, type DsShape } from '@shared/dsStage'
import { puppetQuads } from '@shared/mcss'
import { PuppetPlayer, type PuppetMood } from '@shared/puppetPlayer'
import { dsPos } from '@shared/dsEffect/bundle'
import { groundOrigin, picSize, puppetOf } from './monPlace'
import { dsTagAttrs } from './dsMonStyle'
import Gen4Mon, { type G4Enter } from './Gen4Mon'
import GbaMonAnim from './gbaMonAnimCanvas'
import type { EntryCue } from './useBattlePlayback'
import { drawPuppet, paintSheet, readSheet, type PartSheet } from './puppetCanvas'

// Image d'un monstre en combat : fixe, ou animée et placée comme dans Blanc 2 (redessinée à la finesse de l'écran).
interface Props {
  sprites: BattleSprites
  side: 0 | 1 // 0 = de dos (joueur), 1 = de face (adversaire)
  slot?: 0 | 1 | 2
  doubles?: DsShape
  mon: BattleMon
  // pendant une animation d'attaque : image recoloriée, ou couleurs à changer pour un monstre animé
  override?: () => string
  colors?: [number[], number[]]
  style: React.CSSProperties
  enter?: G4Enter // scène DS : moment et façon d'entrer
  entry?: EntryCue // Émeraude : entrée en combat à animer
}

const MonPicture = forwardRef<HTMLDivElement, Props>(function MonPicture({ sprites, side, slot = 0, doubles = false, mon, override, colors, style, enter = null, entry }, ref) {
  const still = (side === 0 ? sprites.back : sprites.front) ?? undefined
  const puppet = puppetOf(sprites, side)
  const size = (side === 0 ? sprites.backSize : sprites.frontSize) ?? 64
  const art4 = sprites.gen4 && (side === 0 ? sprites.gen4.back : sprites.gen4.front)
  // entrée animée d'Émeraude : pas pendant une animation d'attaque ni avec un leurre
  const moving = entry && !override && !mon.sub && sprites.anim && !puppet && !art4 ? sprites.anim : null
  const picture = <img src={override?.() ?? still} alt={mon.name} draggable={false} className="h-full w-full" style={{ imageRendering: 'pixelated' }} />
  const mood: PuppetMood = { status: mon.status, low: (mon.hpBar ?? mon.hp) * 2 <= mon.maxHp }
  return (
    <div ref={ref} className="absolute" style={{ ...style, aspectRatio: '1' }} {...dsTagAttrs(dsPos(side, slot, doubles !== false), picSize(sprites, side, slot, doubles), groundOrigin(sprites, side))}>
      {art4 ? (
        <Gen4Mon art={art4} enter={enter} override={mon.sub ? art4.doll.src : override?.()} down={mon.sub ? art4.doll.dy - art4.dy : 0} alt={mon.name} />
      ) : puppet ? (
        <PuppetCanvas sprite={puppet} size={size} side={side} slot={slot} doubles={doubles} mood={mood} colors={colors} alt={mon.name} />
      ) : moving && entry ? (
        <GbaMonAnim sheet={side === 0 ? moving.back.sheet : moving.front.sheet} ticks={side === 0 ? moving.back.ticks[moving.back.natureMod[mon.natureRank ?? 0] ?? 0] : moving.front.ticks} cue={entry} alt={mon.name}>
          {picture}
        </GbaMonAnim>
      ) : (
        picture
      )}
    </div>
  )
})
export default MonPicture

interface PuppetProps {
  sprite: PuppetSprite
  size: number // côté de l'image fixe, en pixels d'origine : c'est la taille du cadre
  side: 0 | 1
  slot: 0 | 1 | 2
  doubles: DsShape
  mood: PuppetMood
  colors?: [number[], number[]]
  alt: string
}

const FRAME = 1000 / 60

function PuppetCanvas({ sprite, size, side, slot, doubles, mood, colors, alt }: PuppetProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const live = useRef({ mood, colors })
  live.current = { mood, colors }

  useEffect(() => {
    const c = canvas.current
    const g = c?.getContext('2d')
    const frame = c?.parentElement
    if (!c || !g || !frame) return
    const place = dsPlace(side, slot, doubles)
    const shadow = sprite.shadow
    const box = dsBounds(sprite.puppet, place, shadow)
    // cadre = image fixe ; `unit` = un pixel DS en fraction du cadre
    const unit = 1 / (dsArtScale(place) * size)
    const pct = (v: number): string => `${v * 100}%`
    c.style.left = pct(sprite.x / size + box.x0 * unit)
    c.style.top = pct(sprite.y / size + box.y0 * unit)
    c.style.width = pct((box.x1 - box.x0) * unit)
    c.style.height = pct((box.y1 - box.y0) * unit)

    const player = new PuppetPlayer(sprite.puppet)
    const shade = document.createElement('canvas')
    let sheet: PartSheet | null = null
    let raf = 0
    let last = performance.now()
    let drawn = ''
    const tick = (now: number): void => {
      raf = requestAnimationFrame(tick)
      if (!sheet) return
      // au plus un quart de seconde de retard rattrapé (fenêtre cachée)
      for (let n = Math.min(15, Math.floor((now - last) / FRAME)); n > 0; n--) player.tick(live.current.mood)
      if (now - last >= FRAME) last = now - ((now - last) % FRAME)
      const w = Math.round(frame.clientWidth * unit * (box.x1 - box.x0) * Math.min(3, window.devicePixelRatio || 1))
      const h = Math.round((w * (box.y1 - box.y0)) / (box.x1 - box.x0))
      if (w < 1 || h < 1) return
      const quads = puppetQuads(sprite.puppet, player.time, player.pose)
      const { tint } = player
      const key = `${w}|${tint?.alpha ?? 0}${tint?.rgb ?? ''}|${live.current.colors?.[1] ?? ''}|${quads.map((q) => `${q.sx},${q.sy},${q.m}`).join(';')}`
      if (key === drawn) return
      drawn = key
      if (c.width !== w || c.height !== h) {
        c.width = w
        c.height = h
      }
      paintSheet(sheet, live.current.colors)
      drawPuppet(g, { sheet, quads, place, shadow, box, tint }, shade)
    }
    const img = new Image()
    img.onload = () => {
      sheet = readSheet(img)
      last = performance.now()
    }
    img.src = sprite.parts
    raf = requestAnimationFrame(tick)
    return () => {
      img.onload = null
      cancelAnimationFrame(raf)
      c.width = c.height = 1 // efface l'ancien monstre
    }
  }, [sprite, size, side, slot, doubles])

  return <canvas ref={canvas} width={1} height={1} role="img" aria-label={alt} className="absolute max-w-none" style={{ imageRendering: 'auto' }} />
}
