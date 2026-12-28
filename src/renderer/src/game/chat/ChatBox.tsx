// Chat coop en bas à gauche (semi-transparent) : onglets Salon / Équipe, annonces de capture,
// fiches de monstre glissées depuis l'écran Équipe. T ouvre la saisie, Entrée envoie, Échap ferme.
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { GameNames } from '@shared/names'
import { STAT_LABELS } from '@shared/team'
import { STAT_IDS } from '@shared/mon'
import { cleanMonCard, type ChatChannel, type MonCard } from '@shared/coop/chat'
import { TEAM_COLORS, teamOf } from '@shared/coop/teams'
import { isPaused } from '../controls'
import { getDialogState, subscribeDialog } from '../dialogBus'
import { sendMon, sendText, useChat, type ChatLine } from '../../net/chatService'
import { getRoom, isSpectator, teamMode } from '../../net/coopRoom'
import { MON_DRAG_TYPE } from './monDrag'
import MoveInfo from '../MoveInfo'
import { tr } from '@shared/lang/tr'

let namesCache: Promise<GameNames | null> | null = null
const loadNames = (): Promise<GameNames | null> => (namesCache ??= window.api.getNames().catch(() => null))

export default function ChatBox({ hidden = false }: { hidden?: boolean }) {
  const lines = useChat()
  const [tab, setTab] = useState<ChatChannel>('all')
  const [text, setText] = useState('')
  const [typing, setTyping] = useState(false)
  const [open, setOpen] = useState<number | null>(null) // fiche dépliée
  const [dropping, setDropping] = useState(false)
  const [names, setNames] = useState<GameNames | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const talking = useSyncExternalStore(subscribeDialog, getDialogState).open
  const teams = teamMode()
  const channel: ChatChannel = teams ? tab : 'all'

  useEffect(() => {
    void loadNames().then(setNames)
  }, [])

  // T : ouvrir la saisie (seulement quand on se promène, pas dans un menu)
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (hidden || typing || e.repeat || (isPaused() && !isSpectator()) || e.key.toLowerCase() !== 't') return
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      e.preventDefault()
      input.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [hidden, typing])

  const shown = useMemo(() => (channel === 'team' ? lines.filter((l) => l.msg.channel === 'team') : lines), [lines, channel])
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight })
  }, [shown.length])

  if (hidden || !getRoom()) return null

  const species = (dex: number): string => names?.species[dex] || tr(`{#Mon} n°${dex}`, `{#Mon} No.${dex}`)
  const send = (): void => {
    if (text.trim()) sendText(channel, text)
    setText('')
    input.current?.blur()
  }

  return (
    <div
      // fenêtre étroite (moitié d'écran) : la boîte de dialogue prend toute la largeur, le chat passe au-dessus
      style={talking && window.innerWidth < 1400 ? { bottom: 'calc(21vw + 0.5rem)', zIndex: 15 } : undefined}
      className={`absolute bottom-10 left-3 z-[25] flex w-[22rem] max-w-[45vw] flex-col rounded-xl text-[13px] text-white transition-opacity ${
        typing || dropping ? 'bg-black/60 opacity-100' : 'bg-black/30 opacity-80 hover:opacity-100'
      } ${dropping ? 'ring-2 ring-[var(--accent)]' : ''}`}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes(MON_DRAG_TYPE)) return
        e.preventDefault()
        setDropping(true)
      }}
      onDragLeave={() => setDropping(false)}
      onDrop={(e) => {
        setDropping(false)
        const raw = e.dataTransfer.getData(MON_DRAG_TYPE)
        if (!raw) return
        e.preventDefault()
        e.stopPropagation()
        try {
          const mon = cleanMonCard(JSON.parse(raw))
          if (mon) sendMon(channel, mon)
        } catch {
          // donnée glissée illisible : ignorée
        }
      }}
    >
      {teams && (
        <div className="flex gap-1 px-2 pt-1.5">
          {(['all', 'team'] as const).map((c) => (
            <button
              key={c}
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur()
                setTab(c)
              }}
              className={`rounded-md px-2 py-0.5 text-xs font-semibold ${tab === c ? 'bg-white/25' : 'bg-white/5 text-white/60 hover:bg-white/15'}`}
            >
              {c === 'all' ? tr('Salon', 'Lobby') : tr('Équipe', 'Team')}
            </button>
          ))}
        </div>
      )}
      <div ref={list} className={`chat-scroll ${typing ? 'chat-scroll-on ' : ''}max-h-44 overflow-y-auto px-2 py-1 [text-shadow:0_1px_2px_#000]`}>
        {shown.slice(-40).map((l) => (
          <Line key={l.id} line={l} species={species} names={names} open={open === l.id} toggle={() => setOpen(open === l.id ? null : l.id)} />
        ))}
        {shown.length === 0 && <div className="text-white/50">{dropping ? tr('Lâche le {#Mon} pour partager sa fiche', 'Drop the {#Mon} to share its card') : tr('Aucun message.', 'No messages.')}</div>}
      </div>
      <input
        ref={input}
        tabIndex={-1}
        value={text}
        maxLength={200}
        onFocus={() => setTyping(true)}
        onBlur={() => setTyping(false)}
        onChange={(e) => setText(e.target.value)}
        // les touches tapées ne vont pas au jeu (le joueur ne bouge pas)
        onKeyUp={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          e.stopPropagation()
          if (e.key === 'Enter') send()
          else if (e.key === 'Escape') {
            setText('')
            e.currentTarget.blur()
          }
        }}
        placeholder={teams && tab === 'team' ? tr('T : écrire à ton équipe · glisse un {#Mon} ici', 'T: write to your team · drag a {#Mon} here') : tr('T : écrire au salon · glisse un {#Mon} ici', 'T: write to the lobby · drag a {#Mon} here')}
        className="m-1.5 rounded-md bg-black/40 px-2 py-1 text-white placeholder:text-white/40 focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
      />
    </div>
  )
}

function Who({ from }: { from: string }) {
  const room = getRoom()
  const name = from || room?.me || tr('Moi', 'Me')
  const t = teamOf(room?.teams, name)
  return <span style={{ color: t ? TEAM_COLORS[t] : from ? '#93c5fd' : '#fde68a' }} className="font-bold">{name}</span>
}

function Line({ line, species, names, open, toggle }: { line: ChatLine; species: (dex: number) => string; names: GameNames | null; open: boolean; toggle: () => void }) {
  const m = line.msg
  const tag = m.channel === 'team' ? <span className="mr-1 text-emerald-300">[{tr('Équipe', 'Team')}]</span> : null
  if (m.kind === 'notice') return <div className="break-words italic text-slate-400">• {m.text}</div>
  if (m.kind === 'text')
    return (
      <div className="break-words">
        {tag}
        <Who from={line.from} /> : {m.text}
      </div>
    )
  if (m.kind === 'capture')
    return (
      <div className="text-amber-200">
        {tag}
        <Who from={line.from} /> {tr('a capturé', 'caught')} {species(m.dex)} {tr('N.', 'Lv.')}{m.level}
        {m.shiny ? ' ✨' : ''}
      </div>
    )
  const mon = m.mon
  return (
    <div>
      {tag}
      <Who from={line.from} /> {tr('partage', 'shares')}{' '}
      <button type="button" tabIndex={-1} onClick={toggle} className="rounded bg-white/15 px-1.5 font-semibold hover:bg-white/30">
        {mon.nickname || species(mon.dex)} {tr('N.', 'Lv.')}{mon.level}
        {mon.shiny ? ' ✨' : ''} {open ? '▴' : '▾'}
      </button>
      {open && <Card mon={mon} species={species(mon.dex)} names={names} />}
    </div>
  )
}

// Attaques d'une fiche partagée : survol ou clic pour la fiche de l'attaque.
function CardMoves({ moves, names }: { moves: number[]; names: GameNames | null }) {
  const [at, setAt] = useState<number | null>(null)
  return (
    <div className="mt-1">
      {tr('Attaques', 'Moves')}:{' '}
      {moves.length === 0 && '—'}
      {moves.map((n, i) => (
        <span key={n} onMouseEnter={() => setAt(n)} onClick={() => setAt((v) => (v === n ? null : n))} className={`cursor-pointer underline decoration-dotted ${n === at ? 'text-white' : ''}`}>
          {names?.moves[n] || tr(`n°${n}`, `No.${n}`)}
          {i < moves.length - 1 ? ', ' : ''}
        </span>
      ))}
      {at !== null && <MoveInfo move={at} className="mt-1" />}
    </div>
  )
}

function Card({ mon, species, names }: { mon: MonCard; species: string; names: GameNames | null }) {
  const g = mon.gender === 'M' ? ' ♂' : mon.gender === 'F' ? ' ♀' : ''
  return (
    <div className="my-1 rounded-lg bg-black/50 p-2 text-xs">
      <div className="font-semibold">
        {mon.nickname ? `${mon.nickname} (${species})` : species}
        {g} — {mon.types.join(' / ')}
      </div>
      <div>{tr('Nature', 'Nature')}: {mon.nature} · {tr('Talent', 'Ability')}: {mon.ability}</div>
      {mon.heldItem ? <div>{tr('Objet', 'Held item')}: {names?.items?.[mon.heldItem] || tr(`Objet n°${mon.heldItem}`, `Item No.${mon.heldItem}`)}</div> : null}
      {mon.metLocation && <div>{tr('Rencontré à', 'Met at')}: {mon.metLocation}</div>}
      <table className="mt-1 w-full text-center">
        <thead>
          <tr className="text-white/60">
            <th />
            {STAT_IDS.map((s) => (
              <th key={s} className="font-normal">{STAT_LABELS[s].slice(0, 7)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className="text-left text-white/60">Stats</td>
            {STAT_IDS.map((s) => (
              <td key={s}>{mon.stats[s]}</td>
            ))}
          </tr>
          <tr>
            <td className="text-left text-white/60">IV</td>
            {STAT_IDS.map((s) => (
              <td key={s} className={mon.ivs[s] >= 31 ? 'text-emerald-300' : mon.ivs[s] <= 5 ? 'text-rose-300' : ''}>{mon.ivs[s]}</td>
            ))}
          </tr>
        </tbody>
      </table>
      {mon.hiddenPower && <div className="mt-1">{tr('Puissance Cachée', 'Hidden Power')}: {mon.hiddenPower}</div>}
      <CardMoves moves={mon.moves} names={names} />
    </div>
  )
}
