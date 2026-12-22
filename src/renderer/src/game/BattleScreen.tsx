import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { audio } from '../audio'
import RecallAnimation from './RecallAnimation'
import type { BattleAction, BattleSprites, BattleView } from '@shared/battle'
import type { BattleUi } from '@shared/battleUi'
import { DialogFrame } from './DialogBox'
import { UI_MSG } from '@shared/lang/uiMsg'
import { tr } from '@shared/lang/tr'
import { getLang, subscribeLang } from '../settings/langStore'
import type { CaptureAnim } from '@shared/battle'
import { TERRAIN } from '@shared/battleBg'
import BattleMenu from './BattleMenu'
import type { MenuScreens } from '@shared/menuScreens'
import CaptureAnimation from './CaptureAnimation'
import HealthBox from './HealthBox'
import ModernHealthBox from './ModernHealthBox'
import GbaTextbox from './GbaTextbox'
import ModernTextbox from './ModernTextbox'
import { wrapGameText } from './gameText'
import { useIntegerWidth, useWidth } from './useIntegerWidth'
import { getDisplay, subscribeDisplay } from '../settings/displayStore'
import SendOutAnimation from './SendOutAnimation'
import ShinySparkles from './ShinySparkles'
import GrassSlide from './GrassSlide'
import DsTerrain from './DsTerrain'
import DsMoveAnim from './DsMoveAnim'
import type { TerrainFx } from './dsTerrainGl'
import { applyDsMon } from './dsMonStyle'
import type { DsTerrainHandle } from './DsTerrain'
import type { DsCamFrame } from '@shared/dsStage'
import { dsPos, type DsAnimBundle } from '@shared/dsEffect/bundle'
import { NONE as NO_DS_POS } from '@shared/dsEffect/vmPlace'
import { DS_FX } from '@shared/battleAnims'
import { gbaMoveSounds, type DsMonFx } from '@shared/dsEffect/monFx'
import type { DsBattleScene } from '@shared/ds3d/battleScene'
import { hasGrassSlide, TRAINER_SLIDE_FRAMES, TRAY_ENTER_FRAMES, TRAY_SE } from '@shared/battleIntro'
import PartyTray from './PartyTray'
import TrainerFigure from './TrainerFigure'
import { useBattlePlayback, type ExtraAnim, type SwitchHooks } from './useBattlePlayback'
import MonPicture from './MonPicture'
import { DEFAULT_BACK_Y, DEFAULT_FRONT_Y, DOUBLE_POS, gbaRemap, monCenter, picSize, SINGLE_POS, type SceneRemap } from './monPlace'
import { borrowedAnim, dsAnimInOldest } from '@shared/moveAnimBorrow'
import MoveAnimation, { canPlayMove, type MonFx, type MoveAnimAssets } from './MoveAnimation'
import type { BattleEvent } from '@shared/battle'
import type { Point } from '@shared/moveAnimVm'
import { AnimEngine } from '@shared/animEngine'
import { BATTLE_FX } from '@shared/battleFx'
import { exitFrame, exitMs, type ExitKind } from '@shared/battleTransition'
import { DoubleHud, SecondMon, TargetMenu, doubleCenter, useMonSprites } from './DoubleField'
import { posOf } from './useBattlePlayback'

interface Props {
  group: number
  index: number
  onTallGrass: boolean
  onWater?: boolean // rencontre en Surf : décor d'eau
  tileBeh?: number // Émeraude : comportement de la case du joueur (sable, herbe longue, eau profonde...)
  trainerId?: number // combat de dresseur (numéro dans la table de la ROM) ; sinon combat sauvage
  trainerId2?: number // Émeraude : 2e dresseur (deux dresseurs qui voient le joueur ensemble)
  defeatText?: string // phrase de défaite du dresseur (dite par lui, image revenue, avant l'argent gagné)
  forced?: { species: number; level: number; item: number; legendary: boolean; noCatch?: boolean; firstBattle?: boolean; wally?: boolean } // combat sauvage scripté (légendaire, monstre statique, 1er combat d'Émeraude, capture guidée de Timmy)
  onClose: (result: BattleView['result']) => void
  pvp?: { view: BattleView | null; act: (a: BattleAction) => void } // combat entre joueurs : vue reçue, choix envoyés ailleurs
  arena?: boolean // combat de l'Arène : terrain Blanc 2 « plaine » imposé, pas de décor de carte
}

// La scène fait 240x112 (comme l'écran du jeu au-dessus de la boîte de dialogue).
// Les positions sont celles de la console, converties en pourcentages.
const SCENE_W = 240
const SCENE_H = 112
const WIDE_PAD = 512 //pixels du jeu ajoutés de chaque côté (multiple de 16 : la bande de fond reste alignée)
const SPRITE = 64
// Hauteur où la balle se pose : le milieu de la plateforme de l'adversaire (mesuré sur les décors de la ROM).
const FOE_PLATFORM_Y = 62
// Coin haut-gauche des cadres de PV (images de 128 pixels de large), en pixels de la console.
// Positions des cadres de PV, comme dans le jeu (centres 44,30 et 158,88 des sprites de 64 pixels).
const FOE_BOX = { x: 12, y: 14 }
// Écran large : les cadres glissent vers les bords de la fenêtre (marge de la scène, plus ce qui les séparait du bord).
const EDGE_MAX = 72 // sur un écran très large, ils restent près des monstres
const EDGE_FOE = 8
const EDGE_PLAYER = 4
const PLAYER_BOX = { x: 126, y: 72 }
// Cadre moderne : mêmes emplacements que les cadres du jeu.
const MODERN_W = 95 // largeur du cadre moderne (taille 100 %), en pixels de la console
const MODERN_FOE = { x: 14, y: 12 } // coin haut-gauche (le cadre grandit vers la droite et le bas)
const MODERN_PLAYER = { right: 228, bottom: 108 } // coin bas-droit (le cadre grandit vers la gauche et le haut)

function boxStyle(p: { x: number; y: number }, w = 128): React.CSSProperties {
  return { left: `${(p.x / SCENE_W) * 100}%`, top: `${(p.y / SCENE_H) * 100}%`, width: `${(w / SCENE_W) * 100}%` }
}

const shiftX = (p: { x: number; y: number }, dx: number): { x: number; y: number } => ({ x: p.x + dx, y: p.y })

const clampOff = (p: MonFx): MonFx => ({ ...p, x: Math.max(-80, Math.min(80, p.x)), y: Math.max(-60, Math.min(60, p.y)) })


// Effets de l'animation d'attaque sur un monstre (rotation/zoom, caché, transparence).
function fxStyle(fx: MonFx): React.CSSProperties {
  const st: React.CSSProperties = {}
  if (fx.transform) st.transform = fx.transform
  if (fx.hidden) st.visibility = 'hidden'
  if (fx.alpha !== undefined) st.opacity = fx.alpha
  return st
}

function spriteStyle(center: { x: number; y: number }, size = SPRITE): React.CSSProperties {
  return {
    left: `${((center.x - size / 2) / SCENE_W) * 100}%`,
    top: `${((center.y - size / 2) / SCENE_H) * 100}%`,
    width: `${(size / SCENE_W) * 100}%`,
    imageRendering: 'pixelated'
  }
}

// Pendant le rappel : le sprite blanchit et rétrécit vers sa balle.
function recallStyle(m: { scale: number; white: number } | null): React.CSSProperties {
  return m ? { transform: `scale(${m.scale})`, filter: `brightness(${1 + m.white * 3})`, transformOrigin: 'center' } : {}
}

// Fondu noir de sortie de combat (opacité pilotée sans refaire le rendu de l'écran).
function ExitFade({ kind, onDone }: { kind: ExitKind; onDone: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let alive = true
    let raf = 0
    const start = performance.now()
    const tick = (): void => {
      if (!alive) return
      const f = exitFrame(kind, performance.now() - start)
      if (ref.current) ref.current.style.opacity = String(f.dark)
      if (f.done || performance.now() - start > exitMs(kind) + 400) onDone()
      else raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => {
      alive = false
      cancelAnimationFrame(raf)
    }
    // jouée une seule fois
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return <div ref={ref} className="pointer-events-none absolute inset-0 z-50 bg-black" style={{ opacity: 0 }} />
}

export default function BattleScreen({ group, index, onTallGrass, onWater, tileBeh, trainerId, trainerId2, defeatText, forced, onClose, pvp, arena }: Props) {
  const t = UI_MSG[useSyncExternalStore(subscribeLang, getLang)] // langue des messages (réglage Texte)
  const modernHud = useSyncExternalStore(subscribeDisplay, () => getDisplay().modernHud)
  const [view, setView] = useState<BattleView | null>(null)
  const doubles = !!view?.doubles
  const FOE_BASE = doubles ? DOUBLE_POS.foe[0] : SINGLE_POS.foe
  const PLAYER_BASE = doubles ? DOUBLE_POS.player[0] : SINGLE_POS.player
  const [error, setError] = useState<string | null>(null)
  const [background, setBackground] = useState<string | null>(null)
  const [bgWide, setBgWide] = useState<string | null>(null) // bande de fond du décor, répétée : prolonge la scène sur les côtés
  const [dsScene, setDsScene] = useState<DsBattleScene | null>(null) // décor 3D de Blanc 2 (mode « Blanc 2 uniquement »)
  // Lancement : écran noir (fin de la transition) tant que le décor n'est pas prêt — décor 3D compris, jusqu'à son
  // premier dessin ; l'intro (glissades, messages) ne démarre qu'ensuite. Au plus 2,5 s d'attente.
  const [stageReady, setStageReady] = useState(false)
  const stageShown = useCallback(() => setStageReady(true), [])
  useEffect(() => {
    const t = setTimeout(stageShown, 2500)
    return () => clearTimeout(t)
  }, [stageShown])
  const [dsWhy, setDsWhy] = useState<string | null>(null) // Arène : pourquoi le décor 3D manque (WebGL, ROM)
  const dropDs = useCallback((why?: string) => {
    if (why) setDsWhy(why)
    setDsScene(null)
    setStageReady(true)
  }, [])
  const dsSceneRef = useRef(dsScene)
  dsSceneRef.current = dsScene
  const doublesRef = useRef(doubles)
  doublesRef.current = doubles
  const [entryLayer, setEntryLayer] = useState<string | null>(null) // hautes herbes de l'intro (glissade herbe seulement)
  const [anim, setAnim] = useState<CaptureAnim | null>(null) // lancer de balle en cours d'animation
  const lastAnimId = useRef(0)
  const [failText, setFailText] = useState<string | null>(null) // « Il s'est libéré ! » montré après la balle
  useEffect(() => {
    if (failText === null) return
    const k = setTimeout(() => setFailText(null), 1400)
    return () => clearTimeout(k)
  }, [failText])
  const [ui, setUi] = useState<BattleUi | null>(null)
  const [menus, setMenus] = useState<MenuScreens | null>(null) // écrans Équipe et Sac de la ROM
  useEffect(() => {
    let alive = true
    void window.api.getMenuScreens().then((m) => alive && setMenus(m)).catch(() => undefined)
    return () => {
      alive = false
    }
  }, [])
  const [uiReady, setUiReady] = useState(false) // cadres ROM lus (ou absents) : avant, on ne sait pas encore où dessiner le menu
  const [gbaSlot, setGbaSlot] = useState<HTMLDivElement | null>(null) // menu dessiné dans la boîte de texte ROM
  const hudScale = useSyncExternalStore(subscribeDisplay, () => getDisplay().hudScale)
  // bande de texte sous la scène, comme sur la console : boîte de la ROM, ou version moderne
  const strip: 'gba' | 'modern' | null = modernHud ? 'modern' : ui?.textbox && ui.fontNormal ? 'gba' : null
  const gbaBox = strip !== null
  const gbaFill = strip === 'gba' // cadre GBA : scène + boîte agrandies jusqu'à remplir la hauteur, proportions gardées (choix du joueur)
  // premières images : en ROM, la boîte n'est pas encore lue ; en HUD/ROM, la case du menu n'est pas encore posée.
  // Sans ça le menu et le message s'affichaient un instant en grand sous la scène (bandeau qui saute)
  const stripPending = !modernHud && !uiReady
  const hudFill = strip === 'modern' // cadres HUD : la bande de texte va jusqu'aux bords et en bas de la fenêtre (pas de bandes noires)
  // agrandissement entier (pixels nets) : scène + bande de texte quand elle est dessous
  const [frameEl, setFrameEl] = useState<HTMLDivElement | null>(null)
  const frameElRef = useRef<HTMLDivElement | null>(null)
  frameElRef.current = frameEl
  // cadres HUD : haut de la bande de texte (px depuis le haut de l'écran de combat), mesuré sur la case qui garde sa place
  const [stripSpacer, setStripSpacer] = useState<HTMLDivElement | null>(null)
  const [stripTop, setStripTop] = useState<number | null>(null)
  useEffect(() => {
    if (!stripSpacer || !frameEl) {
      setStripTop(null)
      return
    }
    const apply = (): void => setStripTop(stripSpacer.getBoundingClientRect().top - frameEl.getBoundingClientRect().top)
    apply()
    const ro = new ResizeObserver(apply)
    ro.observe(frameEl)
    ro.observe(stripSpacer)
    return () => ro.disconnect()
  }, [stripSpacer, frameEl])
  const frameW = useWidth(frameEl)
  const pixelW = useIntegerWidth(frameEl, SCENE_W, SCENE_H + (strip === 'modern' ? 36 : strip === 'gba' ? 48 : 0), 24, gbaBox ? 80 : 224, gbaFill)
  const [assets, setAssets] = useState<MoveAnimAssets | null>(null)
  const assetsRef = useRef<MoveAnimAssets | null>(null)
  assetsRef.current = assets
  // slots : place (0 ou 1) du monstre animé de chaque côté [joueur, adversaire] (toujours 0 en simple)
  const [moveAnim, setMoveAnim] = useState<{ id: number; attacker: 0 | 1; target: 0 | 1; slots: [0 | 1, 0 | 1]; animArg?: number; status?: boolean; resolve: () => void } | null>(null)
  const [monOff, setMonOff] = useState<[MonFx, MonFx]>([{ x: 0, y: 0 }, { x: 0, y: 0 }])
  // Blanc 2 uniquement : animation d'attaque DS (machine d'effets), sinon celle de la ROM GBA
  const [dsAnim, setDsAnim] = useState<{ bundle: DsAnimBundle; sounds: number[]; slots: [0 | 1, 0 | 1]; resolve: () => void } | null>(null)
  const offSlots = moveAnim?.slots ?? dsAnim?.slots ?? [0, 0]
  // animation DS : caméra du moment et effets de tous les monstres posés directement à chaque image (pas d'état React)
  const terrainMain = useRef<DsTerrainHandle>(null)
  const terrainSide = useRef<DsTerrainHandle>(null)
  // plus ancienne génération (pas de décor 3D) : anim Blanc 2 recalée sur les places GBA
  const remapRef = useRef<SceneRemap | null>(null)
  const onDsFrame = useCallback((cam: DsCamFrame | null, mons: Map<number, DsMonFx> | null): void => {
    terrainMain.current?.setCam(cam)
    terrainSide.current?.setCam(cam)
    const r = remapRef.current
    frameElRef.current?.querySelectorAll<HTMLElement>('[data-dspos]').forEach((el) => {
      const f = mons?.get(Number(el.dataset.dspos))
      applyDsMon(el, f && r ? { ...f, x: f.x * r.ax, y: f.y * r.ay } : f)
    })
  }, [])
  const [terrainFx, setTerrainFx] = useState<TerrainFx | null>(null) // décor 3D caché ou teinté par l'animation DS
  const dsBgBack = useRef<HTMLCanvasElement>(null) // fond plein écran de l'animation DS, sous le décor 3D
  const dsBgSide = useRef<HTMLCanvasElement>(null)
  const animBack = useRef<HTMLCanvasElement>(null)
  const animSide = useRef<HTMLCanvasElement>(null) // écran large : fonds d'attaque (Psyko...) prolongés sur les côtés
  // dernier script DS lancé : le jeu ne rejoue pas la même hausse/baisse de stats sur le même monstre (BattleViewEffectVM_Start)
  const lastDsRef = useRef<{ n: number; pos: number } | null>(null)
  const playMove = useCallback((ev: BattleEvent, extra?: ExtraAnim): Promise<void> | null => {
    const slots: [0 | 1, 0 | 1] = [0, 0]
    slots[ev.side] = ev.slot ?? 0
    const dbl = doublesRef.current
    // animation DS (attaque ou effet général) ; gbaId : animation GBA de repli et sons empruntés
    const playDs = (move: number, defender: number, gbaId: number, gbaPlay: (resolve: () => void) => void): Promise<void> | null => {
      const attacker = dsPos(ev.side, ev.slot ?? 0, dbl)
      const last = lastDsRef.current
      lastDsRef.current = { n: move, pos: attacker }
      if ((move === DS_FX.statUp || move === DS_FX.statDown) && last?.n === move && last.pos === attacker) return Promise.resolve()
      remapRef.current = dsSceneRef.current ? null : gbaRemap(dbl)
      const req = { move, attacker, defender, present: dbl ? [2, 3, 4, 5] : [0, 1], doubles: dbl, critical: ev.crit }
      return new Promise<void>((resolve) => {
        const fallback = (): void => gbaPlay(resolve)
        window.api
          .getDsMoveAnim(req)
          .then((bundle) => {
            const data = assetsRef.current?.data
            if (bundle) setDsAnim({ bundle, sounds: data && gbaId ? gbaMoveSounds(data, gbaId) : [], slots, resolve })
            else fallback()
          })
          .catch(fallback)
      })
    }
    if (extra) {
      // animation sur un seul monstre (statut, stats) : attaquant = cible, comme dans le jeu
      const gbaOk = extra.id > 0 && canPlayMove(assetsRef.current, extra.id)
      const gbaPlay = (resolve: () => void): void =>
        gbaOk ? setMoveAnim({ id: extra.id, attacker: ev.side, target: ev.side, slots, animArg: extra.animArg, status: extra.status, resolve }) : resolve()
      // Blanc 2 uniquement : effet général DS (Vampigraine : la graine va vers le lanceur)
      if (extra.ds && dsSceneRef.current) {
        const seeder = ev.targetSide !== undefined && extra.ds === DS_FX.leechSeed ? dsPos(ev.targetSide, ev.targetSlot ?? 0, dbl) : NO_DS_POS
        return playDs(extra.ds, seeder, extra.id, gbaPlay)
      }
      if (!gbaOk) return null
      return new Promise<void>(gbaPlay)
    }
    const id = ev.moveNum ? borrowedAnim(ev.moveNum) : 0 // attaque récente : animation d'une attaque proche de la GBA
    const gba = id > 0 && canPlayMove(assetsRef.current, id)
    const target = ev.targetSide ?? (ev.side === 0 ? 1 : 0)
    if (target !== ev.side) slots[target] = ev.targetSlot ?? 0
    // Blanc 2 uniquement : toutes les attaques ; plus ancienne génération : 355-559 (décor GBA, caméra fixe)
    if (ev.moveNum && (dsSceneRef.current || dsAnimInOldest(ev.moveNum))) {
      const defender = dsPos(target, target === ev.side ? (ev.targetSlot ?? ev.slot ?? 0) : slots[target], dbl)
      return playDs(ev.moveNum, defender, id, (resolve) => (gba ? setMoveAnim({ id, attacker: ev.side, target, slots, resolve }) : resolve()))
    }
    if (!gba) return null
    return new Promise<void>((resolve) => setMoveAnim({ id, attacker: ev.side, target, slots, resolve }))
  }, [])
  // Changements de monstre en cours de combat : rappel dans la balle, puis nouveau lancer de balle.
  const [recall, setRecall] = useState<{ id: number; side: 0 | 1; resolve: () => void } | null>(null)
  const [sendNew, setSendNew] = useState<{ id: number; side: 0 | 1; reveal: () => void; resolve: () => void; phase: 'fig' | 'ball' } | null>(null)
  // Le dresseur (Red ou l'adversaire) qui réapparaît pour envoyer le monstre suivant
  const [fig, setFig] = useState<{ id: number; side: 0 | 1 } | null>(null)
  const playerBackRef = useRef<string | null>(null)
  const trainerPicRef = useRef<string | null>(null)
  const [recallFx, setRecallFx] = useState<[{ scale: number; white: number } | null, { scale: number; white: number } | null]>([null, null])
  const uiRef = useRef<BattleUi | null>(null)
  uiRef.current = ui
  const trainerRef = useRef(trainerId)
  trainerRef.current = trainerId
  const switchSeq = useRef(0)
  const switchHooks = useMemo<SwitchHooks>(
    () => ({
      // en double, la place 1 change sans animation de balle (le monstre apparaît directement)
      recall: (side, slot) =>
        !uiRef.current || slot === 1 || (side === 1 && trainerRef.current === undefined)
          ? null
          : new Promise<void>((resolve) => setRecall({ id: ++switchSeq.current, side, resolve })),
      sendOut: (side, reveal, slot) =>
        !uiRef.current || slot === 1 || (side === 1 && trainerRef.current === undefined)
          ? null
          : new Promise<void>((resolve) => {
              const id = ++switchSeq.current
              const hasFig = side === 0 ? playerBackRef.current !== null : trainerPicRef.current !== null
              if (hasFig) setFig({ id, side })
              setSendNew({ id, side, reveal, resolve, phase: hasFig ? 'fig' : 'ball' })
            })
    }),
    []
  )
  // Combat de dresseur, comme le jeu : les dresseurs glissent depuis les bords (120 images), puis les résumés d'équipe
  // arrivent ; ensuite seulement « {Dresseur} veut se battre ! » et l'envoi des monstres (les événements attendent).
  const isTrainer = trainerId !== undefined
  const [slid, setSlid] = useState(!isTrainer)
  const [introOpen, setIntroOpen] = useState(!isTrainer)
  useEffect(() => {
    if (!isTrainer || !stageReady) return
    const ms = (f: number): number => (f * 1000) / 60 + 40
    const a = setTimeout(() => setSlid(true), ms(TRAINER_SLIDE_FRAMES))
    const b = setTimeout(() => setIntroOpen(true), ms(TRAINER_SLIDE_FRAMES + TRAY_ENTER_FRAMES))
    return () => {
      clearTimeout(a)
      clearTimeout(b)
    }
  }, [isTrainer, stageReady])
  // balle en vol / qui secoue / message d'échec : le tour adverse attend (sinon son attaque trahit l'échec)
  const throwing = anim !== null || failText !== null || (!!view?.captureAnim && view.captureAnim.id !== lastAnimId.current)
  const play = useBattlePlayback(view, playMove, switchHooks, introOpen && !throwing && stageReady)
  const foeImg = useRef<HTMLDivElement>(null)
  const playerImg = useRef<HTMLDivElement>(null)
  // Joue l'effet demandé sur le sprite sans jamais le recréer (pas de clignotement parasite)
  const played = useRef<[number, number]>([0, 0])
  useEffect(() => {
    const items: [HTMLDivElement | null, 0 | 1][] = [[playerImg.current, 0], [foeImg.current, 1]]
    for (const [el, side] of items) {
      const sh = play.shown[side]
      const def = sh.fx ? BATTLE_FX[sh.fx] : undefined
      // l'effet n'est joué qu'une fois, dès que le sprite existe à l'écran
      if (el && def && played.current[side] !== sh.fxKey) {
        played.current[side] = sh.fxKey
        el.animate(def.keyframes, { duration: def.duration, easing: def.easing, fill: def.fill ?? 'none' })
      }
    }
  })
  const foeMon = play.busy ? play.shown[1].mon : (view?.foe ?? null)
  const playerMon = play.busy ? play.shown[0].mon : (view?.player ?? null)
  // combat double : second monstre de chaque côté (place 1)
  const playerMon2 = !doubles ? null : play.busy ? play.shown[posOf(0, 1)].mon : (view?.player2 ?? null)
  const foeMon2 = !doubles ? null : play.busy ? play.shown[posOf(1, 1)].mon : (view?.foe2 ?? null)
  const playerSprites2 = useMonSprites(playerMon2)
  const foeSprites2 = useMonSprites(foeMon2)
  // Image du dresseur adverse : elle est là au début du combat, puis glisse hors de l'écran quand il envoie son monstre.
  const [trainerPic, setTrainerPic] = useState<string | null>(null)
  const [picState, setPicState] = useState<'in' | 'out' | 'gone' | 'back0' | 'back'>('in')
  const [defeatSeen, setDefeatSeen] = useState(false)
  const [leaving, setLeaving] = useState<ExitKind | null>(null)
  useEffect(() => {
    if (trainerId === undefined) return
    void window.api.getTrainerPic(trainerId).then((b64) => setTrainerPic(b64 ? `data:image/png;base64,${b64}` : null))
  }, [trainerId])
  // 2e dresseur : image à côté de la 1re (mêmes entrée et sortie) ; le combat reste simple si le jeu ne le retient pas (view.doubles faux)
  const [trainerPic2, setTrainerPic2] = useState<string | null>(null)
  useEffect(() => {
    if (trainerId2 === undefined) return
    void window.api.getTrainerPic(trainerId2).then((b64) => setTrainerPic2(b64 ? `data:image/png;base64,${b64}` : null))
  }, [trainerId2])
  useEffect(() => {
    if (picState !== 'in' || !foeMon) return
    setPicState('out')
    const t = setTimeout(() => setPicState('gone'), 650)
    return () => clearTimeout(t)
  }, [foeMon, picState])
  // Les dresseurs glissent depuis les bords au début du combat (reconstitution : le jeu les fait entrer des côtés opposés).
  const [entered, setEntered] = useState(false)
  useEffect(() => {
    if (!stageReady) return
    const t = setTimeout(() => setEntered(true), 40)
    return () => clearTimeout(t)
  }, [stageReady])
  // Red (ou Leaf) vu de dos : debout, puis il lance la balle (cadres 1 à 4 de la ROM) et sort de l'écran à gauche.
  const [playerBack, setPlayerBack] = useState<string | null>(null)
  const [partnerBack, setPartnerBack] = useState<string | null>(null) // image de dos du dresseur partenaire (Pierre, combat multi)
  const hasPartner = view?.partner === true
  useEffect(() => {
    if (!hasPartner) return
    void window.api.getPlayerBack('steven').then((b64) => setPartnerBack(b64 ? `data:image/png;base64,${b64}` : null))
  }, [hasPartner])
  playerBackRef.current = playerBack
  trainerPicRef.current = trainerPic
  const [backState, setBackState] = useState<'in' | 'throw' | 'out' | 'gone'>('in')
  const [backFrame, setBackFrame] = useState(0)
  useEffect(() => {
    // capture guidée : c'est Timmy qui combat, on voit son dos (pas celui du joueur)
    void window.api.getPlayerBack(forced?.wally ? 'wally' : undefined).then((b64) => setPlayerBack(b64 ? `data:image/png;base64,${b64}` : null))
  }, [])
  // Envois de monstre : la balle est lancée puis s'ouvre ; le monstre n'est affiché qu'à l'ouverture.
  const [sendP, setSendP] = useState<'idle' | 'run' | 'done'>('idle')
  const [sendF, setSendF] = useState<'idle' | 'run' | 'done'>('idle')
  const [revealP, setRevealP] = useState(false)
  const [revealF, setRevealF] = useState(false)
  const holdP = ui !== null && sendP !== 'done' && !revealP
  const holdF = ui !== null && trainerId !== undefined && sendF !== 'done' && !revealF
  // « Go ! » : dès que notre monstre entre, Red lance sa balle (une seule fois par combat)
  const playerIn = play.shown[0].mon !== null
  const backTimers = useRef<ReturnType<typeof setTimeout>[]>([])
  useEffect(() => {
    if (!playerIn || backTimers.current.length > 0) return
    setBackState('throw')
    // durées des cadres en ms : RECONSTITUTION
    backTimers.current = [
      setTimeout(() => setBackFrame(1), 0),
      setTimeout(() => setBackFrame(2), 140),
      setTimeout(() => setBackFrame(3), 240),
      setTimeout(() => setBackFrame(4), 340),
      setTimeout(() => setBackState('out'), 400),
      setTimeout(() => setBackState('gone'), 1000)
    ]
  }, [playerIn])
  useEffect(() => () => backTimers.current.forEach(clearTimeout), [])
  useEffect(() => {
    if (playerIn && sendP === 'idle' && ui) setSendP('run')
  }, [playerIn, sendP, ui])
  const foeIn = play.shown[1].mon !== null
  useEffect(() => {
    if (foeIn && trainerId !== undefined && sendF === 'idle' && ui) setSendF('run')
  }, [foeIn, trainerId, sendF, ui])
  const [foeSprites, setFoeSprites] = useState<BattleSprites>({ front: null, back: null })
  const [playerSprites, setPlayerSprites] = useState<BattleSprites>({ front: null, back: null })
  const foeAt = monCenter(foeSprites, 1, 0, doubles)
  const playerAt = monCenter(playerSprites, 0, 0, doubles)
  const offFor = (side: 0 | 1, slot: 0 | 1): MonFx | null => (offSlots[side] === slot ? monOff[side] : null)
  const foeOff = offFor(1, 0)
  const playerOff = offFor(0, 0)
  // Étoiles Shiny : une fois à chaque entrée d'un monstre Shiny (nouveau monstre visible de ce côté)
  const [sparkle, setSparkle] = useState<[number, number]>([0, 0])
  const seenMon = useRef<[string | null, string | null]>([null, null])
  const sideVisible: [boolean, boolean] = [
    Boolean(playerMon && playerSprites.back && !holdP),
    Boolean(foeMon && foeSprites.front && !holdF)
  ]
  const sideKey: [string | null, string | null] = [
    sideVisible[0] && playerMon ? `${playerMon.dexNum}|${playerMon.name}` : null,
    sideVisible[1] && foeMon ? `${foeMon.dexNum}|${foeMon.name}` : null
  ]
  const sideShiny = [Boolean(playerMon?.shiny), Boolean(foeMon?.shiny)]
  useEffect(() => {
    for (const side of [0, 1] as const) {
      const k = sideKey[side]
      if (k === seenMon.current[side]) continue
      seenMon.current[side] = k
      if (k && sideShiny[side]) setSparkle((s) => (side === 0 ? [s[0] + 1, s[1]] : [s[0], s[1] + 1]))
    }
  })

  // combat entre joueurs : la vue vient du réseau / du simulateur du proposeur (net/duelService.ts)
  const pvpView = pvp?.view
  useEffect(() => {
    if (pvpView) setView(pvpView)
  }, [pvpView])
  useEffect(() => {
    if (pvp) return
    let alive = true
    const off = window.api.onBattleUpdate((v) => {
      if (alive) setView(v)
    })
    const starting = trainerId !== undefined ? window.api.startTrainerBattle(trainerId, trainerId2) : window.api.startWildBattle(
            group,
            index,
            // seulement des nombres : l'objet reçu peut porter une fonction (resolve), non transmissible par IPC
            forced && { species: forced.species, level: forced.level, item: forced.item, legendary: forced.legendary, noCatch: !!forced.noCatch, firstBattle: !!forced.firstBattle, wally: !!forced.wally }
          )
    starting
      .then((r) => {
        if (alive && r.status === 'error') setError(r.message)
      })
      .catch(() => {
        if (alive) setError(tr("Le combat n'a pas pu démarrer.", 'The battle could not start.'))
      })
    return () => {
      alive = false
      off()
    }
  }, [group, index])

  useEffect(() => {
    let alive = true
    void window.api
      .getMoveAnim()
      .then(async (a) => {
        if (!a || !alive) return
        let engine: AnimEngine | null = null
        try {
          const rom = await window.api.getRomBytes()
          if (rom) engine = AnimEngine.create(rom, a.data)
        } catch {
          engine = null
        }
        if (alive) setAssets({ ...a, engine })
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    let alive = true
    void window.api
      .getBattleUi()
      .then((u) => {
        if (alive) setUi(u)
      })
      .catch(() => undefined)
      .finally(() => {
        if (alive) setUiReady(true)
      })
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    let alive = true
    if (arena) {
      // Arène : décor 3D Blanc 2 neutre pour tout le monde (choix du joueur step 500)
      setBackground(null)
      setBgWide(null)
      void window.api
        .getDsTerrain(TERRAIN.plain)
        .then((s) => {
          if (!alive) return
          if (typeof s === 'string') setDsWhy(s)
          setDsScene(typeof s === 'string' ? null : s)
          if (!s || typeof s === 'string') setStageReady(true)
        })
        .catch((e) => {
          if (!alive) return
          setDsWhy(String(e))
          setStageReady(true)
        })
      return () => {
        alive = false
      }
    }
    void window.api
      .getBattleBackground(group, index, onTallGrass, onWater === true, trainerId, forced?.species, tileBeh)
      .then((b) => {
        if (!alive) return
        setBackground(b.image)
        setBgWide(b.wide ?? null)
        setEntryLayer(b.entry && hasGrassSlide(b.terrain) ? b.entry : null)
        void window.api
          .getDsTerrain(b.terrain)
          .then((s) => {
            if (!alive) return
            setDsScene(typeof s === 'string' ? null : s)
            if (!s || typeof s === 'string') setStageReady(true) // sinon : au premier dessin du décor 3D
          })
          .catch(() => alive && setStageReady(true))
      })
      .catch(() => {
        if (alive) {
          setBackground(null)
          setBgWide(null)
          setStageReady(true)
        }
      })
    return () => {
      alive = false
    }
  }, [group, index, onTallGrass, onWater, tileBeh, arena])

  useEffect(() => {
    const dex = foeMon?.dexNum
    if (!dex) {
      setFoeSprites({ front: null, back: null })
      return
    }
    let alive = true
    void window.api.getBattleSprites(dex, Boolean(foeMon?.shiny)).then((s) => {
      if (alive) setFoeSprites(s)
    })
    return () => {
      alive = false
    }
  }, [foeMon?.dexNum, foeMon?.shiny])

  // dex du joueur local (lu une fois au début) : Ball / point rouge sur le cadre ennemi des combats sauvages
  const [caughtDex, setCaughtDex] = useState<Set<number> | null>(null)
  const isPvp = Boolean(pvp)
  useEffect(() => {
    if (isTrainer || isPvp) return
    let alive = true
    void window.api.getDex().then((d) => {
      if (alive) setCaughtDex(new Set(d.caught))
    })
    return () => {
      alive = false
    }
  }, [isTrainer, isPvp])
  const foeCaught = Boolean(view?.wild && !isTrainer && !isPvp && foeMon?.dexNum && caughtDex?.has(foeMon.dexNum))

  useEffect(() => {
    const dex = playerMon?.dexNum
    if (!dex) {
      setPlayerSprites({ front: null, back: null })
      return
    }
    let alive = true
    void window.api.getBattleSprites(dex, Boolean(playerMon?.shiny)).then((s) => {
      if (alive) setPlayerSprites(s)
    })
    return () => {
      alive = false
    }
  }, [playerMon?.dexNum, playerMon?.shiny])

  useEffect(() => {
    const a = view?.captureAnim
    if (a && a.id !== lastAnimId.current) {
      lastAnimId.current = a.id
      setAnim(a)
    }
  }, [view?.captureAnim])

  // lancer reçu mais pas encore mis dans `anim` (setAnim n'agit qu'au rendu suivant) : déjà occupé,
  // sinon ce rendu-là voit « capturé et rien en cours » et la musique de capture part avant la balle
  const animPending = !!view?.captureAnim && view.captureAnim.id !== lastAnimId.current
  const busy = anim !== null || animPending || play.busy || sendP === 'run' || sendF === 'run' || fig !== null
  const trainerWin = view?.result === 'win' && trainerId !== undefined
  // le dresseur vaincu revient dire sa phrase de défaite ; Entrée passe à la suite
  const gate = trainerWin && !!defeatText && !defeatSeen && !busy
  // victoire : la musique de victoire de la ROM remplace celle du combat (une seule fois, quand le K.O. est fini)
  const wonQuiet = view?.result === 'win' && !busy
  useEffect(() => {
    if (wonQuiet) void audio.victoryMusic(arena ? -1 : trainerRef.current) // Arène : victoire contre un dresseur
  }, [wonQuiet])
  // capture : jingle de la ROM (319) puis musique de capture, comme le jeu
  const caughtQuiet = view?.result === 'caught' && !busy
  useEffect(() => {
    if (caughtQuiet) void audio.caughtMusic()
  }, [caughtQuiet])
  const finished = !busy && !gate && (error !== null || (view !== null && view.result !== null))
  useEffect(() => {
    if (!gate || !trainerPic || picState !== 'gone') return
    setPicState('back0')
    const t = setTimeout(() => setPicState('back'), 40)
    return () => clearTimeout(t)
  }, [gate, trainerPic, picState])
  const closeBattle = useCallback(
    (result: BattleView['result']) => {
      if (result === null) onClose(result)
      else setLeaving((k) => k ?? result)
    },
    [onClose]
  )
  const canPick = !busy && view !== null && !view.waiting && view.result === null

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (gate && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault()
        setDefeatSeen(true)
        return
      }
      if (finished && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault()
        closeBattle(view?.result ?? null)
        return
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [finished, gate, closeBattle, view?.result])

  let lines: string[] = [t.wildStart]
  if (error) lines = [error]
  else if (failText) lines = [failText]
  else if (anim) lines = [t.throwBall(t.balls[anim.ball] ?? t.balls.pokeball)]
  else if (play.busy) lines = [play.text ?? '']
  else if (view) {
    lines = view.log.slice(-3)
    if (canPick && view.learnPrompt) lines = [t.wantsLearn(view.learnPrompt.mon, view.learnPrompt.move), t.whichForget]
    else if (canPick && view.askSwitch) lines = view.askSwitch.picking ? [t.whichMon] : [t.willSendOut(view.askSwitch.trainer, view.askSwitch.next), t.changeMon]
    else if (canPick && view.mustSwitch) lines = [t.whichMon]
    else if (canPick && view.targetPrompt) lines = [t.whichTarget(view.targetPrompt.move)]
    else if (canPick && view.doubles && view.choosing === 1 && view.player2) lines = [t.whatWillDo(view.player2.name)]
    else if (canPick && view.player) lines = [t.whatWillDo(view.player.name)]
    else if (canPick && view.safari) lines = [t.whatWillDo(view.safari.player)] // Parc Safari : le joueur agit lui-même
    if (view.result === 'caught') lines = view.log.slice(-2)
    if (gate && defeatText) lines = [defeatText]
  }

  // marge visible de chaque côté de la scène, en pixels du jeu ; pour les effets : multiple de 8, au plus WIDE_PAD
  const sideRoom = gbaBox && (bgWide || dsScene) && pixelW ? Math.max(0, (((frameW - pixelW) / 2) * SCENE_W) / pixelW) : 0
  const animPad = Math.min(WIDE_PAD, Math.ceil(sideRoom / 8) * 8)
  const wide = animPad > 0
  const edge = Math.min(EDGE_MAX, sideRoom)
  const foeShift = edge > 0 ? edge + EDGE_FOE : 0
  const playerShift = edge > 0 ? edge + EDGE_PLAYER : 0

  return (
    <div
      ref={setFrameEl}
      className={`absolute inset-0 z-30 flex flex-col items-center justify-center overflow-hidden bg-slate-950 ${gbaFill ? "" : "gap-3 p-3"}`}
    >
      {!stageReady && <div className="pointer-events-none absolute inset-0 z-[70] bg-black" />}
      {/* écran large : la bande de fond du décor (et l'herbe d'entrée) continue de chaque côté, accrochée à la scène */}
      <div className={gbaBox ? 'relative' : 'contents'}>
      {gbaBox && (bgWide || dsScene) && pixelW !== null && (
        <div
          className="pointer-events-none absolute top-0"
          style={{
            left: (-WIDE_PAD * pixelW) / SCENE_W,
            width: ((SCENE_W + 2 * WIDE_PAD) * pixelW) / SCENE_W,
            height: (SCENE_H * pixelW) / SCENE_W,
            backgroundImage: dsScene ? undefined : `url(${bgWide})`,
            backgroundRepeat: 'repeat-x',
            backgroundSize: `${(16 * pixelW) / SCENE_W}px ${(SCENE_H * pixelW) / SCENE_W}px`,
            imageRendering: 'pixelated'
          }}
        >
          {dsScene && sideRoom > 0 && (
            <canvas
              ref={dsBgSide}
              className="absolute top-0 h-full bg-black"
              style={{ left: ((WIDE_PAD - Math.ceil(sideRoom)) * pixelW) / SCENE_W, width: ((SCENE_W + 2 * Math.ceil(sideRoom)) * pixelW) / SCENE_W, imageRendering: 'pixelated' }}
            />
          )}
          {dsScene && sideRoom > 0 && (
            <DsTerrain
              ref={terrainSide}
              scene={dsScene}
              fx={terrainFx}
              view={{ sceneW: SCENE_W + 2 * Math.ceil(sideRoom), sceneH: SCENE_H, originX: Math.ceil(sideRoom) }}
              className="absolute top-0 h-full"
              style={{ left: ((WIDE_PAD - Math.ceil(sideRoom)) * pixelW) / SCENE_W, width: ((SCENE_W + 2 * Math.ceil(sideRoom)) * pixelW) / SCENE_W }}
              onFail={dropDs}
            />
          )}
          {entryLayer && !dsScene && <GrassSlide src={entryLayer} sceneW={SCENE_W + 2 * WIDE_PAD} sceneH={SCENE_H} originX={WIDE_PAD} />}
          {animPad > 0 && (
            <canvas
              ref={animSide}
              width={SCENE_W + 2 * animPad}
              height={SCENE_H}
              className="pointer-events-none absolute top-0 h-full"
              style={{
                left: ((WIDE_PAD - animPad) * pixelW) / SCENE_W,
                width: ((SCENE_W + 2 * animPad) * pixelW) / SCENE_W,
                imageRendering: 'pixelated'
              }}
            />
          )}
        </div>
      )}
      <div
        className={gbaBox ? `relative flex flex-col ${wide ? '' : 'overflow-hidden'} ${hudFill || gbaFill ? '' : 'rounded-lg'}` : 'contents'}
        style={gbaBox ? { width: pixelW !== null ? `${pixelW}px` : `min(100%, calc((100vh - 5rem) * ${SCENE_W} / ${SCENE_H + 48}))` } : undefined}
      >
      <div
        className={`relative ${wide ? '' : 'overflow-hidden'} bg-gradient-to-b from-sky-300 via-sky-200 to-emerald-300 ${gbaBox ? '' : 'rounded-lg'}`}
        style={{
          aspectRatio: `${SCENE_W} / ${SCENE_H}`,
          // écran large : monstres et cadres de PV débordent dans les marges, jamais en haut ni en bas
          clipPath: wide ? `inset(0 ${(-animPad / SCENE_W) * 100}%)` : undefined,
          width: gbaBox ? '100%' : pixelW !== null ? `${pixelW}px` : `min(100%, calc((100vh - 14rem) * ${SCENE_W} / ${SCENE_H}))`
        }}
      >
        {/* le décor et les dresseurs qui glissent restent coupés au bord de la scène */}
        <div className="absolute inset-0 overflow-hidden">
        {dsScene && <canvas ref={dsBgBack} className="pointer-events-none absolute left-0 top-0 h-full w-full bg-black" style={{ imageRendering: 'pixelated' }} />}
        {dsScene && <DsTerrain ref={terrainMain} scene={dsScene} fx={terrainFx} onReady={stageShown} view={{ sceneW: SCENE_W, sceneH: SCENE_H, originX: 0 }} className="absolute left-0 top-0 h-full w-full" onFail={dropDs} />}
        {background && !dsScene && (
          <img
            src={background}
            alt=""
            className="absolute left-0 top-0 w-full"
            style={{ imageRendering: 'pixelated' }}
          />
        )}
        {!dsScene && <GbaFieldFx fx={terrainFx} />}
        {/* plus ancienne génération : fond plein écran d'une anim Blanc 2, par-dessus le décor GBA comme ceux de la GBA */}
        {!dsScene && <canvas ref={dsBgBack} className="pointer-events-none absolute left-0 top-0 h-full w-full" style={{ imageRendering: 'pixelated' }} />}
        <canvas ref={animBack} width={SCENE_W} height={SCENE_H} className="pointer-events-none absolute left-0 top-0 h-full w-full" style={{ imageRendering: 'pixelated' }} />
        {entryLayer && !dsScene && <GrassSlide src={entryLayer} sceneW={SCENE_W} sceneH={SCENE_H} />}
        {(trainerPic2 ? [trainerPic, trainerPic2] : [trainerPic]).map((pic, k) => pic && picState !== 'gone' && (
          <img
            key={k}
            src={pic}
            alt=""
            className="absolute"
            style={{
              ...spriteStyle({ x: FOE_BASE.x + (trainerPic2 ? (k === 0 ? -34 : 34) : 0), y: FOE_BASE.y + DEFAULT_FRONT_Y }),
              // entrée : de -240 px à sa place, 2 px par image ; sortie : vers x = 280 en 35 images (ROM), sans fondu
              transition: picState === 'out' ? 'transform 583ms linear' : picState === 'back0' ? 'none' : `transform ${(TRAINER_SLIDE_FRAMES * 1000) / 60}ms linear`,
              transform: picState === 'out' || picState === 'back0' ? 'translateX(165%)' : picState === 'back' || entered ? 'none' : 'translateX(-375%)'
            }}
          />
        ))}
        {playerBack && backState !== 'gone' && (
          <div
            className="absolute"
            style={{
              ...spriteStyle({ x: PLAYER_BASE.x, y: PLAYER_BASE.y + DEFAULT_BACK_Y }),
              aspectRatio: '1 / 1',
              backgroundImage: `url(${playerBack})`,
              backgroundSize: '500% 100%',
              backgroundPosition: `${backFrame * 25}% 0`,
              transition: backState === 'out' ? 'transform 600ms ease-in' : isTrainer ? `transform ${(TRAINER_SLIDE_FRAMES * 1000) / 60}ms linear` : 'transform 600ms ease-out',
              transform: backState === 'out' ? 'translateX(-260%)' : entered ? 'none' : isTrainer ? 'translateX(375%)' : 'translateX(260%)'
            }}
          />
        )}
        {partnerBack && hasPartner && backState !== 'gone' && (
          <div
            className="absolute"
            style={{
              ...spriteStyle({ x: DOUBLE_POS.player[1].x, y: DOUBLE_POS.player[1].y + DEFAULT_BACK_Y }),
              aspectRatio: '1 / 1',
              backgroundImage: `url(${partnerBack})`,
              backgroundSize: '500% 100%',
              backgroundPosition: `${backFrame * 25}% 0`,
              transition: backState === 'out' ? 'transform 600ms ease-in' : `transform ${(TRAINER_SLIDE_FRAMES * 1000) / 60}ms linear`,
              transform: backState === 'out' ? 'translateX(-260%)' : entered ? 'none' : 'translateX(375%)'
            }}
          />
        )}
        {isTrainer && slid && view?.tray && ui?.tray && ui.trayBalls && (
          <>
            <PartyTray side="foe" balls={view.tray.foe} tray={ui.tray} trayBalls={ui.trayBalls} leaving={picState !== 'in'} sceneW={SCENE_W} sceneH={SCENE_H} />
            <PartyTray side="player" balls={view.tray.player} tray={ui.tray} trayBalls={ui.trayBalls} leaving={backState !== 'in'} sceneW={SCENE_W} sceneH={SCENE_H} />
          </>
        )}
        </div>
        {doubles && (
          <SecondMon side={1} mon={foeMon2} shown={play.shown[posOf(1, 1)]} sprites={foeSprites2} off={offFor(1, 1)} sceneW={SCENE_W} sceneH={SCENE_H} />
        )}
        {foeMon && foeSprites.front && anim === null && !holdF && !play.shown[1].hidden && view?.result !== 'caught' && (
          <MonPicture
            ref={foeImg}
            sprites={foeSprites}
            side={1}
            doubles={doubles}
            mon={foeMon}
            override={foeOff?.src}
            colors={foeOff?.colors}
            style={{
              ...spriteStyle({ x: foeAt.x + (foeOff?.x ?? 0), y: foeAt.y + (foeOff?.y ?? 0) }, picSize(foeSprites, 1, 0, doubles)),
              ...recallStyle(recallFx[1]),
              ...(foeOff ? fxStyle(foeOff) : {})
            }}
          />
        )}
        {playerMon && playerSprites.back && !holdP && !play.shown[0].hidden && (
          <MonPicture
            ref={playerImg}
            sprites={playerSprites}
            side={0}
            doubles={doubles}
            mon={playerMon}
            override={playerOff?.src}
            colors={playerOff?.colors}
            style={{
              ...spriteStyle({ x: playerAt.x + (playerOff?.x ?? 0), y: playerAt.y + (playerOff?.y ?? 0) }, picSize(playerSprites, 0, 0, doubles)),
              ...recallStyle(recallFx[0]),
              ...(playerOff ? fxStyle(playerOff) : {})
            }}
          />
        )}
        {doubles && (
          <SecondMon side={0} mon={playerMon2} shown={play.shown[posOf(0, 1)]} sprites={playerSprites2} off={offFor(0, 1)} sceneW={SCENE_W} sceneH={SCENE_H} />
        )}
        {arena && dsWhy && !dsScene && (
          <p className="absolute bottom-1 left-1 max-w-[90%] rounded bg-black/70 px-2 py-0.5 text-[10px] text-amber-200">
            {tr('Décor 3D absent : ', '3D field missing: ')}
            {dsWhy}
          </p>
        )}
        {!ui && view?.foe && (
          <p className="absolute left-2 top-2 rounded bg-slate-100 px-2 py-1 text-sm font-bold text-slate-800">
            {view.foe.name} Nv{view.foe.level} · PV {view.foe.hp}/{view.foe.maxHp}
          </p>
        )}
        {!ui && view?.player && (
          <p className="absolute bottom-2 right-2 rounded bg-slate-100 px-2 py-1 text-sm font-bold text-slate-800">
            {view.player.name} Nv{view.player.level} · PV {view.player.hp}/{view.player.maxHp}
          </p>
        )}
        {moveAnim && assets && (
          <MoveAnimation
            key={moveAnim.id + ':' + moveAnim.attacker}
            assets={assets}
            moveId={moveAnim.id}
            attacker={moveAnim.attacker}
            target={moveAnim.target}
            animArg={moveAnim.animArg}
            statusAnim={moveAnim.status}
            center={(side) =>
              moveAnim.slots[side] === 1
                ? doubleCenter(side, 1, side === 1 ? foeSprites2 : playerSprites2)
                : side === 1
                  ? foeAt
                  : playerAt
            }
            sceneW={SCENE_W}
            sceneH={SCENE_H}
            species={[
              (moveAnim.slots[0] === 1 ? playerMon2 : playerMon)?.dexNum ?? null,
              (moveAnim.slots[1] === 1 ? foeMon2 : foeMon)?.dexNum ?? null
            ]}
            monSrc={[
              (moveAnim.slots[0] === 1 ? playerSprites2 : playerSprites).back ?? null,
              (moveAnim.slots[1] === 1 ? foeSprites2 : foeSprites).front ?? null
            ]}
            monSize={[
              moveAnim.slots[0] === 1 ? picSize(playerSprites2, 0, 1, doubles) : picSize(playerSprites, 0, 0, doubles),
              moveAnim.slots[1] === 1 ? picSize(foeSprites2, 1, 1, doubles) : picSize(foeSprites, 1, 0, doubles)
            ]}
            back={animBack}
            side={animSide}
            onMons={(o) => setMonOff([clampOff(o[0]), clampOff(o[1])])}
            onDone={() => {
              moveAnim.resolve()
              setMoveAnim(null)
              setMonOff([{ x: 0, y: 0 }, { x: 0, y: 0 }])
            }}
          />
        )}
        {dsAnim && (
          <DsMoveAnim
            key={dsAnim.bundle.move + ':' + dsAnim.bundle.battle.attacker}
            bundle={dsAnim.bundle}
            view={{ sceneW: SCENE_W + 2 * animPad, sceneH: SCENE_H, originX: animPad }}
            style={{ left: `${(-animPad / SCENE_W) * 100}%`, width: `${((SCENE_W + 2 * animPad) / SCENE_W) * 100}%` }}
            sounds={dsAnim.sounds}
            bgBack={dsBgBack}
            bgSide={dsBgSide}
            sidePad={Math.ceil(sideRoom)}
            onTerrain={setTerrainFx}
            camera={dsScene !== null} // décor 3D présent = mode « Blanc 2 uniquement » : caméra de Blanc 2
            remap={remapRef.current ?? undefined}
            onFrame={onDsFrame}
            cry={(pos) => {
              const side = (pos & 1) as 0 | 1
              const second = doubles && pos >= 4
              const mon = side === 0 ? (second ? playerMon2 : playerMon) : second ? foeMon2 : foeMon
              if (mon?.dexNum) void audio.playCry(mon.dexNum, { pan: side === 0 ? -0.75 : 0.75 })
            }}
            onDone={() => {
              dsAnim.resolve()
              setDsAnim(null)
            }}
          />
        )}
        {assets?.data.shiny &&
          ([0, 1] as const).map(
            (side) =>
              sparkle[side] > 0 &&
              sideVisible[side] && (
                <ShinySparkles
                  key={`shiny-${side}-${sparkle[side]}`}
                  shiny={assets.data.shiny!}
                  gfx={assets.gfx}
                  side={side}
                  center={
                    side === 1
                      ? foeAt
                      : playerAt
                  }
                  sceneW={SCENE_W}
                  sceneH={SCENE_H}
                  onDone={() => undefined}
                />
              )
          )}
        {anim && ui && (
          <CaptureAnimation
            key={anim.id}
            ball={anim.ball}
            shakes={anim.shakes}
            caught={anim.caught}
            ui={ui}
            foeSrc={foeSprites.front}
            foeSize={picSize(foeSprites, 1, 0, doubles)}
            geometry={{
              from: { x: 28, y: 66 },
              target: foeAt,
              groundY: Math.max(FOE_PLATFORM_Y, foeAt.y + 6)
            }}
            sceneW={SCENE_W}
            sceneH={SCENE_H}
            onDone={() => {
              if (!anim.caught && anim.failText) setFailText(anim.failText)
              setAnim(null)
            }}
          />
        )}
        {ui && sendP === 'run' && (
          <SendOutAnimation
            key="send-player"
            ui={ui}
            geometry={{
              from: { x: PLAYER_BASE.x + 22, y: PLAYER_BASE.y - 2 },
              to: playerAt,
              delayFrames: 20,
              arc: 26
            }}
            sceneW={SCENE_W}
            sceneH={SCENE_H}
            onReveal={() => setRevealP(true)}
            onDone={() => setSendP('done')}
          />
        )}
        {ui && sendF === 'run' && (
          <SendOutAnimation
            key="send-foe"
            ui={ui}
            geometry={{
              from: { x: FOE_BASE.x - 8, y: FOE_BASE.y + 6 },
              to: foeAt,
              delayFrames: 4,
              arc: 14
            }}
            sceneW={SCENE_W}
            sceneH={SCENE_H}
            onReveal={() => setRevealF(true)}
            onDone={() => setSendF('done')}
          />
        )}
        {fig && (fig.side === 0 ? playerBack : trainerPic) && (
          <TrainerFigure
            key={'fig-' + fig.id}
            kind={fig.side === 0 ? 'player' : 'foe'}
            image={(fig.side === 0 ? playerBack : trainerPic) as string}
            place={spriteStyle(
              fig.side === 0
                ? { x: PLAYER_BASE.x, y: PLAYER_BASE.y + DEFAULT_BACK_Y }
                : { x: FOE_BASE.x, y: FOE_BASE.y + DEFAULT_FRONT_Y }
            )}
            onThrow={() => setSendNew((s) => (s && s.id === fig.id ? { ...s, phase: 'ball' } : s))}
            onDone={() => setFig(null)}
          />
        )}
        {ui && recall && (
          <RecallAnimation
            key={'recall-' + recall.id}
            ui={ui}
            geometry={
              recall.side === 0
                ? { from: { x: 24, y: 72 }, to: playerAt, delayFrames: 4 }
                : { from: { x: 226, y: 22 }, to: foeAt, delayFrames: 4 }
            }
            sceneW={SCENE_W}
            sceneH={SCENE_H}
            onMon={(m) => setRecallFx((p) => (recall.side === 0 ? [m, p[1]] : [p[0], m]))}
            onDone={() => {
              recall.resolve()
              setRecall(null)
            }}
          />
        )}
        {ui && sendNew && sendNew.phase === 'ball' && (
          <SendOutAnimation
            key={'send-' + sendNew.id}
            ui={ui}
            geometry={
              sendNew.side === 0
                ? {
                    from: fig?.id === sendNew.id ? { x: PLAYER_BASE.x + 22, y: PLAYER_BASE.y - 2 } : { x: 24, y: 72 },
                    to: playerAt,
                    delayFrames: fig?.id === sendNew.id ? 4 : 10,
                    arc: 26
                  }
                : {
                    from: fig?.id === sendNew.id ? { x: FOE_BASE.x - 8, y: FOE_BASE.y + 6 } : { x: 226, y: 22 },
                    to: foeAt,
                    delayFrames: fig?.id === sendNew.id ? 4 : 10,
                    arc: 14
                  }
            }
            sceneW={SCENE_W}
            sceneH={SCENE_H}
            onReveal={sendNew.reveal}
            onDone={() => {
              sendNew.resolve()
              setSendNew(null)
            }}
          />
        )}
        {ui && doubles && (
          <DoubleHud
            mons={[playerMon, foeMon, playerMon2, foeMon2]}
            shown={play.shown}
            hold={[holdP, holdF]}
            ui={ui}
            modernHud={modernHud}
            hudScale={hudScale}
            edge={edge}
            sceneW={SCENE_W}
            sceneH={SCENE_H}
          />
        )}
        {ui && !doubles && foeMon && !holdF && !play.shown[1].hidden && !play.shown[1].boxHidden && (
          <div className="absolute" style={modernHud ? boxStyle(shiftX(MODERN_FOE, -foeShift), MODERN_W * hudScale) : boxStyle(shiftX(FOE_BOX, -foeShift))}>
            {modernHud ? <ModernHealthBox mon={foeMon} side="foe" caught={foeCaught} /> : <HealthBox mon={foeMon} side="foe" ui={ui} caught={foeCaught} />}
          </div>
        )}
        {ui && !doubles && playerMon && !holdP && !play.shown[0].hidden && !play.shown[0].boxHidden && (
          <div className="absolute" style={
              modernHud
                ? {
                    right: `${((SCENE_W - MODERN_PLAYER.right - playerShift) / SCENE_W) * 100}%`,
                    bottom: `${((SCENE_H - MODERN_PLAYER.bottom) / SCENE_H) * 100}%`,
                    width: `${((MODERN_W * hudScale) / SCENE_W) * 100}%`
                  }
                : boxStyle(shiftX(PLAYER_BOX, playerShift))
            }>
            {modernHud ? <ModernHealthBox mon={playerMon} side="player" /> : <HealthBox mon={playerMon} side="player" ui={ui} />}
          </div>
        )}
      </div>
      {strip && (
        // cadres HUD : cette case garde la place (la scène ne bouge pas), la vraie bande est dessinée plus bas
        <div ref={hudFill ? setStripSpacer : undefined} className="relative w-full" style={{ aspectRatio: `${SCENE_W} / ${strip === 'modern' ? 36 : 48}` }}>
          {!hudFill && (
            <>
              {strip === 'gba' && ui?.fontNormal ? (
                <GbaTextbox ui={ui} layout={0} lines={wrapGameText(ui.fontNormal, lines.join(' '), 208).slice(-2)} />
              ) : (
                <ModernTextbox layout={0} lines={lines} />
              )}
              <div ref={setGbaSlot} className="absolute inset-0 empty:pointer-events-none" />
            </>
          )}
        </div>
      )}
      </div>
      </div>
      {/* cadres HUD : la bande de texte et le menu vont d'un bord à l'autre de la fenêtre et jusqu'en bas */}
      {hudFill && stripTop !== null && (
        <div className="absolute inset-x-0 bottom-0" style={{ top: stripTop }}>
          <ModernTextbox layout={0} lines={lines} />
          <div ref={setGbaSlot} className="absolute inset-0 empty:pointer-events-none" />
        </div>
      )}
      {leaving && <ExitFade kind={leaving} onDone={() => onClose(view?.result ?? null)} />}
      <div className={hudFill || gbaFill ? 'absolute bottom-4 left-1/2 z-10 w-full max-w-3xl -translate-x-1/2' : 'mx-auto w-full max-w-3xl'}>
        {!gbaBox && !stripPending && <DialogFrame text={lines.join('\n')} waiting={false} />}
        {canPick && view?.targetPrompt && (
          <TargetMenu prompt={view.targetPrompt} onPick={(index) => (pvp ? pvp.act({ type: 'target', index }) : void window.api.battleAct({ type: 'target', index }))} />
        )}
        {canPick && view && !view.targetPrompt && !stripPending && (!gbaBox || gbaSlot) && (
          // en double, le menu repart de zéro pour chaque monstre qui choisit
          <BattleMenu key={view.choosing ?? 0} view={view} onAct={(a) => (pvp ? pvp.act(a) : void window.api.battleAct(a))} gbaSlot={gbaBox ? gbaSlot : null} ui={ui} menus={menus} screenSlot={frameEl} />
        )}
        {(finished || gate) && !leaving && (
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur()
              if (gate) setDefeatSeen(true)
              else closeBattle(view?.result ?? null)
            }}
            className="mt-3 w-full rounded-xl border-2 border-[var(--accent)] bg-slate-800 px-3 py-2 text-sm font-semibold text-slate-100 hover:bg-slate-700"
          >
            {gate ? tr('Suite (Entrée)', 'Next (Enter)') : tr('Continuer (Entrée)', 'Continue (Enter)')}
          </button>
        )}
      </div>
    </div>
  )
}
// Plus ancienne génération : décor GBA caché (noir) ou teinté par une animation Blanc 2 (commandes 42 et 43).
function GbaFieldFx({ fx }: { fx: TerrainFx | null }): React.JSX.Element | null {
  if (!fx || (!fx.hideField && !fx.fieldFade)) return null
  const c = fx.fieldFade?.color ?? 0
  const ch = (shift: number): number => Math.round((((c >> shift) & 31) * 255) / 31)
  return (
    <div
      className="pointer-events-none absolute inset-0"
      style={fx.hideField ? { background: '#000' } : { background: `rgb(${ch(0)} ${ch(5)} ${ch(10)})`, opacity: fx.fieldFade!.evy / 16 }}
    />
  )
}
