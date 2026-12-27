import { useEffect, useMemo, useRef, useState } from 'react'
import type { ProfileData } from '@shared/api'
import { tr } from '@shared/lang/tr'
import { SOON_REGIONS } from '@shared/game'
import { NAME_COLORS, cleanNameColor } from '@shared/coop/nameColor'
import { nearest } from '@shared/skin/nearest'
import { HAIRS, HEROES, RANKS, SKIN_REGIONS, SKINS, type Skin, type SkinRegion, type Skins } from '@shared/skin/skins'
import { fits, hasHair, isGood, render, TOP, type Wardrobe } from '@shared/skin/wardrobe'
import { loadWardrobes, setMyNameColor, setMySkins, viewUrl } from './game/avatarTexture'
import { BodyGrid, ColorHeads, HeadGrid, SkinLoading, WalkPreview } from './CharacterPieces'
import './assets/skins.css'

const GAME: Record<SkinRegion, () => string> = {
  kanto: () => tr('Rouge Feu', 'FireRed'),
  hoenn: () => tr('Émeraude', 'Emerald'),
  sinnoh: () => tr('Platine', 'Platinum'),
  johto: () => 'HeartGold'
}
const HERO_NAMES: Record<SkinRegion, () => [string, string]> = {
  kanto: () => ['Red', 'Leaf'],
  hoenn: () => [tr('Brice', 'Brendan'), tr('Flora', 'May')],
  sinnoh: () => [tr('Louka', 'Lucas'), tr('Aurore', 'Dawn')],
  johto: () => [tr('Luth', 'Ethan'), tr('Célesta', 'Lyra')]
}
type Wardrobes = Partial<Record<SkinRegion, Wardrobe>>
const hero = (r: SkinRegion): Skin => [HEROES[r][0], HEROES[r][0], 0, 0]
const pick = <T,>(l: T[]): T => l[Math.floor(Math.random() * l.length)]

/** Skins de départ : ceux du profil, avec un modèle dont la ROM est là. */
function startSkins(saved: Skins | null, all: Wardrobes): Skins | null {
  const here = SKIN_REGIONS.filter((r) => all[r])
  if (!here.length) return null
  if (saved && all[saved.model]) return saved
  const model = here.find((r) => saved?.own[r]) ?? here[0]
  // l'ancien modèle n'a plus sa ROM : son skin est gardé tel quel pour le jour où elle revient
  const custom = saved ? [...saved.custom, saved.model].filter((r) => r !== model) : []
  return { model, custom, rank: saved?.rank ?? {}, own: { ...saved?.own, [model]: saved?.own[model] ?? hero(model) } }
}

// Écran « Mon personnage » : un skin par jeu. L'un est le modèle, les autres le copient (Auto) ou sont faits à la main (Custom).
// autoSave : enregistré à chaque changement (assistant du premier lancement, sans bouton).
// bare : dans une fenêtre pop-up, qui a déjà son cadre et son titre.
// store : le personnage d'un autre joueur (invité du mode 2J scindé), lu et rendu par cette fonction au lieu de mon profil.
type Store = (change?: Partial<ProfileData>) => Promise<Pick<ProfileData, 'skins' | 'nameColor' | 'username' | 'trainerName'>>
export default function CharacterPanel({ autoSave = false, bare = false, store }: { autoSave?: boolean; bare?: boolean; store?: Store }) {
  const [all, setAll] = useState<Wardrobes | null>(null) // null = lecture des ROM en cours
  const [step, setStep] = useState<{ game: string; n: number; total: number } | null>(null) // ROM en cours de lecture
  const [skins, setSkins] = useState<Skins | null>(null)
  const [sel, setSel] = useState<SkinRegion>('kanto')
  const [touched, setTouched] = useState(false) // un skin a été changé
  const [saved, setSaved] = useState(true)
  const [nameColor, setNameColor] = useState(-1)
  const [pseudo, setPseudo] = useState('')
  const alive = useRef(true)

  useEffect(() => {
    alive.current = true
    void Promise.all([loadWardrobes((r, n, total) => alive.current && setStep({ game: GAME[r](), n, total })), store ? store() : window.api.getProfile()]).then(([w, p]) => {
      if (!alive.current) return
      const s = startSkins(p.skins, w)
      setAll(w)
      setSkins(s)
      if (s) setSel(s.model)
      setNameColor(cleanNameColor(p.nameColor))
      setPseudo(p.username || p.trainerName)
    }).catch(() => alive.current && setAll({}))
    return () => {
      alive.current = false
    }
  }, [])

  // Le skin montré dans chaque jeu dont la ROM est là : fait à la main, ou calculé d'après le modèle.
  const shown = useMemo(() => {
    const out: Partial<Record<SkinRegion, Skin>> = {}
    if (!skins || !all) return out
    const model = all[skins.model]!, own = skins.own[skins.model], base = own && fits(model, own) ? own : hero(skins.model)
    for (const r of SKIN_REGIONS) {
      const w = all[r], mine = skins.own[r]
      if (!w) continue
      if (r === skins.model) out[r] = base
      else if (skins.custom.includes(r) && mine && fits(w, mine)) out[r] = mine
      else out[r] = nearest(skins.model, base, r, skins.rank[r] ?? 0)
    }
    return out
  }, [skins, all])

  const change = (s: Skins): void => {
    setSkins(s)
    setTouched(true)
    setSaved(false)
  }
  const save = (): void => {
    const own: Skins['own'] = { ...shown }
    for (const r of skins?.custom ?? []) own[r] ??= skins!.own[r] // fait à la main, ROM absente aujourd'hui
    const next = { nameColor, ...(skins && touched ? { skins: { ...skins, own } } : {}) }
    void (store ? store(next) : window.api.setProfile(next)).then((p) => {
      if (!store) {
        setMySkins(p.skins)
        setMyNameColor(cleanNameColor(p.nameColor))
      }
      if (alive.current) setSaved(true)
    })
  }
  useEffect(() => {
    if (autoSave && !saved) save()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoSave, saved, skins, nameColor])

  const w = all?.[sel], me = shown[sel]
  const isModel = skins?.model === sel, custom = !!skins?.custom.includes(sel)
  /** Tout changement fait à la main : ce jeu passe en Custom (le modèle reste le modèle). */
  const edit = (next: Skin): void => {
    if (skins) change({ ...skins, custom: isModel || custom ? skins.custom : [...skins.custom, sel], own: { ...skins.own, [sel]: next } })
  }
  const setField = (field: 2 | 3, v: number): void => {
    const s = me!.slice() as Skin
    s[field] = v
    edit(s)
  }
  const setHead = (id: number): void => {
    const keep = me![1] === id || isGood(w!, me![1])
    edit([id, keep ? me![1] : isGood(w!, id) ? id : w!.bodies[0], me![2], me![3]])
  }
  const setBody = (id: number): void => edit([me![0], id, me![2], me![3]])
  const random = (): void => edit([pick(w!.heads), pick(w!.bodies), Math.floor(Math.random() * HAIRS.length), Math.floor(Math.random() * SKINS.length)])
  const toAuto = (): void => change({ ...skins!, custom: skins!.custom.filter((r) => r !== sel), rank: { ...skins!.rank, [sel]: 0 } })
  const nextAuto = (): void => change({ ...skins!, rank: { ...skins!.rank, [sel]: ((skins!.rank[sel] ?? 0) + 1) % RANKS } })
  const toModel = (): void => change({ ...skins!, model: sel, custom: [...skins!.custom.filter((r) => r !== sel), skins!.model], own: { ...skins!.own, ...shown } })

  const soon = SOON_REGIONS.map((r): string => r.id)
  return (
    <div className={`sk ${bare ? '' : 'sk-frame'}`}>
      {!bare && <h2>{tr('Mon personnage', 'My character')}</h2>}
      <div className="sk-games">
        {SKIN_REGIONS.map((r) => {
          const g = all?.[r], s = shown[r]
          const tag = !g ? null : skins?.model === r ? ['mod', tr('MODÈLE', 'MODEL')] : skins?.custom.includes(r) ? ['cus', 'CUSTOM'] : ['auto', 'AUTO']
          return (
            <button key={r} type="button" tabIndex={-1} disabled={!g} onClick={() => setSel(r)} className={`sk-game ${g && r === sel ? 'on' : ''}`}>
              <span className="sk-pic">{g && s && <img alt="" src={viewUrl(render(g, s), TOP(r))} />}</span>
              <span>
                <b>{GAME[r]()}</b>
                {tag ? <span className={`sk-tag ${tag[0]}`}>{tag[1]}</span> : all && <span className="sk-tag none">{soon.includes(r) ? tr('BIENTÔT', 'SOON') : tr('ROM REQUISE', 'NEED ROM')}</span>}
              </span>
            </button>
          )
        })}
      </div>
      {!all && <SkinLoading step={step} />}
      {all && !w && <p className="sk-note">{tr('Ajoute la ROM d’un de ces jeux pour créer ton personnage : il est fait avec les sprites du jeu.', 'Add the ROM of one of these games to create your character: it is made with the game sprites.')}</p>}
      {w && me && skins && (
        <div className="sk-ed">
          <div className="sk-left">
            <WalkPreview w={w} skin={me} />
            <ColorHeads w={w} skin={me} field={3} onPick={(v) => setField(3, v)} />
            {isModel ? (
              <p>{tr('Ton modèle. Les jeux en Auto le copient.', 'Your model. Games on Auto copy it.')}</p>
            ) : custom ? (
              <>
                <button type="button" tabIndex={-1} className="sk-btn on" onClick={toAuto}>{tr('Remettre en Auto', 'Back to Auto')}</button>
                <button type="button" tabIndex={-1} className="sk-btn" onClick={toModel}>{tr('Prendre comme modèle', 'Use as model')}</button>
                <p>{tr('Custom : fait à la main, il ne bouge plus tout seul.', 'Custom: handmade, it no longer changes by itself.')}</p>
              </>
            ) : (
              <>
                <button type="button" tabIndex={-1} className="sk-btn" onClick={nextAuto}>{tr('Autre proposition', 'Another match')}</button>
                <p>{tr(`Auto : copie ${GAME[skins.model]()}. Change une chose à droite et ce jeu passe en Custom.`, `Auto: copies ${GAME[skins.model]()}. Change anything on the right and this game becomes Custom.`)}</p>
              </>
            )}
          </div>
          <div className="sk-right">
            <div className="sk-row">
              <h3>{tr('Tête', 'Head')} <i>{w.heads.length} {tr('au choix', 'to choose from')}</i></h3>
              <HeadGrid w={w} on={me[0]} onPick={setHead} />
              <ColorHeads w={w} skin={me} field={2} off={!hasHair(w, me[0])} onPick={(v) => setField(2, v)} />
            </div>
            <div className="sk-row">
              <h3>{tr('Corps', 'Body')} <i>{w.bodies.length} {tr('au choix', 'to choose from')}</i></h3>
              <BodyGrid w={w} on={me[1]} onPick={setBody} />
            </div>
          </div>
        </div>
      )}
      {all && <div className="sk-foot">
        {w && me && (
          <>
            <button type="button" tabIndex={-1} className="sk-btn" onClick={random}>{tr('Au hasard', 'Random')}</button>
            {HERO_NAMES[sel]().map((n, i) => (
              <button key={n} type="button" tabIndex={-1} className="sk-btn" onClick={() => edit([HEROES[sel][i], HEROES[sel][i], 0, 0])}>{tr(`Comme ${n}`, `Like ${n}`)}</button>
            ))}
          </>
        )}
        <div className="sk-name">
          <b>{tr('Couleur du pseudo', 'Nickname color')}</b>
          <button type="button" tabIndex={-1} title={tr('Une couleur libre parmi les 8', 'A free color among the 8')} onClick={() => { setNameColor(-1); setSaved(false) }} className={nameColor < 0 ? 'on' : ''}>{tr('Au hasard', 'Random')}</button>
          {NAME_COLORS.map((c, i) => (
            <button key={c.hex} type="button" tabIndex={-1} title={c.name} onClick={() => { setNameColor(i); setSaved(false) }} className={nameColor === i ? 'on' : ''} style={{ color: c.hex }}>{(pseudo || 'Ab').slice(0, 3)}</button>
          ))}
        </div>
        {!autoSave && <button type="button" tabIndex={-1} disabled={saved} onClick={save} className="sk-btn on sk-save">{saved ? tr('Enregistré', 'Saved') : tr('Enregistrer', 'Save')}</button>}
      </div>}
    </div>
  )
}
