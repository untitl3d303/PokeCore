// Choix du cadre (comme Options > Cadre du jeu), en vignettes dessinées avec les cadres des ROM du joueur.
import { useEffect, useState, useSyncExternalStore } from 'react'
import { DS_DIALOG } from '@shared/dsUi'
import { isDsRegion, REGIONS, type Region } from '@shared/game'
import { tr } from '@shared/lang/tr'
import { useFrameRegion } from '../game/framePack'
import { useUserFrames } from '../game/userFrames'
import { getDisplay, saveDisplay, subscribeDisplay } from './displayStore'
import { Chips } from './Section'

const ZOOM = 2 // entier : tous les pixels gardent la même taille
const { left, stretch, right } = DS_DIALOG.slices
const DS_WIDTH = left + 2 * stretch + right
const DS_HEIGHT = DS_DIALOG.box.h

// Fenêtre GBA : les 9 morceaux de 8x8, bords répétés sur 6 x 2 tuiles.
function WindowThumb({ src }: { src: string }) {
  const tile = 8 * ZOOM
  return (
    <span
      className="block"
      style={{
        width: 8 * tile,
        height: 4 * tile,
        boxSizing: 'border-box',
        borderStyle: 'solid',
        borderWidth: tile,
        borderImage: `url(${src}) 8 fill / ${tile}px repeat`,
        imageRendering: 'pixelated'
      }}
    />
  )
}

// Boîte de dialogue DS réduite à son contour : coin gauche, deux colonnes du milieu, coin droit.
function BoxThumb({ src }: { src: string }) {
  const part = (x: number, width: number) => (
    <span
      style={{
        width: width * ZOOM,
        height: DS_HEIGHT * ZOOM,
        backgroundImage: `url(${src})`,
        backgroundPosition: `${-x * ZOOM}px 0`,
        backgroundSize: `${DS_DIALOG.box.w * ZOOM}px ${DS_HEIGHT * ZOOM}px`,
        imageRendering: 'pixelated'
      }}
    />
  )
  return (
    <span className="flex" style={{ width: DS_WIDTH * ZOOM }}>
      {part(0, left + 2 * stretch)}
      {part(DS_DIALOG.box.w - right, right)}
    </span>
  )
}

/** Grille des cadres d'une région. */
export function FrameGrid({ region, frames, chosen, onPick }: { region: Region; frames: string[]; chosen: number; onPick: (n: number) => void }) {
  const Thumb = isDsRegion(region) ? BoxThumb : WindowThumb
  return (
    <div className="flex flex-wrap gap-2">
      {frames.map((src, n) => (
        <button
          key={n}
          type="button"
          tabIndex={-1}
          aria-pressed={n === chosen}
          aria-label={`${tr('Cadre', 'Frame')} ${n + 1}`}
          className={`hud-choice flex flex-col items-center gap-1 rounded-xl border-2 p-2 ${n === chosen ? 'border-[var(--accent)]' : 'border-slate-700 hover:border-slate-500'}`}
          onClick={(e) => {
            e.currentTarget.blur()
            onPick(n)
          }}
        >
          <Thumb src={src} />
          <span className="text-xs text-slate-400">{n + 1}</span>
        </button>
      ))}
    </div>
  )
}

function Picker({ regions }: { regions: Region[] }) {
  const display = useSyncExternalStore(subscribeDisplay, getDisplay)
  const shown = useFrameRegion() // jeu dont les cadres sont affichés
  const [picked, setPicked] = useState<Region | null>(null)
  const region = picked && regions.includes(picked) ? picked : regions.includes(shown) ? shown : regions[0]
  const frames = useUserFrames(region)
  const games = REGIONS.filter((r) => regions.includes(r.id)).map((r): [Region, string] => [r.id, r.game])
  return (
    <>
      {/* les boutons sous le texte : à côté, la fenêtre de 960x640 coupait les derniers jeux */}
      {games.length > 1 && (
        <div className="flex flex-col gap-2 border-t border-[var(--hud-dim)] py-2">
          <div>
            <div className="font-semibold">{tr('Jeu', 'Game')}</div>
            <div className="text-xs text-slate-400">{tr('Chaque jeu garde son cadre.', 'Each game keeps its own frame.')}</div>
          </div>
          <Chips options={games} value={region} onPick={setPicked} />
        </div>
      )}
      <div className="border-t border-[var(--hud-dim)] pt-2">
        {frames ? (
          <FrameGrid
            region={region}
            frames={frames}
            chosen={display.frames[region]}
            onPick={(n) => saveDisplay({ ...display, frames: { ...display.frames, [region]: n } })}
          />
        ) : (
          <p className="text-xs text-slate-400">{frames === null ? tr('Cadres illisibles dans cette ROM.', 'Frames could not be read from this ROM.') : tr('Lecture de la ROM…', 'Reading the ROM…')}</p>
        )}
      </div>
    </>
  )
}

export default function FrameSection() {
  const [regions, setRegions] = useState<Region[]>([])
  useEffect(() => {
    let alive = true
    void window.api.listRoms().then((roms) => alive && setRegions(REGIONS.map((r) => r.id).filter((id) => roms[id] && id !== 'unys')))
    return () => {
      alive = false
    }
  }, [])
  if (!regions.length) return null
  return (
    <div className="mt-4">
      <p className="mb-2 text-xs text-slate-400">
        {REGIONS.some((r) => isDsRegion(r.id))
          ? tr(
              'Choisis ton cadre : à Kanto et Hoenn il habille les fenêtres de choix et les menus de combat, à Sinnoh et Johto la boîte de dialogue.',
              'Pick your frame: in Kanto and Hoenn it dresses the choice windows and battle menus, in Sinnoh and Johto the dialogue box.'
            )
          : tr('Choisis ton cadre : il habille les fenêtres de choix et les menus de combat.', 'Pick your frame: it dresses the choice windows and battle menus.')}
      </p>
      <Picker regions={regions} />
    </div>
  )
}
