import { useEffect, useMemo, useRef, useState } from 'react'
import { DEFAULT_LOOK, lookOrDefault, originalLook, randomLook, type Look } from '@shared/avatar'
import { FRAME_H, FRAME_W } from '@shared/avatarRom'
import { frameFor } from '@shared/npcMove'
import type { Dir as Direction } from '@shared/coop/presence'
import { getPieceChoices, loadAvatarParts, lookCanvas, setMyLook, setMyNameColor } from './game/avatarTexture'
import { PieceRows } from './CharacterPieces'
import SinnohHeroes, { useSinnohHeroes } from './SinnohHeroes'
import { NAME_COLORS, cleanNameColor } from '@shared/coop/nameColor'
import { tr } from '@shared/lang/tr'

const SCALE = 5
const DIRS: Direction[] = ['down', 'left', 'up', 'right']

// Aperçu animé : le personnage marche vers chaque direction à tour de rôle.
function Preview({ look, dir }: { look: Look; dir: Direction | 'auto' }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const sheet = useMemo(() => lookCanvas(look), [look])
  useEffect(() => {
    let tick = 0
    const draw = (): void => {
      const c = ref.current
      const ctx = c?.getContext('2d')
      if (!c || !ctx) return
      const d = dir === 'auto' ? DIRS[Math.floor(tick / 8) % 4] : dir
      const f = frameFor(9, d, (tick % 4 < 2 ? 0 : 1) as 0 | 1)
      ctx.clearRect(0, 0, c.width, c.height)
      if (!sheet) return
      ctx.imageSmoothingEnabled = false
      ctx.save()
      if (d === 'right') {
        ctx.translate(c.width, 0)
        ctx.scale(-1, 1)
      }
      ctx.drawImage(sheet, f * FRAME_W, 0, FRAME_W, FRAME_H, 0, 0, c.width, c.height)
      ctx.restore()
    }
    draw()
    const id = setInterval(() => {
      tick++
      draw()
    }, 200)
    return () => clearInterval(id)
  }, [sheet, dir])
  return <canvas ref={ref} width={FRAME_W * SCALE} height={FRAME_H * SCALE} className="rounded-xl bg-slate-800" style={{ imageRendering: 'pixelated' }} />
}

// Écran « Mon personnage » (lanceur) : l'apparence est enregistrée dans le profil et vue par les amis en coop.
// autoSave : enregistré à chaque changement (assistant du premier lancement, sans bouton).
// bare : dans une fenêtre pop-up, qui a déjà son cadre et son titre.
export default function CharacterPanel({ autoSave = false, bare = false }: { autoSave?: boolean; bare?: boolean }) {
  const [look, setLook] = useState<Look>(DEFAULT_LOOK)
  const [saved, setSaved] = useState(true)
  const [nameColor, setNameColor] = useState(-1) // couleur du pseudo vue par les amis (-1 = au hasard)
  const [pseudo, setPseudo] = useState('')
  const [dir, setDir] = useState<Direction | 'auto'>('auto')
  const [ready, setReady] = useState<boolean | null>(null) // null = chargement, false = pas de ROM

  useEffect(() => {
    void window.api
      .getProfile()
      .then((p) => {
        setLook(lookOrDefault(p.look))
        setNameColor(cleanNameColor(p.nameColor))
        setPseudo(p.username || p.trainerName)
      })
      .catch(() => undefined)
    void loadAvatarParts().then(setReady)
  }, [])
  const heroes = useSinnohHeroes(ready === false)
  const sinnohOnly = ready === false && !!heroes?.length
  // pièces des PNJ de la ROM (coiffures, chapeaux, accessoires, hauts, bas, chaussures)
  const lists = useMemo(() => (ready ? getPieceChoices() : null), [ready])

  const set = (field: number, v: number): void => {
    setLook((l) => {
      const n = l.slice()
      n[field] = v
      return n
    })
    setSaved(false)
  }
  const save = (): void => {
    void window.api.setProfile({ look, nameColor }).then((p) => {
      setMyLook(lookOrDefault(p.look))
      setMyNameColor(cleanNameColor(p.nameColor))
      setSaved(true)
    })
  }
  useEffect(() => {
    if (autoSave && !saved) save()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoSave, saved, look, nameColor])

  return (
    <div className={`flex flex-col gap-3 ${bare ? '' : 'rounded-2xl border-2 border-slate-700 bg-slate-900 p-4'}`}>
      {!bare && <h2 className="font-semibold text-[var(--accent)]">{tr('Mon personnage', 'My character')}</h2>}
      <div className="flex flex-wrap gap-5">
        <div className={`flex flex-col items-center gap-2 ${sinnohOnly ? 'hidden' : ''}`}>
          <Preview key={String(ready)} look={look} dir={dir} />
          <div className="flex gap-1">
            {(['auto', ...DIRS] as const).map((d) => (
              <button key={d} type="button" tabIndex={-1} onClick={() => setDir(d)} className={`rounded-full px-2 py-0.5 text-xs ${dir === d ? 'bg-[var(--accent)] text-slate-950' : 'bg-slate-800 text-slate-300'}`}>
                {(({ auto: tr('Tour', 'Spin'), down: '↓', left: '←', up: '↑', right: '→' }) as Record<string, string>)[d]}
              </button>
            ))}
          </div>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          {sinnohOnly && <SinnohHeroes pics={heroes ?? []} />}
          {ready === false && heroes?.length === 0 && <p className="text-sm text-red-300">{tr('Importe ta ROM pour créer ton personnage (il est fait avec les sprites du jeu).', 'Import your ROM to create your character (it is made with the game sprites).')}</p>}
          {lists && <PieceRows look={look} lists={lists} onSet={set} />}
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-16 text-sm text-slate-400">{tr('Pseudo', 'Nickname')}</span>
            <button type="button" tabIndex={-1} title={tr('Au hasard (une couleur libre parmi les 8)', 'Random (a free color among the 8)')} onClick={() => { setNameColor(-1); setSaved(false) }} className={`h-6 rounded-full px-2 text-xs ${nameColor < 0 ? 'bg-[var(--accent)] text-slate-950' : 'bg-slate-800 text-slate-300'}`}>
              {tr('Hasard', 'Random')}
            </button>
            {NAME_COLORS.map((c, i) => (
              <button key={c.hex} type="button" tabIndex={-1} title={c.name} onClick={() => { setNameColor(i); setSaved(false) }} className={`h-6 w-6 rounded-full border-2 ${nameColor === i ? 'border-white' : 'border-transparent'}`} style={{ background: c.hex }} />
            ))}
            <span className="rounded bg-slate-950 px-2 py-0.5 text-sm font-bold" style={{ color: nameColor >= 0 ? NAME_COLORS[nameColor].hex : '#ffffff', textShadow: '0 0 2px #000, 0 0 2px #000' }}>
              {pseudo || tr('Pseudo', 'Nickname')}
            </span>
          </div>
        </div>
      </div>
      <div className="flex gap-2">
        <button type="button" tabIndex={-1} disabled={sinnohOnly} onClick={() => { setLook(randomLook(Math.random, lists ?? undefined)); setSaved(false) }} className="rounded-xl bg-slate-800 px-4 py-2 text-sm hover:bg-slate-700 disabled:opacity-40">
          {tr('Au hasard', 'Random')}
        </button>
        {[tr('Comme Red', 'Like Red'), tr('Comme Leaf', 'Like Leaf')].map((name, who) => (
          <button key={name} type="button" tabIndex={-1} disabled={sinnohOnly} onClick={() => { setLook(originalLook(who)); setSaved(false) }} className="rounded-xl bg-slate-800 px-4 py-2 text-sm hover:bg-slate-700 disabled:opacity-40">
            {name}
          </button>
        ))}
        <button type="button" tabIndex={-1} disabled={saved} onClick={save} hidden={autoSave} className="ml-auto rounded-xl bg-[var(--accent)] px-5 py-2 text-sm font-bold text-slate-950 disabled:opacity-40">
          {saved ? tr('Enregistré', 'Saved') : tr('Enregistrer', 'Save')}
        </button>
      </div>
      <p className={`text-xs text-slate-400 ${sinnohOnly ? 'hidden' : ''}`}>{tr("Ton personnage est composé avec les sprites de ta ROM : un personnage du jeu, avec la coiffure et le chapeau d'autres personnages. Tes amis te voient comme ça en coop. Sur l'eau, c'est l'image de Surf du jeu.", "Your character is built from your ROM's sprites: a game character, with the hair and hat of other characters. Your friends see you like this in co-op. On water, it is the game's Surf image.")}</p>
    </div>
  )
}
