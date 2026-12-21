import { useState } from 'react'
import { audio } from '../audio'
import { tr } from '@shared/lang/tr'

// Onglet « Son » des paramètres : volume général, musique, effets/cris.
// Barre en segments (style HUD) ; un curseur invisible par-dessus garde le glisser et les flèches du clavier.
const SEGS = 24

// Haut-parleur en traits (couleur du texte) à la place des emojis (step 574) ; coupé = croix
function Speaker({ muted }: { muted: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden>
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
      {muted ? <path d="M16 9.5l5 5M21 9.5l-5 5" /> : <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />}
    </svg>
  )
}

function VolumeBar({ label, help, value, onChange }: { label: string; help: string; value: number; onChange: (v: number) => void }) {
  const pct = Math.round(value * 100)
  const lit = Math.round(value * SEGS)
  const [before, setBefore] = useState(0.7) // volume rendu par le bouton muet
  return (
    <div className="hud-panel rounded-xl border border-slate-700 bg-slate-800/50 px-4 py-3">
      <div className="mb-2 flex items-center gap-3">
        <button
          type="button"
          tabIndex={-1}
          title={pct === 0 ? tr('Remettre le son', 'Unmute') : tr('Couper', 'Mute')}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-700 text-lg hover:bg-slate-600"
          onClick={(e) => {
            e.currentTarget.blur()
            if (pct === 0) onChange(before || 0.7)
            else {
              setBefore(value)
              onChange(0)
            }
          }}
        >
          <Speaker muted={pct === 0} />
        </button>
        <div className="min-w-0 flex-1">
          <div className="set-h text-sm font-semibold">{label}</div>
          <div className="text-xs text-slate-400">{help}</div>
        </div>
        <div className="w-16 text-right text-2xl font-bold tabular-nums text-[var(--accent)]">
          {pct}
          <span className="text-sm text-slate-400">%</span>
        </div>
      </div>
      <div className="relative h-7">
        <div className="pointer-events-none absolute inset-0 flex items-end gap-[3px]">
          {Array.from({ length: SEGS }, (_, i) => (
            <div
              key={i}
              className="flex-1 rounded-[2px] transition-colors duration-75"
              style={{
                height: `${40 + (i / (SEGS - 1)) * 60}%`,
                background: i < lit ? 'var(--accent)' : 'rgb(148 163 184 / 0.18)',
                boxShadow: i < lit ? '0 0 6px color-mix(in srgb, var(--accent) 60%, transparent)' : undefined,
                opacity: i < lit ? 0.55 + (0.45 * i) / (SEGS - 1) : 1
              }}
            />
          ))}
        </div>
        <input
          type="range"
          min={0}
          max={100}
          tabIndex={-1}
          aria-label={label}
          value={pct}
          onChange={(e) => onChange(Number(e.target.value) / 100)}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </div>
    </div>
  )
}

export default function SoundTab() {
  const [vol, setVol] = useState(audio.getVolume())
  const set = (p: Partial<typeof vol>): void => {
    const v = { ...vol, ...p }
    audio.setVolume(v.music, v.effects, v.master)
    setVol(audio.getVolume())
  }
  return (
    <div className="space-y-3">
      <VolumeBar label={tr('Volume général', 'Master volume')} help={tr('Tout le son du jeu', 'All game sound')} value={vol.master} onChange={(v) => set({ master: v })} />
      <VolumeBar label={tr('Musique', 'Music')} help={tr('Musiques de la ROM', 'Music from the ROM')} value={vol.music} onChange={(v) => set({ music: v })} />
      <VolumeBar label={tr('Effets et cris', 'Effects and cries')} help={tr('Bruitages, attaques, cris des {#Mon}', 'Sound effects, moves, {#Mon} cries')} value={vol.effects} onChange={(v) => set({ effects: v })} />
    </div>
  )
}
