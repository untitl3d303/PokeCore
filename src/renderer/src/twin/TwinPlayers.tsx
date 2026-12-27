// Étape « Joueurs » du duo : le joueur principal, les invités gardés sur ce PC, et la commande de chacun.
import { useEffect, useState } from 'react'
import type { ProfileData } from '@shared/api'
import { NAME_COLORS } from '@shared/coop/nameColor'
import { tr } from '@shared/lang/tr'
import type { Guest, Part, TwinInput } from '@shared/twin'
import { capturePadButton } from '../input/gamepad'
import GuestEditor from './GuestEditor'
import { readySkins, skinImage, type Wardrobes } from './skinPic'
import { Opt } from './TwinSteps'

export const connectedPads = (): Gamepad[] => Array.from(navigator.getGamepads?.() ?? []).filter((p): p is Gamepad => !!p && p.connected)
const down = (p: Gamepad): boolean => p.buttons.some((b) => b.pressed)
const same = (a: TwinInput, b: TwinInput): boolean => a.kind === b.kind && (a.kind === 'keyboard' || a.index === (b as { index: number }).index)

interface Props {
  me: ProfileData | null
  guests: Guest[]
  guest: Guest | null
  all: Wardrobes | null
  inputs: [TwinInput, TwinInput]
  onInputs: (i: [TwinInput, TwinInput]) => void
  onGuest: (id: string | null) => void
  onGuests: () => Promise<void> // la liste a changé
}

export default function TwinPlayers({ me, guests, guest, all, inputs, onInputs, onGuest, onGuests }: Props) {
  const [edit, setEdit] = useState<Guest | 'new' | null>(null)
  const [sure, setSure] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [wait, setWait] = useState<Part | null>(null) // ce joueur doit appuyer sur sa manette
  const [pads, setPads] = useState<number[]>(() => connectedPads().map((p) => p.index))

  const set = (part: Part, v: TwinInput): void => onInputs(part === 0 ? [v, inputs[1]] : [inputs[0], v])
  useEffect(() => {
    let armed = false // les boutons déjà tenus (A sur le bouton du menu) ne comptent pas
    const id = setInterval(() => {
      const list = connectedPads()
      setPads((old) => (old.join() === list.map((p) => p.index).join() ? old : list.map((p) => p.index)))
      if (wait === null) return
      const other = inputs[wait === 0 ? 1 : 0]
      const hit = list.find((p) => down(p) && !same({ kind: 'pad', index: p.index }, other))
      if (!hit) return void (armed ||= !list.some(down))
      if (!armed) return
      setWait(null)
      set(wait, { kind: 'pad', index: hit.index })
    }, 50)
    if (wait !== null) capturePadButton(() => undefined) // cet appui ne clique pas dans le menu
    return () => {
      clearInterval(id)
      capturePadButton(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wait, inputs])

  const control = (part: Part) => {
    const mine = inputs[part], other = inputs[part === 0 ? 1 : 0]
    const list: TwinInput[] = [{ kind: 'keyboard' }, ...[0, 1].map((n): TwinInput => ({ kind: 'pad', index: pads[n] ?? ([0, 1, 2].filter((i) => !pads.includes(i))[n - pads.length] ?? n) }))]
    if (!list.some((i) => same(i, mine))) list.splice(2, 1, mine) // troisième manette branchée et choisie
    const here = mine.kind === 'pad' && pads.includes(mine.index)
    return (
      <>
        <div className="tw-sec">{tr('Commande', 'Controls')}</div>
        <div className="tw-seg">
          {list.map((i, n) => (
            <Opt key={n} on={same(i, mine)} off={same(i, other)} title={same(i, other) ? tr('Prise par l’autre joueur', 'Used by the other player') : undefined} onClick={() => { set(part, i); setWait(i.kind === 'pad' ? part : null) }}>
              {n ? tr(`Manette ${n}`, `Controller ${n}`) : tr('Clavier', 'Keyboard')}
            </Opt>
          ))}
        </div>
        <div className="tw-sub">
          {wait === part ? <span className="tw-wait">{tr('Appuie sur A sur ta manette...', 'Press A on your controller...')}</span>
            : mine.kind === 'keyboard' ? tr('Tes touches habituelles, réglables dans Paramètres.', 'Your usual keys, set in Settings.')
            : here ? tr('Manette reconnue. Ses boutons se règlent dans Paramètres.', 'Controller found. Its buttons are set in Settings.')
            : tr('Manette pas encore reconnue : branche-la, puis appuie sur un de ses boutons.', 'Controller not found yet: plug it in, then press one of its buttons.')}
        </div>
      </>
    )
  }

  const save = async (id: string | null, g: Parameters<typeof window.api.saveGuest>[1]): Promise<void> => {
    const done = await window.api.saveGuest(id, g).catch(() => null)
    if (!done) return setError(tr('L’invité n’a pas pu être enregistré.', 'The guest could not be saved.'))
    setError('')
    setEdit(null)
    await onGuests()
    onGuest(done.id)
  }
  const quick = (): void => {
    const names = new Set(guests.map((g) => g.trainerName)), ready = readySkins(all)
    let n = 1
    while (names.has(tr(`Invité ${n}`, `Guest ${n}`))) n++
    const pick = Math.floor(Math.random() * 8)
    void save(null, { trainerName: tr(`Invité ${n}`, `Guest ${n}`), nameColor: pick, skins: ready[pick % (ready.length || 1)] ?? null })
  }
  const remove = async (id: string): Promise<void> => {
    if (sure !== id) return setSure(id)
    setSure(null)
    const gone = await window.api.deleteGuest(id).catch(() => false)
    setError(gone ? '' : tr('L’invité n’a pas pu être supprimé.', 'The guest could not be deleted.'))
    if (gone && guest?.id === id) onGuest(null)
    await onGuests()
  }
  const face = (skins: Guest['skins']) => {
    const src = skinImage(skins, all)
    return <span className="tw-pic">{src && <img alt="" src={src} />}</span>
  }

  return (
    <>
      <div className="tw-cols">
        <div className="hud-panel tw-who">
          <h3>{tr('Joueur 1', 'Player 1')} <span>{tr('toi', 'you')}</span></h3>
          <div className="mp-card tw-card" aria-pressed="true">
            {face(me?.skins ?? null)}
            <span className="tw-t"><b style={{ color: NAME_COLORS[me?.nameColor ?? -1]?.hex }}>{me?.username || me?.trainerName || '...'}</b><small>{tr('Ton profil et ton skin, sans rien changer', 'Your profile and skin, unchanged')}</small></span>
          </div>
          {control(0)}
        </div>
        <div className="hud-panel tw-who">
          <h3>{tr('Joueur 2', 'Player 2')} <span>{tr('invité', 'guest')}</span></h3>
          {guests.map((g) => (
            <div key={g.id} className="tw-line">
              <button type="button" tabIndex={-1} className="mp-card tw-card" aria-pressed={guest?.id === g.id} onClick={() => onGuest(g.id)}>
                {face(g.skins)}
                <span className="tw-t"><b style={{ color: NAME_COLORS[g.nameColor]?.hex }}>{g.trainerName}</b><small>{tr('En ligne : ', 'Online: ')}{g.username}</small></span>
              </button>
              <button type="button" tabIndex={-1} className="mp-act" onClick={() => setEdit(g)}>{tr('Modifier', 'Edit')}</button>
              <button type="button" tabIndex={-1} className="mp-act mp-del" title={tr('Supprimer cet invité et ses sauvegardes (corbeille de Windows)', 'Delete this guest and their saves (Windows recycle bin)')} onBlur={() => setSure(null)} onClick={() => void remove(g.id)}>{sure === g.id ? tr('Sûr ?', 'Sure?') : '✕'}</button>
            </div>
          ))}
          <div className="tw-line">
            <button type="button" tabIndex={-1} className="mp-create" onClick={() => setEdit('new')}><span className="mp-title">{tr('+ Nouvel invité', '+ New guest')}</span></button>
            <button type="button" tabIndex={-1} className="mp-create" title={tr('Un nom et un skin tout prêts', 'A ready-made name and skin')} onClick={quick}><span className="mp-title">{tr('Invité rapide', 'Quick guest')}</span></button>
          </div>
          {error && <div className="tw-bad">{error}</div>}
          {control(1)}
        </div>
      </div>
      {edit && (
        <GuestEditor
          key={edit === 'new' ? 'new' : edit.id}
          guest={edit === 'new' ? null : edit}
          taken={[me?.username ?? '', ...guests.map((g) => g.username)]}
          all={all}
          onSave={(g) => void save(edit === 'new' ? null : edit.id, g)}
          onClose={() => setEdit(null)}
        />
      )}
    </>
  )
}
