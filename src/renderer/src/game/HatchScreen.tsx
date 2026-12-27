import { useEffect, useRef, useState } from 'react'
import type { DaycareTick } from '@shared/daycare'
import { tr } from '@shared/lang/tr'
import { audio, SCENE_BGM, SE } from '../audio'
import { isBackKey } from './controls'
import { isConfirmKey, menuDirection } from './menuNav'
import NicknameDialog from './NicknameDialog'
import UnysHatch from './unysHatch'
import { useUnysKit } from './unysKit'
import { MonFrontOnce } from './gbaMonAnimCanvas'
import type { MonAnims } from '@shared/monAnim'

type Hatch = NonNullable<DaycareTick['hatch']>

// Éclosion, dans l'ordre du jeu d'origine (60 images par seconde) : l'oeuf apparaît, se balance et se fissure par trois fois
// (éclats, bruit de balle), flash blanc, l'oeuf disparaît, le monstre sort, cri, jingle, « vient de sortir de l'OEUF ! »,
// puis proposition de surnom. Graphismes (4 images d'oeuf, 4 éclats, image du monstre) lus dans la ROM.
const EGG_X = 120 // centre de l'oeuf sur l'écran GBA (240 x 160)
const EGG_Y = 75
const T = { start: 30, e0: 51, e1: 82, e1End: 103, e2: 134, e2End: 173, hold: 224, flash: 240, end: 281 } // images clés

interface Shard {
  x: number
  y: number
  vx: number
  vy: number
  anim: number
}
interface Frame {
  f: number
  eggFrame: number
  dx: number
  eggHidden: boolean
  white: number
  monY: number | null
  shards: Shard[]
}

const sin256 = (i: number, amp: number): number => Math.round(Math.sin(((i & 255) / 256) * Math.PI * 2) * amp)

export default function HatchScreen({ hatch, onDone }: { hatch: Hatch; onDone: () => void }) {
  const [gfx, setGfx] = useState<{ hatch: string | null; shard: string | null; front: string | null } | null>(null)
  const [mon, setMon] = useState<string | null>(null)
  const [monAnim, setMonAnim] = useState<MonAnims | undefined>(undefined) // Émeraude : la créature s'anime une fois sortie
  const [fr, setFr] = useState<Frame>({ f: 0, eggFrame: 0, dx: 0, eggHidden: false, white: 0, monY: null, shards: [] })
  const [phase, setPhase] = useState<'anim' | 'text' | 'ask' | 'nick' | 'cry'>('anim')
  const [yes, setYes] = useState(true)
  const [name, setName] = useState(hatch.name)
  const unys = useUnysKit()
  const songs = useRef<{ intro: number; loop: number; done: number }>({ intro: SCENE_BGM.evolutionIntro, loop: SCENE_BGM.evolution, done: SE.evolved })

  useEffect(() => {
    let alive = true
    void window.api.getEggGfx().then((g) => alive && setGfx(g))
    void window.api.getBattleSprites(hatch.species, hatch.shiny).then((s) => alive && (setMon(s.front), setMonAnim(s.anim)))
    // musique de l'éclosion : celle de l'évolution, dans les numéros du jeu en cours (Émeraude n'a pas ceux de Rouge Feu)
    void Promise.resolve(window.api.getGbaEvolution()).catch(() => null).then((art) => {
      if (!alive) return
      if (art) songs.current = art.sounds
      void audio.playChain(songs.current.intro, songs.current.loop)
    })
    return () => {
      alive = false
    }
  }, [hatch])

  // la boucle d'images : l'état de chaque image est recalculé à partir du numéro d'image
  const state = useRef({ eggFrame: 0, shards: [] as Shard[], last: -1 })
  useEffect(() => {
    if (!gfx || unys) return
    const s = state.current
    const t0 = performance.now()
    let raf = 0
    const shard = (n: number): void => {
      for (let i = 0; i < n; i++) s.shards.push({ x: EGG_X, y: 60, vx: (Math.random() - 0.5) * 900, vy: -300 - Math.random() * 600, anim: Math.floor(Math.random() * 4) })
    }
    const sound = (): void => void audio.playSe(SE.ball)
    const step = (f: number): void => {
      if (f === T.start + 15) { s.eggFrame = 1; sound(); shard(1) }
      if (f === T.e1 + 15) { s.eggFrame = 2; sound() }
      if (f === T.e2 + 15) { sound(); shard(2) }
      if (f === T.e2 + 30) sound()
      if (f >= T.hold && f < T.hold + 4) shard(4)
      if (f === T.flash) void audio.playSe(SE.eggHatch)
      for (const p of s.shards) {
        p.x += p.vx / 256
        p.y += p.vy / 256
        p.vy += 100
      }
      s.shards = s.shards.filter((p) => !(p.y > 80 && p.vy > 0))
    }
    const loop = (now: number): void => {
      const f = Math.floor((now - t0) / (1000 / 60))
      while (s.last < f) step(++s.last)
      let dx = 0
      if (f >= T.start && f < T.e0) dx = sin256((f - T.start) * 20, 1)
      else if (f >= T.e1 && f < T.e1End) dx = sin256((f - T.e1) * 20, 2)
      else if (f >= T.e2 && f < T.e2End) dx = sin256((f - T.e2) * 20, 2)
      const flashing = f >= T.hold && f < T.flash
      const white = f < T.hold ? 0 : flashing ? (f - T.hold) / 16 : f < T.flash + 8 ? 1 : f < T.flash + 24 ? 1 - (f - T.flash - 8) / 16 : 0
      const monY = f >= T.flash ? Math.min(10, f - T.flash) : null
      setFr({ f, eggFrame: s.eggFrame, dx, eggHidden: f >= T.flash, white, monY, shards: [...s.shards] })
      if (f >= T.end) {
        setPhase('cry')
        return
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [gfx])

  // cri puis jingle, puis le texte
  useEffect(() => {
    if (phase !== 'cry') return
    let alive = true
    // avec un mouvement d'entrée, l'image lance le cri avec lui (comme la console) et le texte attend sa fin
    if (!monAnim) void audio.playCry(hatch.species)
    const timer = setTimeout(() => {
      if (!alive) return
      void audio.playSe(songs.current.done)
      setPhase('text')
    }, Math.max(1300, ((monAnim?.front.ticks.length ?? 0) * 1000) / 60 + 200))
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [phase, hatch.species, monAnim])

  const finish = (): void => {
    audio.stopSong(200)
    onDone()
  }

  useEffect(() => {
    if (phase === 'nick' || phase === 'anim' || phase === 'cry') return
    const onKey = (e: KeyboardEvent): void => {
      e.preventDefault()
      e.stopPropagation()
      if (phase === 'text') {
        if (isConfirmKey(e.keyCode) || isBackKey(e)) setPhase('ask')
        return
      }
      const d = menuDirection(e.keyCode)
      if (d === 'up' || d === 'down' || d === 'left' || d === 'right') setYes((v) => !v)
      else if (isBackKey(e)) finish()
      else if (isConfirmKey(e.keyCode)) {
        if (yes) setPhase('nick')
        else finish()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, yes])

  const SCALE = 3
  const sprite = (src: string | null, w: number, h: number, x: number, y: number, extra: React.CSSProperties = {}): React.ReactNode =>
    src ? <div style={{ position: 'absolute', left: x, top: y, width: w, height: h, backgroundImage: `url(${src})`, imageRendering: 'pixelated', ...extra }} /> : null

  const nickname = phase === 'nick' && (
    <NicknameDialog
      species={name}
      initial={name}
      onDone={(nick) => {
        if (nick) setName(nick)
        void (nick ? window.api.setNickname(hatch.slot, nick) : Promise.resolve()).then(finish)
      }}
    />
  )
  if (unys)
    return (
      <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black">
        <UnysHatch
          kit={unys}
          species={hatch.species}
          shiny={hatch.shiny}
          message={phase === 'text' ? hatch.text : phase === 'ask' ? hatch.nickText.replace(/\n/g, ' ') : ''}
          ask={phase === 'ask' ? yes : null}
          onShown={() => (void audio.playSe(songs.current.done), setPhase('text'))}
          onClick={() => phase === 'text' && setPhase('ask')}
          onHover={setYes}
          onPick={(v) => (v ? setPhase('nick') : finish())}
        />
        {nickname}
      </div>
    )
  return (
    <div className="fixed inset-0 z-[80] flex flex-col items-center justify-center gap-4 bg-black text-white">
      <div className="relative overflow-hidden bg-slate-900" style={{ width: 240 * SCALE, height: 160 * SCALE }}>
        <div style={{ position: 'absolute', inset: 0, transform: `scale(${SCALE})`, transformOrigin: '0 0', width: 240, height: 160 }}>
          {mon && fr.monY !== null && (
            <div style={{ position: 'absolute', left: EGG_X - 32, top: 28 - fr.monY, width: 64, height: 64 }}>
              {phase === 'anim' ? (
                <img src={mon} alt="" draggable={false} className="h-full w-full" style={{ imageRendering: 'pixelated' }} />
              ) : (
                <MonFrontOnce anim={monAnim} src={mon} alt="" className="h-full w-full" onStart={() => void audio.playCry(hatch.species)} />
              )}
            </div>
          )}
          {!fr.eggHidden &&
            (gfx?.hatch
              ? sprite(gfx.hatch, 32, 32, EGG_X - 16 + fr.dx, EGG_Y - 16, { backgroundPosition: `-${fr.eggFrame * 32}px 0` })
              : gfx?.front && <img src={gfx.front} alt="" style={{ position: 'absolute', left: EGG_X - 32 + fr.dx, top: EGG_Y - 40, width: 64, height: 64, imageRendering: 'pixelated' }} />)}
          {fr.shards.map((p, i) => <span key={i}>{sprite(gfx?.shard ?? null, 8, 8, p.x - 4, p.y - 4, { backgroundPosition: `-${p.anim * 8}px 0` })}</span>)}
          <div style={{ position: 'absolute', inset: 0, background: '#fff', opacity: fr.white, pointerEvents: 'none' }} />
        </div>
      </div>
      <div className="h-20 w-[720px] rounded-xl border-4 border-slate-500 bg-slate-100 p-3 text-lg font-semibold text-slate-900">
        {phase === 'text' && hatch.text}
        {phase === 'ask' && (
          <div className="flex items-center justify-between">
            <span className="whitespace-pre-line">{hatch.nickText}</span>
            <span className="flex flex-col gap-1 text-base">
              {[true, false].map((v) => (
                <button
                  key={String(v)}
                  type="button"
                  tabIndex={-1}
                  onMouseEnter={() => setYes(v)}
                  onClick={() => (v ? setPhase('nick') : finish())}
                  className={`rounded px-3 ${yes === v ? 'bg-[var(--accent)] text-white' : ''}`}
                >
                  {v ? tr('OUI', 'YES') : tr('NON', 'NO')}
                </button>
              ))}
            </span>
          </div>
        )}
      </div>
      {nickname}
    </div>
  )
}
