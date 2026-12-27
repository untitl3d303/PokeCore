import { useRef, useState } from 'react'
import type { ProfileData } from '@shared/api'
import { NAME_COLORS } from '@shared/coop/nameColor'
import { isValidUsername, normalizeUsername } from '@shared/coop/netProtocol'
import { tr } from '@shared/lang/tr'
import type { Guest, GuestInput } from '@shared/twin'
import CharacterPanel from '../CharacterPanel'
import Modal from '../ui/Modal'
import { useMenuNav } from '../ui/useMenuNav'
import { readySkins, sameSkins, skinImage, type Wardrobes } from './skinPic'

interface Props {
  guest: Guest | null // null = nouvel invité
  taken: string[] // noms en ligne déjà pris sur ce PC
  all: Wardrobes | null
  onSave: (g: GuestInput) => void
  onClose: () => void
}

// Fenêtre d'un invité : nom, nom en ligne (fixé à la création), couleur du pseudo et skin.
export default function GuestEditor({ guest, taken, all, onSave, onClose }: Props) {
  const ready = readySkins(all)
  const [name, setName] = useState(guest?.trainerName ?? '')
  const [online, setOnline] = useState(() => guest?.username ?? 'joueur' + Math.random().toString(36).slice(2, 7).padEnd(5, '0'))
  const [color, setColor] = useState(() => guest?.nameColor ?? Math.floor(Math.random() * NAME_COLORS.length))
  const [picked, setSkins] = useState(guest?.skins ?? null)
  const [full, setFull] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const nameRef = useRef<HTMLInputElement>(null)
  useMenuNav(root, { priority: 4, onBack: onClose })

  const skins = picked ?? ready[0] ?? null
  const tiles = skins && !ready.some((s) => sameSkins(s, skins)) ? [skins, ...ready] : ready
  const net = normalizeUsername(online)
  const problem = guest ? null
    : !isValidUsername(net) ? tr('3 à 16 lettres sans accent, chiffres, - ou _', '3 to 16 plain letters, digits, - or _')
    : taken.includes(net) ? tr('Ce nom est déjà pris sur ce PC.', 'This name is already taken on this PC.') : null
  const save = (): void => {
    if (!name.trim()) return nameRef.current?.focus()
    if (!problem) onSave({ trainerName: name, nameColor: color, skins, ...(guest ? {} : { username: net }) })
  }
  const big = skinImage(skins, all)
  // l'éditeur complet travaille sur ce brouillon, rien n'est écrit avant « Enregistrer » ici
  const draft = async (p: Partial<ProfileData> = {}): Promise<Pick<ProfileData, 'skins' | 'nameColor' | 'username' | 'trainerName'>> => {
    if (p.skins !== undefined) setSkins(p.skins)
    if (p.nameColor !== undefined) setColor(p.nameColor)
    return { username: net, trainerName: name, skins: p.skins ?? skins, nameColor: p.nameColor ?? color }
  }

  return (
    <>
      <div ref={root} role="dialog" aria-modal="true" className="tw-veil">
        <div className="hud-menu tw-dlg">
          <h2>{guest ? tr(`Modifier ${guest.trainerName}`, `Edit ${guest.trainerName}`) : tr('Nouvel invité', 'New guest')}</h2>
          <div className="tw-line tw-id">
            <div className="tw-big">{big && <img alt="" src={big} />}</div>
            <div className="tw-fields">
              <label className="tw-fld">
                {tr('Nom de dresseur', 'Trainer name')}
                <input ref={nameRef} autoFocus maxLength={10} value={name} placeholder={tr('10 lettres au plus', '10 letters at most')} onChange={(e) => setName(e.target.value)} />
              </label>
              <label className="tw-fld">
                <span>{tr('Nom en ligne', 'Online name')} {guest ? tr('(fixé)', '(fixed)') : tr('(ne change plus ensuite)', '(cannot be changed later)')}{problem && <em> {problem}</em>}</span>
                <input maxLength={16} value={online} disabled={!!guest} onChange={(e) => setOnline(e.target.value)} />
              </label>
              <div className="tw-fld">
                {tr('Couleur du pseudo', 'Nickname color')}
                <div className="tw-sw">
                  {NAME_COLORS.map((c, i) => (
                    <button key={c.hex} type="button" tabIndex={-1} title={c.name} aria-pressed={color === i} style={{ background: c.hex }} onClick={() => setColor(i)} />
                  ))}
                </div>
              </div>
            </div>
          </div>
          <div className="tw-fld">
            Skin{!all && <span> {tr('(lecture des ROM...)', '(reading ROMs...)')}</span>}
            {all && !ready.length && <span>{tr('Il faut la ROM d’un des jeux à skins.', 'You need the ROM of one of the games with skins.')}</span>}
          </div>
          <div className="tw-tiles">
            {tiles.map((s) => (
              <button key={s.model + s.own[s.model]?.join()} type="button" tabIndex={-1} aria-pressed={sameSkins(s, skins)} onClick={() => setSkins(s)}>
                <img alt="" src={skinImage(s, all) ?? ''} />
              </button>
            ))}
          </div>
          <div className="tw-line tw-mid">
            <button type="button" tabIndex={-1} className="tw-plain" disabled={!ready.length} onClick={() => setFull(true)}>{tr('Ouvrir l’éditeur de skin complet', 'Open the full skin editor')}</button>
            <span className="tw-sub">{tr('Tête, corps, cheveux et peau, un skin par jeu, comme le tien.', 'Head, body, hair and skin, one skin per game, like yours.')}</span>
          </div>
          <div className="tw-line tw-end">
            <button type="button" tabIndex={-1} className="tw-plain" onClick={onClose}>{tr('Annuler', 'Cancel')}</button>
            <button type="button" tabIndex={-1} className="hud-go tw-go" disabled={!!problem} onClick={save}>{tr('Enregistrer', 'Save')}</button>
          </div>
        </div>
      </div>
      {full && (
        <Modal title={tr(`Skin de ${name.trim() || 'l’invité'}`, `${name.trim() || 'Guest'}’s skin`)} wide onClose={() => setFull(false)}>
          <CharacterPanel bare store={draft} />
        </Modal>
      )}
    </>
  )
}
