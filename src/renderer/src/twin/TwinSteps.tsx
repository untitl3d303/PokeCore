// Étapes « Mode », « Commandes » et « Lancer » de l'onglet 2J scindé (maquette docs/maquettes/duo.html).
import { useEffect, useState, type ReactNode } from 'react'
import { PAD_BUTTONS } from '@shared/gamepad'
import { NAME_COLORS } from '@shared/coop/nameColor'
import { tr } from '@shared/lang/tr'
import { SWITCH_KEYS, type TwinInput, type TwinMode, type TwinMusic, type TwinSettings } from '@shared/twin'
import { getPadMapping } from '../input/gamepad'

type Change = (c: Partial<TwinSettings>) => void

function Box({ on, onClick, title, text, icon }: { on: boolean; onClick: () => void; title: string; text: string; icon?: ReactNode }) {
  return (
    <button type="button" tabIndex={-1} aria-pressed={on} onClick={onClick} className="hud-choice tw-box">
      {icon}
      <span><b>{title}</b><small>{text}</small></span>
    </button>
  )
}
export const Opt = ({ on, off, title, onClick, children }: { on: boolean; off?: boolean; title?: string; onClick: () => void; children: ReactNode }) => (
  <button type="button" tabIndex={-1} aria-pressed={on} disabled={off} title={title} onClick={onClick} className="tw-opt">{children}</button>
)

const Scheme = ({ kind }: { kind: 'row' | 'col' | 'windows' }) => (
  <svg className="tw-scheme" viewBox="0 0 96 58">
    {kind === 'row' && <><rect className="on" x="6" y="6" width="41" height="46" /><rect x="49" y="6" width="41" height="46" /></>}
    {kind === 'col' && <><rect className="on" x="10" y="3" width="76" height="25" /><rect x="10" y="30" width="76" height="25" /></>}
    {kind === 'windows' && <><rect className="on" x="2" y="8" width="42" height="30" /><rect x="52" y="8" width="42" height="30" /><path d="M16 46h14M66 46h14" /></>}
  </svg>
)

export function StepMode({ mode, onMode, link, onLink, settings, onSettings }: { mode: TwinMode; onMode: (m: TwinMode) => void; link: boolean; onLink: (v: boolean) => void; settings: TwinSettings; onSettings: Change }) {
  const split = settings.view === 'split', one = tr('Un seul écran', 'One screen')
  return (
    <>
      <div className="tw-cols">
        <Box on={mode === 'solo'} onClick={() => onMode('solo')} title={tr('Solo ×2', 'Solo ×2')} text={tr('Un seul joueur, deux de tes parties ouvertes. Une touche passe de l’une à l’autre.', 'One player, two of your games open. One key switches between them.')} />
        <Box on={mode === 'duo'} onClick={() => onMode('duo')} title={tr('Duo', 'Duo')} text={tr('Deux joueurs sur ce PC, chacun son personnage, sa partie et sa commande.', 'Two players on this PC, each with their own character, game and controls.')} />
      </div>
      <div className="tw-sec">{tr('Les deux parties', 'The two games')}</div>
      <div className="tw-cols">
        <Box on={link} onClick={() => onLink(true)} title={tr('Ensemble', 'Together')} text={tr('Les deux persos se voient, échangent et se battent. Sans Internet. Des amis en ligne peuvent rejoindre.', 'Both characters see each other, trade and battle. No Internet needed. Online friends can join.')} />
        <Box on={!link} onClick={() => onLink(false)} title={tr('Chacun sa partie', 'Separate games')} text={tr('Aucun lien entre les deux. Deux jeux différents possibles, par exemple Kanto et Hoenn.', 'No link between them. Two different games are possible, such as Kanto and Hoenn.')} />
      </div>
      <div className="tw-sec">{tr('Affichage', 'Display')}</div>
      <div className="tw-cols3">
        <Box on={split && settings.cut === 'row'} onClick={() => onSettings({ view: 'split', cut: 'row' })} icon={<Scheme kind="row" />} title={tr('Côte à côte', 'Side by side')} text={one} />
        <Box on={split && settings.cut === 'col'} onClick={() => onSettings({ view: 'split', cut: 'col' })} icon={<Scheme kind="col" />} title={tr('Haut / bas', 'Top / bottom')} text={one} />
        <Box on={!split} onClick={() => onSettings({ view: 'windows' })} icon={<Scheme kind="windows" />} title={tr('Deux fenêtres', 'Two windows')} text={tr('F11 sur chacune', 'F11 on each')} />
      </div>
    </>
  )
}

/** Bouton de manette qui passe à l'autre partie ('' = aucun). */
export function swapButton(): string {
  const b = PAD_BUTTONS[getPadMapping().indexOf('swap')]
  return !b ? '' : b.xbox === b.ps ? b.xbox : `${b.xbox} / ${b.ps}`
}

export function StepKeys({ settings, onSettings }: { settings: TwinSettings; onSettings: Change }) {
  const [asking, setAsking] = useState(false)
  useEffect(() => {
    if (!asking) return
    const onKey = (e: KeyboardEvent): void => {
      e.preventDefault()
      e.stopPropagation()
      if ((SWITCH_KEYS as readonly string[]).includes(e.key)) onSettings({ switchKey: e.key })
      else if (e.key !== 'Escape') return
      setAsking(false)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [asking, onSettings])
  const pad = swapButton()
  const music: [TwinMusic, string][] = [['auto', tr('Partie active', 'Active game')], ['first', tr('Toujours la partie 1', 'Always game 1')], ['second', tr('Toujours la partie 2', 'Always game 2')]]
  return (
    <>
      <div className="hud-panel tw-who">
        <h3>{tr('Un joueur, deux parties', 'One player, two games')}</h3>
        <div className="tw-sub">{tr('Clavier ou manette : tes commandes vont à la partie active. L’autre reste affichée et n’écoute rien.', 'Keyboard or controller: your input goes to the active game. The other stays visible and ignores it.')}</div>
        <div className="tw-line tw-mid">
          <span>{tr('Passer à l’autre partie :', 'Switch to the other game:')}</span>
          <span className="tw-key">{settings.switchKey}</span>
          <button type="button" tabIndex={-1} className="tw-plain" onClick={() => setAsking(!asking)}>{asking ? SWITCH_KEYS.join(', ') + ' ?' : tr('Changer', 'Change')}</button>
          <span className="tw-sub">{pad ? tr(`ou un clic dessus, ou ${pad} à la manette`, `or a click on it, or ${pad} on the controller`) : tr('ou un clic dessus', 'or a click on it')}</span>
        </div>
      </div>
      <div className="tw-sec">{tr('Musique', 'Music')}</div>
      <div className="tw-seg">{music.map(([id, name]) => <Opt key={id} on={settings.music === id} onClick={() => onSettings({ music: id })}>{name}</Opt>)}</div>
      <div className="tw-sub">{tr('Les bruitages et les cris des deux parties s’entendent toujours.', 'Sound effects and cries from both games are always heard.')}</div>
    </>
  )
}

export const inputName = (i: TwinInput, pads: number[]): string =>
  i.kind === 'keyboard' ? tr('Clavier', 'Keyboard') : tr(`Manette ${Math.max(0, pads.indexOf(i.index)) + 1}`, `Controller ${Math.max(0, pads.indexOf(i.index)) + 1}`)

export interface Summary { name: string; color: number; image: string | null; save: string; control: string }
export function StepGo({ mode, sides }: { mode: TwinMode; sides: [Summary, Summary] }) {
  return (
    <div className="tw-cols">
      {sides.map((s, i) => (
        <div key={i} className="hud-panel tw-who">
          <h3>{mode === 'duo' ? tr('Joueur', 'Player') : tr('Partie', 'Game')} {i + 1}</h3>
          <div className="tw-line tw-mid">
            <span className="tw-pic">{s.image && <img alt="" src={s.image} />}</span>
            <span><b style={{ color: NAME_COLORS[s.color]?.hex }}>{s.name}</b><span className="tw-sub">{s.save}</span><span className="tw-sub">{s.control}</span></span>
          </div>
        </div>
      ))}
    </div>
  )
}
