// « Suivi » : quels dessins pour la créature qui suit sur la carte, avec un aperçu tiré des ROM du joueur.
import { useEffect, useState, useSyncExternalStore } from 'react'
import type { FollowChoice } from '@shared/followSkin'
import type { SpriteSheet } from '@shared/maps'
import { JOHTO_PLAYABLE } from '@shared/johtoGate'
import { tr } from '@shared/lang/tr'
import { getDisplay, saveDisplay, subscribeDisplay } from './displayStore'
import { Section } from './Section'

const ZOOM = 2 // entier : tous les pixels gardent la même taille
const SHOWN = 25 // espèce de l'aperçu
const STEP_MS = 300

// Une image d'une planche en ligne (ou en colonne pour l'icône), agrandie sans lissage.
function Shot({ src, width, height, sheetWidth, sheetHeight, x, y }: { src: string; width: number; height: number; sheetWidth: number; sheetHeight: number; x: number; y: number }) {
  return (
    <span
      className="block"
      style={{
        width: width * ZOOM,
        height: height * ZOOM,
        backgroundImage: `url(${src})`,
        backgroundSize: `${sheetWidth * ZOOM}px ${sheetHeight * ZOOM}px`,
        backgroundPosition: `${-x * ZOOM}px ${-y * ZOOM}px`,
        imageRendering: 'pixelated'
      }}
    />
  )
}

function Previews() {
  const follow = useSyncExternalStore(subscribeDisplay, getDisplay).follow
  const [icon, setIcon] = useState<string | null>(null)
  const [sheet, setSheet] = useState<SpriteSheet | null>(null)
  const [hg, setHg] = useState<boolean | null>(null) // ROM HeartGold présente
  const [gba, setGba] = useState<boolean | null>(null) // ROM Rouge Feu (ou Émeraude) présente
  const [step, setStep] = useState(0)
  useEffect(() => {
    let alive = true
    const timer = setInterval(() => setStep((s) => 1 - s), STEP_MS)
    void window.api.getMonIcon(SHOWN, 0, true).then((src) => alive && setIcon(src)).catch(() => {})
    void window.api.listRoms().then(async (roms) => {
      if (!alive) return
      setHg(!!roms.johto)
      setGba(!!(roms.kanto || roms.hoenn))
      if (!roms.johto) return
      const view = await window.api.getJohtoFollower({ dex: SHOWN }).catch(() => null)
      if (alive && view) setSheet(view.sheet)
    })
    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [])

  const small = icon && <Shot src={icon} width={32} height={32} sheetWidth={32} sheetHeight={64} x={0} y={step * 32} />
  // planche de terrain : face = images 2 et 3
  const field = sheet && (
    <Shot src={`data:image/png;base64,${sheet.pngBase64}`} width={sheet.width} height={sheet.height} sheetWidth={sheet.width * sheet.frames} sheetHeight={sheet.height} x={(2 + step) * sheet.width} y={0} />
  )
  const cards: { id: FollowChoice; label: string; help: string; art: React.ReactNode; off?: boolean }[] = [
    {
      id: 'game',
      label: tr('Celui de chaque jeu', 'Each game’s own'),
      help: tr('HeartGold marche en quatre sens, les autres jeux montrent l’icône.', 'HeartGold walks in four directions, the other games show the icon.'),
      art: (
        <>
          {small}
          {field}
        </>
      )
    },
    { id: 'icon', label: tr('Sprites Rouge Feu', 'FireRed sprites'), help: gba === false ? tr('Il faut la ROM Rouge Feu.', 'Needs the FireRed ROM.') : tr('Les petites icônes du menu Équipe, dans tous les jeux.', 'The small party menu icons, in every game.'), art: gba === false ? null : small, off: gba === false },
    {
      id: 'hgss',
      label: tr('Sprites HeartGold', 'HeartGold sprites'),
      help: hg === false ? tr('Il faut la ROM HeartGold.', 'Needs the HeartGold ROM.') : tr('Quatre sens et deux poses, dans tous les jeux.', 'Four directions and two poses, in every game.'),
      art: field,
      off: hg === false
    }
  ]
  return (
    <div className="grid grid-cols-3 gap-2">
      {cards.map((c) => (
        <button
          key={c.id}
          type="button"
          tabIndex={-1}
          disabled={c.off}
          aria-pressed={follow === c.id}
          className={`hud-choice flex flex-col items-center gap-1 rounded-xl border-2 px-3 py-2 text-center ${follow === c.id ? 'border-[var(--accent)]' : 'border-slate-700 hover:border-slate-500'} ${c.off ? 'opacity-40' : ''}`}
          onClick={(e) => {
            e.currentTarget.blur()
            saveDisplay({ ...getDisplay(), follow: c.id })
          }}
        >
          <span className="flex h-20 items-end justify-center gap-3">{c.art}</span>
          <span className="font-semibold">{c.label}</span>
          <span className="text-xs text-slate-400">{c.help}</span>
        </button>
      ))}
    </div>
  )
}

export default function FollowSection() {
  if (!JOHTO_PLAYABLE) return null // sans HeartGold, rien à choisir
  return (
    <Section title={tr('Suivi du {#Mon}', 'Following {#Mon}')} help={tr('Les dessins de celui qui te suit sur la carte.', 'How the one walking behind you on the map is drawn.')}>
      <Previews />
    </Section>
  )
}
