import { useEffect, useState } from 'react'
import MenuFrame from './MenuFrame'
import { tr } from '@shared/lang/tr'
import { isBackKey } from './controls'
import type { TrainerCard } from '@shared/api'
import type { TeamMonView } from '@shared/team'
import { SINNOH_BADGE, SINNOH_TRAINER } from '@shared/sinnohFlags'

// Sinnoh : fiches de la ROM Platine qui portent le portrait du héros et de l'héroïne
const SINNOH_HERO = [613, 616]
import { word } from '@shared/lang/words'
import { JOHTO_HERO } from '@shared/johtoHero'
import { getPlayRegion } from './neighbors'
import MonIcon from './MonIcon'
import { useUnysKit } from './unysKit'
import { inUnys } from './unysTalk'
import { unysFlag } from '@shared/unysFlags'
import UnysCard from './unysCard'
import './trainer.css'

const hours = (s: number): string => `${Math.floor(s / 3600)} h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}`
const num = (n: number): string => n.toLocaleString('fr-FR')

// Onglet Dresseur (step 568, maquette B) : bandeau (portrait de l'intro, nom, 7 compteurs), 8 badges en ligne (silhouette tant qu'on ne l'a pas), équipe.
// Le drapeau base + n (0x820 Kanto, 0x867 Hoenn) dit si le badge n est gagné ; les sprites viennent de la ROM (cache).
export const BADGES: { readonly name: string; readonly leader: string }[] = [
  { get name() { return tr('Badge Roche', 'Boulder Badge') }, get leader() { return tr('Pierre', 'Brock') } },
  { get name() { return tr('Badge Cascade', 'Cascade Badge') }, get leader() { return tr('Ondine', 'Misty') } },
  { get name() { return tr('Badge Foudre', 'Thunder Badge') }, get leader() { return tr('Major Bob', 'Lt. Surge') } },
  { get name() { return tr('Badge Arc-en-ciel', 'Rainbow Badge') }, get leader() { return tr('Erika', 'Erika') } },
  { get name() { return tr('Badge Âme', 'Soul Badge') }, get leader() { return tr('Koga', 'Koga') } },
  { get name() { return tr('Badge Marais', 'Marsh Badge') }, get leader() { return tr('Morgane', 'Sabrina') } },
  { get name() { return tr('Badge Volcan', 'Volcano Badge') }, get leader() { return tr('Auguste', 'Blaine') } },
  { get name() { return tr('Badge Terre', 'Earth Badge') }, get leader() { return tr('Giovanni', 'Giovanni') } }
]

interface Props {
  flags: number[]
  base?: number // drapeau du badge 0 (0x820 Kanto, 0x867 Hoenn, SINNOH_BADGE Sinnoh)
  onClose: () => void
}

export default function BadgeScreen({ flags, base = 0x820, onClose }: Props) {
  const [imgs, setImgs] = useState<(string | null)[]>([])
  const [card, setCard] = useState<TrainerCard | null>(null)
  const [team, setTeam] = useState<TeamMonView[]>([])
  const unys = useUnysKit()
  const [portrait, setPortrait] = useState<string | null>(null) // le joueur tel qu'il apparaît dans l'intro du Prof. (ROM)
  useEffect(() => {
    void window.api.getTrainerCard().then(setCard).catch(() => setCard(null))
    void window.api.getTeam().then(setTeam).catch(() => setTeam([]))
  }, [])
  useEffect(() => {
    if (!card || inUnys()) return // Unys : ses images viennent de sa ROM (UnysCard)
    let alive = true
    if (base === SINNOH_BADGE) {
      void window.api
        .getTrainerPic(SINNOH_TRAINER + (getPlayRegion() === 'johto' ? JOHTO_HERO : SINNOH_HERO)[card.gender === 1 ? 1 : 0])
        .then((b64) => alive && setPortrait(b64 ? `data:image/png;base64,${b64}` : null))
        .catch(() => null)
      return () => {
        alive = false
      }
    }
    void window.api
      .getOakIntro()
      .then((p) => alive && setPortrait(p?.kind === 'birch' ? (card.gender === 1 ? p.girl : p.boy) : p?.kind === 'oak' ? (card.gender === 1 ? p.leaf : p.red) : null))
      .catch(() => null)
    return () => {
      alive = false
    }
  }, [card, base])
  useEffect(() => {
    if (inUnys()) return
    let alive = true
    void Promise.all(BADGES.map((_, i) => window.api.getBadgeImage(i).catch(() => null))).then((r) => alive && setImgs(r))
    return () => {
      alive = false
    }
  }, [base])
  useEffect(() => {
    const key = (e: KeyboardEvent): void => {
      // Retour (Échap, X, Retour arrière, B) : on referme.
      if (!e.repeat && isBackKey(e)) {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose])
  const sinnoh = base === SINNOH_BADGE
  // Sinnoh : une case au numéro du badge, avec le Champion lu dans la ROM
  const badges = sinnoh ? BADGES.map((_, i) => ({ name: `Badge ${i + 1}`, leader: card?.gymLeaders?.[i] ?? '' })) : BADGES
  const have = badges.map((_, i) => flags.includes(base + i))
  const count = have.filter(Boolean).length
  // dresseurs battus : drapeaux 0x500 + numéro, jusqu'aux drapeaux système (0x800 à Kanto, 0x860 en Émeraude ; décompilation flags.h)
  const trainerEnd = base === 0x820 ? 0x800 : 0x860
  const [first, end] = sinnoh ? [0x40000, 0x40500] : [0x500, trainerEnd]
  const beaten = new Set(flags.filter((f) => f >= first && f < end)).size
  const stats: [string, string][] = card
    ? [
        [tr('Temps de jeu', 'Play time'), hours(card.playSeconds)],
        [tr('Argent', 'Money'), `${num(card.money)} ₽`],
        [word('Dex'), tr(`${num(card.caught)} / ${num(card.seen)} vus`, `${num(card.caught)} / ${num(card.seen)} seen`)],
        [tr('Pas', 'Steps'), num(card.steps)],
        [tr('Rencontres sauvages', 'Wild encounters'), num(card.wildBattles)],
        [tr('Dresseurs battus', 'Trainers beaten'), num(beaten)],
        [tr('Sauvages K.O.', 'Wild K.O.'), num(card.wildKos)]
      ]
    : []
  if (unys)
    return (
      <UnysCard
        kit={unys}
        // étoiles de la carte : ce que notre partie sait des cinq exploits du jeu (Ligue finie, {#Dex} national complet)
        stars={Number(flags.includes(unysFlag(0x960))) + Number((card?.caught ?? 0) >= 649)}
        girl={card?.gender === 1}
        rows={[
          [tr('Nom', 'Name'), card?.name ?? ''],
          [word('Dex'), tr(`${num(card?.seen ?? 0)} vus`, `${num(card?.seen ?? 0)} seen`)],
          [tr('N° ID', 'ID No.'), card?.trainerId === undefined ? '-----' : String(card.trainerId).padStart(5, '0')],
          [tr('Temps de jeu', 'Play time'), hours(card?.playSeconds ?? 0)],
          [tr('Argent', 'Money'), `${num(card?.money ?? 0)} ₽`],
          [tr('Dresseurs battus', 'Trainers beaten'), num(beaten)],
          [tr('Pas', 'Steps'), num(card?.steps ?? 0)]
        ]}
        have={have}
        onClose={onClose}
      />
    )
  return (
    <MenuFrame z={40} backdrop="bg-black/80" wide className="trc gap-4">
      {/* bandeau : portrait de l'intro, nom, compteurs */}
      <div className="trc-panel flex h-[30%] min-h-[150px] shrink-0 items-center gap-6 px-6 py-3">
        <div className="trc-halo h-full w-28 shrink-0">{portrait && <img src={portrait} alt="" className="max-h-full w-auto" style={{ height: '100%' }} />}</div>
        <div className="w-44 shrink-0">
          <div className="trc-lbl">{tr('Dresseur', 'Trainer')}</div>
          <div className="truncate text-4xl font-bold tracking-wider text-white">{card?.name ?? ''}</div>
          <div className="trc-lbl mt-1">{tr(`${count} badges`, `${count} badges`)}</div>
        </div>
        <div className="grid min-w-0 flex-1 grid-cols-4 gap-x-4 gap-y-3">
          {stats.map(([label, value]) => (
            <div key={label} className="trc-stat min-w-0">
              <div className="trc-lbl truncate">{label}</div>
              <b>{value}</b>
            </div>
          ))}
        </div>
        <button type="button" tabIndex={-1} onClick={onClose} className="menu-x absolute right-3 top-3">
          ✕
        </button>
      </div>
      <div className="flex items-center gap-4">
        <div className="trc-h flex-1">{tr('Boîte à badges', 'Badge Case')}</div>
        <div className="trc-segs w-64">
          {have.map((h, i) => (
            <i key={i} className={h ? 'on' : ''} />
          ))}
        </div>
        <span className="text-lg font-bold text-white">{count} / 8</span>
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-8 gap-2.5">
        {badges.map((b, i) => (
          <div key={b.name} title={have[i] ? b.name : '???'} className={`trc-badge ${have[i] ? 'on' : ''}`}>
            {imgs[i] ? (
              <img
                src={imgs[i] as string}
                alt={have[i] ? b.name : tr('Emplacement vide', 'Empty slot')}
                draggable={false}
                className="h-20 w-20"
                style={have[i] ? undefined : { filter: 'brightness(0) opacity(0.35)' /* pas gagné : silhouette sombre */ }}
              />
            ) : (
              <span className="block h-16 w-16 rounded-full border-2 border-dashed border-slate-600" />
            )}
            <span className="n">{have[i] ? b.name : '???'}</span>
            <span className="l">{have[i] ? tr(`Obtenu de ${b.leader}`, `Won from ${b.leader}`) : tr('Emplacement vide', 'Empty slot')}</span>
          </div>
        ))}
      </div>
      <div className="trc-h">{tr('Équipe', 'Team')}</div>
      <div className="grid shrink-0 grid-cols-6 gap-2.5">
        {team.map((m) => (
          <div key={m.uid} className="trc-panel flex min-w-0 items-center gap-1.5 px-2.5 py-1 text-sm">
            {m.egg ? <span className="h-8 w-8 shrink-0" /> : <MonIcon n={m.dex} form={m.form} />}
            <span className="min-w-0 truncate font-semibold">{m.egg ? tr('Œuf', 'Egg') : m.name}</span>
            {!m.egg && <span className="trc-lbl shrink-0 normal-case tracking-normal">{tr('N.', 'Lv.')}{m.level}</span>}
          </div>
        ))}
      </div>
    </MenuFrame>
  )
}
