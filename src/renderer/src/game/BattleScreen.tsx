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
import UnysCaptureAnimation from './unysCapture'
import { inUnys } from './unysTalk'
import HealthBox from './HealthBox'
import ModernHealthBox from './ModernHealthBox'
import GbaTextbox from './GbaTextbox'
import DsBattleBand from './DsBattleBand'
import DsHealthLayer from './DsHealthLayer'
import { dockOver } from '@shared/dsDock'
import DsLevelUpLayer from './DsLevelUpLayer'
import type { LevelStats } from '@shared/levelStats'
import { useDsSkin } from './dsSkin'
import { useBandSkins, useBandUi, useFrameRegion } from './framePack'
import { useUnysKit } from './unysKit'
import UnysMultiField from './unysMultiField'
import UnysTrioThrow, { trioSpot } from './unysTrioThrow'
import { UnysHealthLayer, UnysLevelUp, UnysMessage, UnysTargets } from './unysBattleView'
import ModernTextbox from './ModernTextbox'
import { wrapGameText } from './gameText'
import { useIntegerWidth, useWidth } from './useIntegerWidth'
import { getDisplay, subscribeDisplay } from '../settings/displayStore'
import SendOutAnimation from './SendOutAnimation'
import ShinySparkles from './ShinySparkles'
import GrassSlide from './GrassSlide'
import DsTerrain from './DsTerrain'
import { dsShapeCam } from '@shared/dsStage'
import { unysShapeScene } from './unysShapeScene'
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
import { isBackKey } from './controls'
import { isConfirmKey } from './menuNav'
import { DoubleHud, SecondMon, TargetMenu, doubleCenter, useMonSprites } from './DoubleField'
import { posOf } from './useBattlePlayback'
import { useGen4Anims, type G4Actor, type G4Live } from './useGen4Anims'
import { useBall3d } from './battle3d/useBall3d'
import { useBattle3d } from './battle3d/useBattle3d'
import BattlePlein from './battle3d/BattlePlein'
import { lookOf, spotsOf } from './battle3d/spots'
import { G4_VANISHING } from '@shared/gen4Common'
import { G4_THROW_STEP, type G4Thrower } from '@shared/gen4Effect/ball'
import { Gen4Ground, Gen4Sky, Gen4Trainer, useGen4Scene } from './Gen4BattleField'
import type { G4Enter } from './Gen4Mon'
import { G4_BAND_H, G4_BG, G4_CELL_MS, G4_OPEN_FRAMES, G4_SCENE, G4_SLIDE_FRAMES, G4_SLIDE_PX, G4_TICK_MS, G4_TRAINER_FRAMES, g4Place, type G4SceneQuery } from '@shared/gen4Scene'
import { getMapRegion, getPlayRegion } from './neighbors'
import { isGen4Style } from '@shared/battleStyle'
import { useGbaStyleSe, useScreenStyle, type ScreenStyle } from './battleStyleLook'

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
// (À Sinnoh, scène de la DS : 256x152, voir Gen4BattleField.)
const GBA_W = 240
const GBA_H = 112
const GBA_STRIP_H = 48 // bande de texte : 30 % de l'écran, dans tous les styles et toutes les régions (choix du joueur)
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
const PLAYER_BOX_G4 = { x: 126, y: 108 } // cadre GBA emprunté posé sur la scène DS (256x152)
// Cadre moderne : mêmes emplacements que les cadres du jeu.
const DOUBLE_HUD = 0.7
const DOUBLE_BOTTOM = 112
const MODERN_W = 95 // largeur du cadre moderne (taille 100 %), en pixels de la console
const MODERN_FOE = { x: 14, y: 12 } // coin haut-gauche (le cadre grandit vers la droite et le bas)
const MODERN_PLAYER = { right: 228, bottom: 108 } // coin bas-droit (le cadre grandit vers la gauche et le haut)

function boxStyleIn(p: { x: number; y: number }, w: number, sw: number, sh: number): React.CSSProperties {
  return { left: `${(p.x / sw) * 100}%`, top: `${(p.y / sh) * 100}%`, width: `${(w / sw) * 100}%` }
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

function spriteStyleIn(center: { x: number; y: number }, size: number, sw: number, sh: number): React.CSSProperties {
  return {
    left: `${((center.x - size / 2) / sw) * 100}%`,
    top: `${((center.y - size / 2) / sh) * 100}%`,
    width: `${(size / sw) * 100}%`,
    imageRendering: 'pixelated'
  }
}

// Pendant le rappel : le sprite blanchit et rétrécit vers sa balle.
function recallStyle(m: { scale: number; white: number } | null): React.CSSProperties {
  return m ? { transform: `scale(${m.scale})`, filter: `brightness(${1 + m.white * 3})`, transformOrigin: 'center' } : {}
}

const BACK_LEAVE = { ticks: 39 } // DS : notre dresseur sort en marchant pendant qu'il lance ; plus loin que sur la console, la fenêtre est plus large
const FLEE_READ_MS = 1200 // temps de lecture de « Tu prends la fuite ! »
const DEMO_READ_MS = 2000 // capture guidée : temps de lecture de « attrapé ! » avant le retour à la carte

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

// Le style des combats (réglage « Combats ») est connu avant que l'écran ne démarre.
/** 3D : le temps que la créature sauvage apparaisse, avant son message */
const ENTRY_3D_MS = 450

export default function BattleScreen(props: Props) {
  const found = useScreenStyle(!!props.pvp, !!props.arena)
  if (!found) return <div className="absolute inset-0 z-30 bg-black" />
  return <BattleStage {...props} look={found.style} />
}

function BattleStage({ group, index, onTallGrass, onWater, tileBeh, trainerId, trainerId2, defeatText, forced, onClose, pvp, arena, look }: Props & { look: ScreenStyle }) {
  const t = UI_MSG[useSyncExternalStore(subscribeLang, getLang)] // langue des messages (réglage Texte)
  const modernHud = useSyncExternalStore(subscribeDisplay, () => getDisplay().modernHud)
  const [view, setView] = useState<BattleView | null>(null)
  // Blanc 2, combats à trois : leurs monstres sont dessinés par UnysMultiField (six places)
  const multi: 'triple' | 'rotation' | null = view?.triple ? 'triple' : view?.rotation ? 'rotation' : null
  const multiRef = useRef(multi)
  multiRef.current = multi
  const doubles = !!view?.doubles && !multi
  // Sinnoh : décor, plateformes, dresseurs et places de la DS, lus dans la ROM Platine (une fois, à la première vue)
  const sinnoh = !arena && !pvp && getMapRegion() === 'sinnoh'
  // style d'un autre jeu (undefined = l'affichage habituel) ; à trois et au Parc Safari, toujours l'habituel
  const style = view?.triple || view?.rotation || view?.safari ? undefined : look
  const styleRef = useRef(style)
  styleRef.current = style
  const g4Style = !arena && (style ? isGen4Style(style) : sinnoh) // scène de Platine ou HeartGold
  const g4Trainers = g4Style && (!style || style === getPlayRegion()) // ses dresseurs et son héros : seulement chez eux
  const unysBall = style ? style === 'unys' : inUnys() // capture de Blanc 2
  const [g4Query, setG4Query] = useState<G4SceneQuery | null>(null)
  useEffect(() => {
    if (!g4Style || !view || g4Query) return
    setG4Query({ group, index, tile: tileBeh, grass: onTallGrass, water: onWater === true, trainerId, trainerId2, species: view.foe?.dexNum, partner: view.partner === true, demo: forced?.wally, style })
  }, [g4Style, view, g4Query])
  const g4 = useGen4Scene(g4Style, g4Query)
  const gen4 = g4Style && g4 !== null
  const otherG4 = !!style && g4Style && g4 !== null // scène DS d'un autre style, attendue ou prête
  const gen4Ref = useRef(gen4)
  gen4Ref.current = gen4
  const SCENE_W = gen4 ? G4_SCENE.w : GBA_W
  const SCENE_H = gen4 ? G4_SCENE.h : GBA_H
  const STRIP_H = gen4 ? G4_BAND_H : GBA_STRIP_H
  const boxStyle = (p: { x: number; y: number }, w = 128): React.CSSProperties => boxStyleIn(p, w, SCENE_W, SCENE_H)
  const spriteStyle = (c: { x: number; y: number }, size = SPRITE): React.CSSProperties => spriteStyleIn(c, size, SCENE_W, SCENE_H)
  const FOE_BASE = gen4 ? g4Place(1, 0, doubles) : doubles ? DOUBLE_POS.foe[0] : SINGLE_POS.foe
  const PLAYER_BASE = gen4 ? g4Place(0, 0, doubles) : doubles ? DOUBLE_POS.player[0] : SINGLE_POS.player
  // départs des Balls sans dresseur à l'écran [joueur, adversaire]
  const BALL_FROM = gen4 ? [{ x: 30, y: 100 }, { x: 242, y: 30 }] : [{ x: 24, y: 72 }, { x: 226, y: 22 }]
  const modernPlayer = gen4 ? { right: 248, bottom: 146 } : MODERN_PLAYER
  const [error, setError] = useState<string | null>(null)
  const [background, setBackground] = useState<string | null>(null)
  const [bgWide, setBgWide] = useState<string | null>(null) // bande de fond du décor, répétée : prolonge la scène sur les côtés
  const [dsScene, setDsScene] = useState<DsBattleScene | null>(null) // décor 3D de Blanc 2 (mode « Blanc 2 uniquement »)
  // Lancement : écran noir (fin de la transition) tant que le décor n'est pas prêt — décor 3D compris, jusqu'à son
  // premier dessin ; l'intro (glissades, messages) ne démarre qu'ensuite. Au plus 2,5 s d'attente.
  const [ready2d, setStageReady] = useState(false)
  const stageShown = useCallback(() => setStageReady(true), [])
  useEffect(() => {
    const t = setTimeout(stageShown, 2500)
    return () => clearTimeout(t)
  }, [stageShown])
  // « Ultra-Soleil uniquement » : la scène 3D remplace décor, monstres et animations d'attaque
  const three = useBattle3d({ group, index, onTallGrass, onWater, tileBeh, trainerId, species: forced?.species, duel: !!arena || !!pvp, unsupported: !!(view?.triple || view?.rotation || view?.safari) })
  const threeRef = useRef(three)
  threeRef.current = three
  const on3d = three.on
  const on3dRef = useRef(on3d)
  on3dRef.current = on3d
  const stageReady = on3d ? three.ready || error !== null : ready2d && !three.pending
  const [captured3d, setCaptured3d] = useState<number | null>(null) // taille de l'adversaire 3D pendant une capture
  const forms3d = useRef<Parameters<typeof spotsOf>[0]['forms']>({}) // Morphing : forme prise, par place
  const sceneEl = useRef<HTMLDivElement>(null)
  const [dsWhy, setDsWhy] = useState<string | null>(null) // Arène : pourquoi le décor 3D manque (WebGL, ROM)
  const dropDs = useCallback((why?: string) => {
    if (why) setDsWhy(why)
    setDsScene(null)
    setStageReady(true)
  }, [])
  const dsSceneRef = useRef(dsScene)
  dsSceneRef.current = dsScene
  const shapedScene = useMemo(() => dsScene && unysShapeScene(dsScene, multi), [dsScene, multi]) // sols du triple et du rotatif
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
  const [ownUi, setUi] = useState<BattleUi | null>(null)
  const ui = useBandUi(ownUi) // boîtes du pack de cadres choisi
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
  const screenDs = useDsSkin() // habillage DS du jeu joué : écrans Équipe, Sac et apprentissage
  const screenUnys = useUnysKit()
  // bande, cadres de PV et tableau de niveau : ceux du pack choisi, sinon les mêmes
  const { ds, unys, pack } = useBandSkins(screenDs, screenUnys)
  const frameRegion = useFrameRegion()
  // 3D et cadres HUD : plein écran, sans bande du bas (les autres cadres gardent leur mise en page)
  const plein = on3d && modernHud && !ds && !unys
  const strip: 'gba' | 'modern' | null = modernHud ? 'modern' : ds || unys || (ui?.textbox && ui.fontNormal) ? 'gba' : null
  const gbaBox = strip !== null
  const gbaFill = strip === 'gba' // cadre GBA : scène + boîte agrandies jusqu'à remplir la hauteur, proportions gardées (choix du joueur)
  // premières images : en ROM, la boîte n'est pas encore lue ; en HUD/ROM, la case du menu n'est pas encore posée.
  // Sans ça le menu et le message s'affichaient un instant en grand sous la scène (bandeau qui saute)
  const stripPending = !modernHud && (!uiReady || ds === undefined)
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
  const fill = gbaBox || gen4 // scène + bande remplissent la hauteur : la bande garde la même part de l'écran
  const fitW = useIntegerWidth(frameEl, SCENE_W, SCENE_H + (strip ? STRIP_H : 0), 24, gbaBox ? 80 : 224, fill)
  // Sinnoh : presque un nombre entier de points par pixel = exactement ce nombre, comme l'habillage DS
  const dots = fitW !== null && gen4 ? (fitW * window.devicePixelRatio) / G4_SCENE.w : 0
  const pixelW = dots >= 1 && (dots + 0.03) % 1 < 0.18 ? (Math.floor(dots + 0.03) * G4_SCENE.w) / window.devicePixelRatio : fitW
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
  // Sinnoh : les animations viennent toutes de la ROM Platine (useGen4Anims)
  const g4Live = useRef<G4Live>({ scene: null, actors: [], doubles: false })
  const g4fx = useGen4Anims(g4Live)
  const gbaSe = useGbaStyleSe(style)
  const g4fxRef = useRef(g4fx)
  g4fxRef.current = g4fx
  const charging = useRef(new Set<number>()) // places entre les deux temps d'une attaque
  const [vanished, setVanished] = useState<Record<number, number>>({}) // place -> numéro du monstre parti (Vol, Tunnel...)
  const [unmasked, setUnmasked] = useState<number | null>(null) // place dont la créature sort de derrière son leurre
  const playMove = useCallback((ev: BattleEvent, extra?: ExtraAnim): Promise<void> | null => {
    if (threeRef.current.on) {
      const taken = ev.becomes && !extra && lookOf({ ...ev.becomes })
      const pos = posOf(ev.side, ev.slot ?? 0)
      if (taken) forms3d.current[pos] = { name: shownRef.current[pos]?.mon?.name ?? '', look: taken }
      if (!extra) {
        // Vol, Tunnel... : le {#Mon} est parti entre les deux temps, revient quand il frappe (sa place agit de nouveau)
        setVanished(({ [pos]: _, ...rest }) => rest)
        const dex = ev.charge && G4_VANISHING.has(ev.moveNum ?? 0) ? shownRef.current[pos]?.mon?.dexNum : undefined
        if (dex) {
          setVanished((v) => ({ ...v, [pos]: dex }))
          return new Promise<void>((resolve) => setTimeout(resolve, 600))
        }
      }
      return threeRef.current.event(ev, extra)
    }
    if (ev.charge && ev.failed && !gen4Ref.current) return null
    if (gen4Ref.current) {
      if (extra) return g4fxRef.current.play(ev, extra) ?? (extra.heal ? g4fxRef.current.effect('restoreHp', ev.side + (ev.slot ? 2 : 0)) : null)
      const pos = ev.side + (doublesRef.current && ev.slot ? 2 : 0)
      const form = ev.becomes
      if (form) // Morphing : l'animation montre la forme prise, lue avant de jouer
        return window.api
          .getBattleSprites(form.dexNum, form.shiny, { ...form.look, female: form.look?.female ?? form.gender === 'F', scene: true, style: styleRef.current })
          .then((s) => g4fxRef.current.play(ev, undefined, 0, (ev.side ? s.gen4?.front : s.gen4?.back)?.frames[0]) ?? undefined)
      const turn = charging.current.delete(pos) && !ev.charge ? 1 : 0
      setVanished(({ [pos]: _, ...rest }) => rest)
      if (g4Live.current.actors[pos]?.doll) setUnmasked(pos)
      const played = g4fxRef.current.play(ev, undefined, turn)?.finally(() => setUnmasked(null)) ?? null
      if (!played) setUnmasked(null)
      if (!ev.charge) return played
      charging.current.add(pos)
      const dex = g4Live.current.actors[pos]?.dex
      return (played ?? Promise.resolve()).then(() => {
        if (dex && G4_VANISHING.has(ev.moveNum ?? 0)) setVanished((v) => ({ ...v, [pos]: dex }))
      })
    }
    if (extra?.heal) return null
    const slots: [0 | 1, 0 | 1] = [0, 0]
    const trio = multiRef.current // à trois : animations DS seulement, sans repli GBA (places 2 à 7)
    if (!trio) slots[ev.side] = (ev.slot ?? 0) as 0 | 1
    const dbl = doublesRef.current || !!trio
    const placeOf = (side: 0 | 1): 0 | 1 => (trio && side === ev.side ? ((ev.slot ?? 0) as 0 | 1) : slots[side])
    // animation DS (attaque ou effet général) ; gbaId : animation GBA de repli et sons empruntés
    const playDs = (move: number, defender: number, gbaId: number, gbaPlay: (resolve: () => void) => void): Promise<void> | null => {
      const attacker = dsPos(ev.side, placeOf(ev.side), dbl)
      const last = lastDsRef.current
      lastDsRef.current = { n: move, pos: attacker }
      if ((move === DS_FX.statUp || move === DS_FX.statDown) && last?.n === move && last.pos === attacker) return Promise.resolve()
      remapRef.current = dsSceneRef.current || trio ? null : gbaRemap(dbl, gen4Ref.current)
      const present = trio ? [2, 3, 4, 5, 6, 7] : dbl ? [2, 3, 4, 5] : [0, 1]
      const req = { move, attacker, defender, present, doubles: dbl, shape: trio ?? undefined, critical: ev.crit, style: trio ? undefined : styleRef.current }
      return new Promise<void>((resolve) => {
        const fallback = (): void => (trio ? resolve() : gbaPlay(resolve))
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
        const seeder = ev.targetSide !== undefined && extra.ds === DS_FX.leechSeed ? dsPos(ev.targetSide, (ev.targetSlot ?? 0) as 0 | 1, dbl) : NO_DS_POS
        return playDs(extra.ds, seeder, extra.id, gbaPlay)
      }
      if (!gbaOk || trio) return null
      return new Promise<void>(gbaPlay)
    }
    const id = ev.moveNum ? borrowedAnim(ev.moveNum) : 0 // attaque récente : animation d'une attaque proche de la GBA
    const gba = !trio && id > 0 && canPlayMove(assetsRef.current, id)
    const target = ev.targetSide ?? (ev.side === 0 ? 1 : 0)
    const targetPlace = (ev.targetSlot ?? 0) as 0 | 1
    if (target !== ev.side && !trio) slots[target] = targetPlace
    // Blanc 2 uniquement : toutes les attaques ; plus ancienne génération : 355-559 (décor GBA, caméra fixe)
    if (ev.moveNum && (dsSceneRef.current || trio || dsAnimInOldest(ev.moveNum))) {
      const defender = dsPos(target, target === ev.side ? ((ev.targetSlot ?? ev.slot ?? 0) as 0 | 1) : targetPlace, dbl)
      return playDs(ev.moveNum, defender, id, (resolve) => (gba ? setMoveAnim({ id, attacker: ev.side, target, slots, resolve }) : resolve()))
    }
    if (!gba) return null
    return new Promise<void>((resolve) => setMoveAnim({ id, attacker: ev.side, target, slots, resolve }))
  }, [])
  // Changements de monstre en cours de combat : rappel dans la balle, puis nouveau lancer de balle.
  const [recall, setRecall] = useState<{ id: number; side: 0 | 1; slot: 0 | 1; resolve: () => void } | null>(null)
  const [sendNew, setSendNew] = useState<{ id: number; side: 0 | 1; slot: 0 | 1 | 2; reveal: () => void; resolve: () => void; phase: 'fig' | 'ball' } | null>(null)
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
  const [levelUp, setLevelUp] = useState<{ stats: LevelStats; done: () => void } | null>(null) // tableau des stats (écran DS)
  const dsOn = useRef(false)
  dsOn.current = Boolean(screenDs?.menus?.sheet || screenUnys)
  const switchHooks = useMemo<SwitchHooks>(
    () => ({
      levelStats: (stats) => (!dsOn.current ? null : new Promise<void>((done) => setLevelUp({ stats, done }))),
      // en double, la place 1 change sans animation de balle (le monstre apparaît directement)
      recall: (side, slot) =>
        !uiRef.current || multiRef.current || (slot === 1 && !gen4Ref.current) || (side === 1 && trainerRef.current === undefined)
          ? null
          : new Promise<void>((resolve) => setRecall({ id: ++switchSeq.current, side, slot: slot === 1 ? 1 : 0, resolve })),
      sendOut: (side, reveal, slot) =>
        !uiRef.current || (slot !== 0 && !gen4Ref.current && !multiRef.current) || (side === 1 && trainerRef.current === undefined)
          ? null
          : new Promise<void>((resolve) => {
              const id = ++switchSeq.current
              // à trois, la Ball part seule : la place n'est pas celle devant le dresseur
              const hasFig = !on3dRef.current && !gen4Ref.current && !multiRef.current && (side === 0 ? playerBackRef.current !== null : trainerPicRef.current !== null)
              if (hasFig) setFig({ id, side })
              setSendNew({ id, side, slot, reveal, resolve, phase: hasFig ? 'fig' : 'ball' })
            })
    }),
    []
  )
  // Combat de dresseur, comme le jeu : les dresseurs glissent depuis les bords (120 images), puis les résumés d'équipe
  // arrivent ; ensuite seulement « {Dresseur} veut se battre ! » et l'envoi des monstres (les événements attendent).
  const isTrainer = trainerId !== undefined
  const [slid, setSlid] = useState(!isTrainer)
  const [introOpen, setIntroOpen] = useState(!isTrainer && !sinnoh)
  const entryTicks = useRef(0) // DS : durée de l'animation d'entrée de l'adversaire, en tours
  const [arrived, setArrived] = useState(false) // DS : les plateformes sont arrivées, le dresseur adverse s'anime
  useEffect(() => {
    if (!stageReady) return
    const ms = (f: number): number => (f * 1000) / 60 + 40
    const timers: ReturnType<typeof setTimeout>[] = []
    if (on3dRef.current && !isTrainer) {
      // en 3D, pas de plateforme qui glisse : la créature apparaît, son message suit aussitôt
      setArrived(true)
      timers.push(setTimeout(() => setIntroOpen(true), ENTRY_3D_MS))
    } else if (gen4) {
      const landed = (G4_OPEN_FRAMES + G4_SLIDE_FRAMES) * G4_TICK_MS + 40
      timers.push(setTimeout(() => setArrived(true), landed))
      // puis le temps de l'animation : celle du dresseur, ou celle de la créature sauvage
      const wait = landed + (isTrainer ? G4_TRAINER_FRAMES * G4_CELL_MS : (entryTicks.current || 45) * G4_TICK_MS)
      if (isTrainer) timers.push(setTimeout(() => setSlid(true), wait))
      timers.push(setTimeout(() => setIntroOpen(true), isTrainer ? wait + TRAY_ENTER_FRAMES * G4_CELL_MS : wait))
    } else if (isTrainer) {
      timers.push(setTimeout(() => setSlid(true), ms(TRAINER_SLIDE_FRAMES)))
      timers.push(setTimeout(() => setIntroOpen(true), ms(TRAINER_SLIDE_FRAMES + TRAY_ENTER_FRAMES)))
    } else setIntroOpen(true)
    return () => timers.forEach(clearTimeout)
  }, [isTrainer, stageReady])
  // balle en vol / qui secoue / message d'échec : le tour adverse attend (sinon son attaque trahit l'échec)
  // (capture guidée : la Ball attend la fin des événements, ils ne l'attendent donc pas)
  const throwing = anim !== null || failText !== null || (!!view?.captureAnim && !view.captureAnim.after && view.captureAnim.id !== lastAnimId.current)
  const play = useBattlePlayback(view, playMove, switchHooks, introOpen && !throwing && stageReady)
  const shownRef = useRef(play.shown)
  shownRef.current = play.shown
  // monstre capturé : il disparaît ; capture guidée, pas avant que la Ball parte
  const foeGone = view?.result === 'caught' && !(view.captureAnim?.after && view.captureAnim.id !== lastAnimId.current)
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
      // DS : l'entrée est jouée par la créature elle-même (glissade avec la plateforme, sortie de Ball)
      if (el && def && played.current[side] !== sh.fxKey && !(gen4 && sh.fx?.startsWith('enter'))) {
        played.current[side] = sh.fxKey
        el.animate(def.keyframes, { duration: def.duration, easing: def.easing, fill: def.fill ?? 'none' })
      }
    }
  })
  const foeShown = play.busy ? play.shown[1].mon : (view?.foe ?? null)
  // DS, combat sauvage : la créature arrive avec sa plateforme, avant le message
  const early = gen4 && !isTrainer
  const foeMon = foeShown ?? (early ? (view?.foe ?? null) : null)
  const playerMon = play.busy ? play.shown[0].mon : (view?.player ?? null)
  // combat double : second monstre de chaque côté (place 1)
  const playerMon2 = !doubles ? null : play.busy ? play.shown[posOf(0, 1)].mon : (view?.player2 ?? null)
  const foeShown2 = !doubles ? null : play.busy ? play.shown[posOf(1, 1)].mon : (view?.foe2 ?? null)
  const foeMon2 = foeShown2 ?? (early && doubles ? (view?.foe2 ?? null) : null)
  const playerSprites2 = useMonSprites(playerMon2, g4Style, style)
  const foeSprites2 = useMonSprites(foeMon2, g4Style, style)
  const enterOf = (side: 0 | 1): G4Enter => (!stageReady ? null : side === 1 && early && !introOpen ? 'slide' : gen4 && (side === 0 || isTrainer) ? 'shown' : 'ball')
  // Image du dresseur adverse : elle est là au début du combat, puis glisse hors de l'écran quand il envoie son monstre.
  const [trainerPic, setTrainerPic] = useState<string | null>(null)
  const [picState, setPicState] = useState<'in' | 'out' | 'gone' | 'back0' | 'back'>('in')
  const [defeatSeen, setDefeatSeen] = useState(false)
  const [foeLeft, setFoeLeft] = useState(false)
  useEffect(() => {
    // gardé si la 3D lâche en cours de combat : sinon un bout du dresseur sorti reste au bord
    if (picState !== 'out') return setFoeLeft(false)
    if (!on3d) return
    const t = setTimeout(() => setFoeLeft(true), 800)
    return () => clearTimeout(t)
  }, [on3d, picState])
  const [leaving, setLeaving] = useState<ExitKind | null>(null)
  useEffect(() => {
    if (trainerId === undefined || (sinnoh && (!style || g4Trainers || getPlayRegion() === 'unys'))) return
    void window.api.getTrainerPic(trainerId).then((b64) => setTrainerPic(b64 ? `data:image/png;base64,${b64}` : null))
  }, [trainerId])
  // 2e dresseur : image à côté de la 1re (mêmes entrée et sortie) ; le combat reste simple si le jeu ne le retient pas (view.doubles faux)
  const [trainerPic2, setTrainerPic2] = useState<string | null>(null)
  useEffect(() => {
    if (trainerId2 === undefined || (sinnoh && (!style || g4Trainers || getPlayRegion() === 'unys'))) return
    void window.api.getTrainerPic(trainerId2).then((b64) => setTrainerPic2(b64 ? `data:image/png;base64,${b64}` : null))
  }, [trainerId2])
  useEffect(() => {
    if (picState !== 'in' || !foeMon) return
    setPicState('out')
    const t = setTimeout(() => setPicState('gone'), gen4 ? 29 * G4_TICK_MS : 650)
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
  const [partnerFront, setPartnerFront] = useState<string | null>(null) // Tour de Combat : partenaire montré de face, comme le jeu
  useEffect(() => {
    if (!hasPartner || (sinnoh && getPlayRegion() !== 'unys')) return
    if (view?.partnerPic === undefined) void window.api.getPlayerBack('steven').then((b64) => setPartnerBack(b64 ? `data:image/png;base64,${b64}` : null))
    else void window.api.getTrainerPic(view.partnerPic).then((b64) => setPartnerFront(b64 ? `data:image/png;base64,${b64}` : null))
  }, [hasPartner])
  playerBackRef.current = playerBack
  trainerPicRef.current = trainerPic
  const [backState, setBackState] = useState<'in' | 'throw' | 'out' | 'gone'>('in')
  const [backFrame, setBackFrame] = useState(0)
  useEffect(() => {
    // capture guidée : c'est Timmy qui combat, on voit son dos (pas celui du joueur)
    if (sinnoh) return
    void window.api.getPlayerBack(forced?.wally ? 'wally' : undefined).then((b64) => setPlayerBack(b64 ? `data:image/png;base64,${b64}` : null))
  }, [])
  // Envois de monstre : la balle est lancée puis s'ouvre ; le monstre n'est affiché qu'à l'ouverture.
  const [sendP, setSendP] = useState<'idle' | 'run' | 'done'>('idle')
  const [sendF, setSendF] = useState<'idle' | 'run' | 'done'>('idle')
  const [revealP, setRevealP] = useState(false)
  const [revealF, setRevealF] = useState(false)
  const holdP = ui !== null && sendP !== 'done' && !revealP
  const holdF = ui !== null && trainerId !== undefined && sendF !== 'done' && !revealF
  // à trois : chaque place apparaît à l'ouverture de sa Ball (bit = position 0-5)
  const [trioOut, setTrioOut] = useState(0)
  const trioHold = [0, 1, 2, 3, 4, 5].map((pos) => [holdP, holdF][pos % 2] && !(trioOut & (1 << pos)))
  const trioReveal = (pos: number): void => setTrioOut((m) => m | (1 << pos))
  // « Go ! » : dès que notre monstre entre, Red lance sa balle (une seule fois par combat)
  const playerIn = play.shown[0].mon !== null
  const lastLine = useRef('') // le dernier message reste affiché pendant le lancer, une fois les événements finis
  if (play.busy && play.text) lastLine.current = play.text
  const backTimers = useRef<ReturnType<typeof setTimeout>[]>([])
  useEffect(() => {
    if (!playerIn || gen4 || backTimers.current.length > 0) return // DS : le geste part avec la Ball
    setBackState('throw')
    // durées des cadres en ms : RECONSTITUTION
    const [out, gone] = [400, 1000]
    backTimers.current = [
      setTimeout(() => setBackFrame(1), 0),
      setTimeout(() => setBackFrame(2), 140),
      setTimeout(() => setBackFrame(3), 240),
      setTimeout(() => setBackFrame(4), 340),
      setTimeout(() => setBackState('out'), out),
      setTimeout(() => setBackState('gone'), gone)
    ]
  }, [playerIn])
  useEffect(() => () => backTimers.current.forEach(clearTimeout), [])
  // leçon du vieil homme (aucun monstre de son côté) : son geste de lancer part avec la Ball
  useEffect(() => {
    if (!forced?.wally || !anim || view?.player) return
    setBackState('throw')
    backTimers.current = [0, 400, 550, 950].map((ms, k) => setTimeout(() => setBackFrame(k + 1), ms))
  }, [anim?.id])
  useEffect(() => {
    if (playerIn && sendP === 'idle' && ui) setSendP('run')
  }, [playerIn, sendP, ui])
  const foeIn = play.shown[1].mon !== null
  useEffect(() => {
    if (foeIn && trainerId !== undefined && sendF === 'idle' && ui) setSendF('run')
  }, [foeIn, trainerId, sendF, ui])
  const [foeSprites, setFoeSprites] = useState<BattleSprites>({ front: null, back: null })
  const [playerSprites, setPlayerSprites] = useState<BattleSprites>({ front: null, back: null })
  entryTicks.current = foeSprites.gen4?.front.anim.length ?? entryTicks.current
  const at3d = (pos: number) => (on3d ? three.spot(pos, sceneEl.current, SCENE_W, SCENE_H) : null)
  const foe3d = at3d(1)
  const foeAt = foe3d ?? monCenter(foeSprites, 1, 0, doubles)
  const playerAt = at3d(0) ?? monCenter(playerSprites, 0, 0, doubles)
  const ballGround = foe3d ? foe3d.ground : Math.max(FOE_PLATFORM_Y, foeAt.y + 6)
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
      .getMoveAnim(look)
      .then(async (a) => {
        if (!a || !alive) return
        let engine: AnimEngine | null = null
        try {
          const rom = await window.api.getRomBytes(look)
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
      .getBattleUi(look)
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

  // DS : le noir se lève quand décor, dresseurs et (sauvage) la créature sont décodés ; l'image de notre
  // monstre est demandée d'avance pour qu'elle soit là à l'ouverture de la Ball
  useEffect(() => {
    if (g4 && (isTrainer || foeSprites.front)) setStageReady(true)
  }, [g4, isTrainer, foeSprites.front])
  const lead = view?.player
  useEffect(() => {
    if (g4Style && lead?.dexNum) void window.api.getBattleSprites(lead.dexNum, Boolean(lead.shiny), { ...lead.look, female: lead.gender === 'F', scene: true, style })
  }, [g4Style, lead?.dexNum])

  useEffect(() => {
    let alive = true
    if (gen4 || otherG4) return // la scène DS dessine son décor
    const ground = g4Style ? undefined : style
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
      .getBattleBackground(group, index, onTallGrass, onWater === true, trainerId, forced?.species, tileBeh, ground)
      .then((b) => {
        if (!alive) return
        setBackground(b.image)
        setBgWide(b.wide ?? null)
        setEntryLayer(b.entry && hasGrassSlide(b.terrain) ? b.entry : null)
        void window.api
          .getDsTerrain(b.terrain, ground)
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
  }, [group, index, onTallGrass, onWater, tileBeh, arena, gen4, otherG4, style])

  useEffect(() => {
    const dex = foeMon?.dexNum
    if (!dex) {
      setFoeSprites({ front: null, back: null })
      return
    }
    let alive = true
    void window.api.getBattleSprites(dex, Boolean(foeMon?.shiny), { ...foeMon?.look, female: foeMon?.look?.female ?? foeMon?.gender === 'F', scene: g4Style, style }).then((s) => {
      if (alive) setFoeSprites(s)
    })
    return () => {
      alive = false
    }
  }, [foeMon?.dexNum, foeMon?.shiny, foeMon?.gender, foeMon?.look?.form, foeMon?.look?.seed, foeMon?.look?.forme, style])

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
    void window.api.getBattleSprites(dex, Boolean(playerMon?.shiny), { ...playerMon?.look, female: playerMon?.look?.female ?? playerMon?.gender === 'F', scene: g4Style, style }).then((s) => {
      if (alive) setPlayerSprites(s)
    })
    return () => {
      alive = false
    }
  }, [playerMon?.dexNum, playerMon?.shiny, playerMon?.gender, playerMon?.look?.form, playerMon?.look?.seed, playerMon?.look?.forme, style])

  // Sinnoh : scène vue par les animations, puis les Balls et les étoiles de Platine
  if (gen4) {
    const actor = (pos: 0 | 1 | 2 | 3, mon: typeof playerMon, sprites: BattleSprites): G4Actor => {
      const side = (pos & 1) as 0 | 1
      const art = side === 0 ? sprites.gen4?.back : sprites.gen4?.front
      const shown = play.shown[posOf(side, pos > 1 ? 1 : 0)]
      const doll = Boolean(mon?.sub) && unmasked !== pos
      const at = monCenter(sprites, side, pos > 1 ? 1 : 0, doubles)
      const spot = at3d(pos)
      if (on3d)
        return { image: null, shadow: null, at: spot ?? at, dy: 0, dex: mon?.dexNum, doll: false, fresh: async () => ({ image: null, at: spot ?? at }), shown: Boolean(mon) }
      return {
        image: (doll ? art?.doll.src : art?.frames[0]) ?? null,
        shadow: art?.shadow ?? null,
        at: doll && art ? { x: at.x, y: at.y - art.dy + art.doll.dy } : at,
        doll,
        dy: (doll ? art?.doll.dy : art?.dy) ?? 0,
        dex: mon?.dexNum,
        fresh: async () => {
          if (!mon?.dexNum) return null
          const s = await window.api.getBattleSprites(mon.dexNum, Boolean(mon.shiny), { ...mon.look, female: mon.look?.female ?? mon.gender === 'F', scene: true, style })
          const art = side === 0 ? s.gen4?.back : s.gen4?.front
          if (!art) return null
          const c = monCenter(s, side, pos > 1 ? 1 : 0, doubles)
          return doll ? { image: art.doll.src, at: { x: c.x, y: c.y - art.dy + art.doll.dy } } : { image: art.frames[0], at: c }
        },
        shown: Boolean(mon && art && !shown?.hidden && vanished[pos] !== mon.dexNum && !(pos === 0 && holdP) && !(pos === 1 && (holdF || foeGone)))
      }
    }
    g4Live.current = {
      scene: g4 ?? null,
      doubles,
      style: style && !g4Trainers ? style : undefined,
      actors: [actor(0, playerMon, playerSprites), actor(1, foeMon, foeSprites), ...(doubles ? [actor(2, playerMon2, playerSprites2), actor(3, foeMon2, foeSprites2)] : [])]
    }
  }
  // lancers du début : le joueur (et son second), puis le dresseur adverse
  useEffect(() => {
    if (!gen4 || on3d || sendP !== 'run') return
    // geste de dos de la console : le dresseur part vers la gauche en lançant, la Ball suit sa main puis s'envole
    const thrower = (slot: 0 | 1): G4Thrower | undefined => {
      const by = (slot && g4?.partner) || g4?.back
      const poses = (by?.sequences[1] ?? by?.sequences[0])?.frames.slice(0, 3).map((f) => f.duration)
      return poses?.length === 3 ? { ...g4Place(0, g4?.partner ? slot : 0, Boolean(g4?.partner)), poses } : undefined
    }
    const leave = (): void => {
      setBackState('out')
      backTimers.current = [setTimeout(() => setBackState('gone'), BACK_LEAVE.ticks * G4_TICK_MS)]
    }
    const second = g4Live.current.doubles ? [g4fx.ball(playerMon2?.ball ?? 'pokeball', { kind: 'send', side: 0, doubles: true, slot: 1, seals: playerMon2?.seals, thrower: thrower(1) })] : []
    void Promise.all([g4fx.ball(playerMon?.ball ?? 'pokeball', { kind: 'send', side: 0, doubles: g4Live.current.doubles, seals: playerMon?.seals, thrower: thrower(0) }, leave), ...second]).then(() => {
      setBackState('gone')
      setRevealP(true)
      setSendP('done')
    })
  }, [gen4, sendP])
  useEffect(() => {
    if (!gen4 || on3d || sendF !== 'run') return
    const second = g4Live.current.doubles ? [g4fx.ball(foeMon2?.ball ?? 'pokeball', { kind: 'send', side: 1, doubles: true, slot: 1, seals: foeMon2?.seals })] : []
    void Promise.all([g4fx.ball(foeMon?.ball ?? 'pokeball', { kind: 'send', side: 1, doubles: g4Live.current.doubles, seals: foeMon?.seals }), ...second]).then(() => {
      setRevealF(true)
      setSendF('done')
    })
  }, [gen4, sendF])
  // attaque en deux tours empêchée (paralysie...) : la créature partie reparaît
  const landed = play.shown.map((s) => s.mon?.landed ?? 0).join()
  useEffect(() => {
    const back = landed.split(',').map(Number)
    if (back.some(Boolean)) setVanished((v) => Object.fromEntries(Object.entries(v).filter(([pos]) => !back[Number(pos)])))
  }, [landed])
  const newBall = sendNew?.phase === 'ball' ? sendNew : null
  useEffect(() => {
    if (!gen4 || on3d || !newBall) return
    const thrown = [playerMon, foeMon, playerMon2, foeMon2][posOf(newBall.side, newBall.slot)]
    void g4fx.ball(thrown?.ball ?? 'pokeball', { kind: 'send', side: newBall.side, doubles: g4Live.current.doubles, slot: newBall.slot as 0 | 1, seals: thrown?.seals }).then(() => {
      setRecallFx((p) => (newBall.side === 0 ? [null, p[1]] : [p[0], null]))
      setVanished(({ [posOf(newBall.side, newBall.slot)]: _, ...v }) => v)
      newBall.reveal()
      newBall.resolve()
      setSendNew((s) => (s?.id === newBall.id ? null : s))
    })
  }, [gen4, newBall?.id])
  // rappel de Platine : la créature affichée reste cachée dès que la toile la dessine
  useEffect(() => {
    if (!gen4 || on3d || !recall) return
    const pos = posOf(recall.side, recall.slot)
    const mon = [playerMon, foeMon, playerMon2, foeMon2][pos]
    const hide = (): void => setVanished((v) => ({ ...v, [pos]: mon?.dexNum ?? 0 }))
    setUnmasked(pos)
    void g4fx.ball(mon?.ball ?? 'pokeball', { kind: 'recall', side: recall.side, doubles: g4Live.current.doubles, slot: recall.slot }, hide).then(() => {
      hide()
      setUnmasked(null)
      recall.resolve()
      setRecall(null)
    })
  }, [gen4, recall?.id])
  useEffect(() => {
    if (!gen4 || on3d || !anim) return
    void g4fx.ball(anim.ball, { kind: 'capture', shakes: Math.min(3, anim.shakes) as 0 | 1 | 2 | 3, caught: anim.caught }).then(() => {
      if (!anim.caught && anim.failText) setFailText(anim.failText)
      setAnim(null)
    })
  }, [gen4, anim?.id])
  useEffect(() => {
    if (!anim) setCaptured3d(null)
  }, [anim])
  // 3D : les Balls d'Ultra-Soleil à la place de toutes les animations 2D
  useBall3d({
    three,
    doubles,
    mons: [playerMon, foeMon, playerMon2, foeMon2],
    sendP,
    sendF,
    sent: (side) => {
      if (side === 0) setBackState('gone')
      ;(side === 0 ? setSendP : setSendF)('done')
    },
    out: (side) => (side === 0 ? setRevealP : setRevealF)(true),
    sendNew: sendNew?.phase === 'ball' ? sendNew : null,
    newDone: () => {
      const next = sendNew!
      setRecallFx((p) => (next.side === 0 ? [null, p[1]] : [p[0], null]))
      setVanished(({ [posOf(next.side, next.slot)]: _, ...v }) => v)
      setSendNew((now) => (now?.id === next.id ? null : now))
    },
    recall,
    recallDone: (pos) => {
      const gone = { scale: 0, white: 0 }
      if (pos < 2) setRecallFx((p) => (pos === 0 ? [gone, p[1]] : [p[0], gone]))
      else setVanished((v) => ({ ...v, [pos]: [playerMon2, foeMon2][pos - 2]?.dexNum ?? 0 }))
      setRecall(null)
    },
    anim,
    captureDone: () => {
      if (!anim) return
      setCaptured3d(anim.caught ? 0 : null)
      if (!anim.caught && anim.failText) setFailText(anim.failText)
      setAnim(null)
    },
    sparkle
  })
  // la scène 3D suit ce que les images 2D montreraient
  useEffect(() => {
    if (!on3d) return
    const mons = [playerMon, foeMon, playerMon2, foeMon2]
    for (const pos of Object.keys(forms3d.current).map(Number)) if (mons[pos]?.name !== forms3d.current[pos]?.name) delete forms3d.current[pos]
    three.sync(
      spotsOf({
        mons,
        shown: play.shown,
        hold: [holdP, holdF],
        foeGone,
        vanished,
        capture: anim ? (captured3d ?? 1) : null,
        recall: recallFx.map((m) => m?.scale ?? null),
        forms: forms3d.current
      }),
      view,
      doubles,
      canPick
    )
  })
  const seen = (m: typeof playerMon, pos: number): typeof playerMon => (m && unmasked === pos ? { ...m, sub: false } : m)
  const shinyOn = [Boolean(playerMon2?.shiny && play.shown[posOf(0, 1)]), Boolean(foeMon2?.shiny)]
  useEffect(() => {
    if (gen4 && !on3d && sparkle[0] > 0) void g4fx.effect('shiny', 0)
  }, [sparkle[0]])
  useEffect(() => {
    if (gen4 && !on3d && sparkle[1] > 0) void g4fx.effect('shiny', 1)
  }, [sparkle[1]])
  useEffect(() => {
    if (gen4 && !on3d && shinyOn[0]) void g4fx.effect('shiny', 2)
  }, [shinyOn[0], playerMon2?.dexNum])
  useEffect(() => {
    if (gen4 && !on3d && shinyOn[1]) void g4fx.effect('shiny', 3)
  }, [shinyOn[1], foeMon2?.dexNum])

  useEffect(() => {
    const a = view?.captureAnim
    if (a && a.id !== lastAnimId.current && !(a.after && (play.busy || sendP === 'run'))) {
      lastAnimId.current = a.id
      setAnim(a)
    }
  }, [view?.captureAnim, play.busy, sendP])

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
    if (!gate || !(trainerPic || g4?.foes.length) || picState !== 'gone') return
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
  // fuite : rien à lire de plus, le combat se ferme tout seul (un appui le ferme plus tôt)
  // capture guidée : comme sur console, le combat se ferme seul après « attrapé ! »
  const fleeing = finished && !pvp && !arena && (view?.result === 'flee' || (!!forced?.wally && view?.result === 'caught'))
  useEffect(() => {
    if (!fleeing) return
    const k = setTimeout(() => closeBattle(view?.result ?? 'flee'), forced?.wally ? DEMO_READ_MS : FLEE_READ_MS)
    return () => clearTimeout(k)
  }, [fleeing])
  const canPick = !busy && view !== null && !view.waiting && view.result === null

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const go = isConfirmKey(e.keyCode) || isBackKey(e) // mêmes touches que les menus et les dialogues
      if (gate && go) {
        e.preventDefault()
        setDefeatSeen(true)
        return
      }
      if (finished && go) {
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
  else if (anim) lines = [anim.text ?? t.throwBall(view?.extraBalls?.find((b) => b.id === anim.ball)?.name ?? t.balls[anim.ball] ?? t.balls.pokeball)]
  else if (play.busy) lines = [play.text ?? '']
  else if ((sendP === 'run' || sendF === 'run') && lastLine.current) lines = [lastLine.current]
  else if (view) {
    lines = view.log.slice(-3)
    if (canPick && view.learnPrompt) lines = [t.wantsLearn(view.learnPrompt.mon, view.learnPrompt.move), t.whichForget]
    else if (canPick && view.askSwitch) lines = view.askSwitch.picking ? [t.whichMon] : [t.willSendOut(view.askSwitch.trainer, view.askSwitch.next), t.changeMon]
    else if (canPick && view.mustSwitch) lines = [t.whichMon]
    else if (canPick && view.targetPrompt) lines = [t.whichTarget(view.targetPrompt.move)]
    else if (canPick && view.doubles && view.choosing === 1 && view.player2) lines = [t.whatWillDo(view.player2.name)]
    else if (canPick && view.choosing === 2 && view.player3) lines = [t.whatWillDo(view.player3.name)]
    else if (canPick && view.player) lines = [t.whatWillDo(view.player.name)]
    else if (canPick && view.safari) lines = [t.whatWillDo(view.safari.player)] // Parc Safari : le joueur agit lui-même
    if (view.result === 'caught') lines = view.log.slice(-2)
    if (gate && defeatText) lines = [defeatText]
  }

  // marge visible de chaque côté de la scène, en pixels du jeu ; pour les effets : multiple de 8, au plus WIDE_PAD
  // en double, les deux cadres HUD du joueur empilés sur la petite scène GBA couvraient les adversaires : plus petits
  // et posés plus bas
  const doubleScale = gen4 ? 1 : DOUBLE_HUD
  const doubleBottom = gen4 ? modernPlayer.bottom : DOUBLE_BOTTOM
  const sideRoom = gbaBox && (bgWide || dsScene || g4) && pixelW ? Math.max(0, (((frameW - pixelW) / 2) * SCENE_W) / pixelW) : 0
  const animPad = Math.min(WIDE_PAD, Math.ceil(sideRoom / 8) * 8)
  const wide = animPad > 0
  const edge = Math.min(EDGE_MAX, sideRoom)
  const foeShift = edge > 0 ? edge + EDGE_FOE : 0
  const playerShift = edge > 0 ? edge + EDGE_PLAYER : 0

  // cadres de PV du plein écran : un camp (0 les nôtres, 1 en face), deux par camp en double
  const pleinBoxes = (side: 0 | 1): { mon: NonNullable<typeof foeMon>; visible: boolean; caught?: boolean }[] =>
    (doubles ? [side, side + 2] : [side]).flatMap((pos) => {
      const mon = [playerMon, foeMon, playerMon2, foeMon2][pos]
      const held = pos < 2 && (side === 1 ? holdF || (!doubles && !foeShown) : holdP)
      return mon ? [{ mon, visible: !held && !play.shown[pos]?.hidden && !play.shown[pos]?.boxHidden, caught: !doubles && side === 1 && Boolean(foeCaught) }] : []
    })

  return (
    <div
      ref={setFrameEl}
      className={`absolute inset-0 z-30 flex flex-col items-center ${gen4 || hudFill ? 'justify-end' : 'justify-center'} overflow-hidden bg-slate-950 ${fill ? "" : "gap-3 p-3"}`}
    >
      {!stageReady && <div className="pointer-events-none absolute inset-0 z-[70] bg-black" />}
      {three.layer}
      {/* écran large : la bande de fond du décor (et l'herbe d'entrée) continue de chaque côté, accrochée à la scène */}
      <div className={gbaBox ? 'relative' : 'contents'}>
      {g4 && gen4 && !on3d && pixelW !== null && <Gen4Sky src={g4.bg} width={frameW} left={(pixelW - frameW) / 2} period={(G4_BG.w * pixelW) / G4_SCENE.w} />}
      {gbaBox && !on3d && (bgWide || dsScene) && pixelW !== null && (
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
              rest={dsShapeCam(multi ?? false)}
              ref={terrainSide}
              scene={shapedScene!}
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
        className={gbaBox ? `relative flex flex-col ${wide || on3d ? '' : 'overflow-hidden'} ${hudFill || fill ? '' : 'rounded-lg'}` : 'contents'}
        style={gbaBox ? { width: pixelW !== null ? `${pixelW}px` : `min(100%, calc((100vh - 5rem) * ${SCENE_W} / ${SCENE_H + STRIP_H}))` } : undefined}
      >
      <div
        ref={sceneEl}
        className={`relative ${wide || on3d ? '' : 'overflow-hidden'} ${on3d ? '' : 'bg-gradient-to-b from-sky-300 via-sky-200 to-emerald-300'} ${gbaBox ? '' : 'rounded-lg'}`}
        style={{
          aspectRatio: `${SCENE_W} / ${SCENE_H}`,
          // écran large : monstres et cadres de PV débordent dans les marges, jamais en haut ni en bas
          clipPath: wide && !on3d ? `inset(0 ${(-animPad / SCENE_W) * 100}%)` : undefined,
          width: gbaBox ? '100%' : pixelW !== null ? `${pixelW}px` : `min(100%, calc((100vh - 14rem) * ${SCENE_W} / ${SCENE_H}))`
        }}
      >
        {g4 && (
          <>
            {!on3d && <Gen4Ground scene={g4} started={stageReady} pad={animPad} />}
            {g4.foes.map((t, k) => {
              if (!t) return null
              const p = g4.foes.length > 1 ? g4Place(1, k as 0 | 1, true) : g4Place(1, 0, false)
              const x = picState === 'out' || picState === 'back0' ? 336 : picState === 'back' ? 224 + (p.x - 192) : p.x
              const frames = picState === 'back0' ? 0 : picState === 'out' ? 29 : picState === 'back' ? 22 : 0
              return <Gen4Trainer key={'foe' + k} trainer={t} x={x} y={p.y} play={arrived} moveMs={frames * G4_TICK_MS} hidden={picState === 'gone' || foeLeft} started={stageReady} from={-G4_SLIDE_PX} />
            })}
            {!on3d && [g4.back, g4.partner].map((t, k) => {
              if (!t) return null
              const p = g4.partner ? g4Place(0, k as 0 | 1, true) : g4Place(0, 0, false)
              const leaving = backState === 'out' || backState === 'gone'
              const frames = leaving ? BACK_LEAVE.ticks : 0
              return <Gen4Trainer key={'back' + k} trainer={t} x={leaving ? p.x - BACK_LEAVE.ticks * G4_THROW_STEP : p.x} y={p.y} play={backState !== 'in'} moveMs={frames * G4_TICK_MS} hidden={backState === 'gone'} started={stageReady} from={G4_SLIDE_PX} />
            })}
          </>
        )}
        {/* le décor et les dresseurs qui glissent restent coupés au bord de la scène */}
        <div className="absolute inset-0 overflow-hidden">
        {dsScene && !on3d && <canvas ref={dsBgBack} className="pointer-events-none absolute left-0 top-0 h-full w-full bg-black" style={{ imageRendering: 'pixelated' }} />}
        {dsScene && !on3d && <DsTerrain ref={terrainMain} rest={dsShapeCam(multi ?? false)} scene={shapedScene!} fx={terrainFx} onReady={stageShown} view={{ sceneW: SCENE_W, sceneH: SCENE_H, originX: 0 }} className="absolute left-0 top-0 h-full w-full" onFail={dropDs} />}
        {background && !dsScene && !on3d && (
          <img
            src={background}
            alt=""
            className="absolute left-0 top-0 w-full"
            style={{ imageRendering: 'pixelated' }}
          />
        )}
        {!dsScene && !on3d && <GbaFieldFx fx={terrainFx} />}
        {/* plus ancienne génération : fond plein écran d'une anim Blanc 2, par-dessus le décor GBA comme ceux de la GBA */}
        {!dsScene && !on3d && <canvas ref={dsBgBack} className="pointer-events-none absolute left-0 top-0 h-full w-full" style={{ imageRendering: 'pixelated' }} />}
        <canvas ref={animBack} width={SCENE_W} height={SCENE_H} className="pointer-events-none absolute left-0 top-0 h-full w-full" style={{ imageRendering: 'pixelated' }} />
        {entryLayer && !dsScene && !on3d && <GrassSlide src={entryLayer} sceneW={SCENE_W} sceneH={SCENE_H} />}
        {(trainerPic2 ? [trainerPic, trainerPic2] : [trainerPic]).map((pic, k) => pic && picState !== 'gone' && !foeLeft && (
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
        {!on3d && playerBack && backState !== 'gone' && (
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
        {!on3d && partnerBack && hasPartner && backState !== 'gone' && (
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
        {!on3d && partnerFront && hasPartner && backState !== 'gone' && (
          <img
            src={partnerFront}
            alt=""
            className="absolute"
            style={{
              ...spriteStyle({ x: DOUBLE_POS.player[1].x, y: DOUBLE_POS.player[1].y + DEFAULT_FRONT_Y }),
              transition: backState === 'out' ? 'transform 600ms ease-in' : `transform ${(TRAINER_SLIDE_FRAMES * 1000) / 60}ms linear`,
              transform: backState === 'out' ? 'translateX(-260%)' : entered ? 'none' : 'translateX(375%)'
            }}
          />
        )}
        {isTrainer && slid && view?.tray && (ds || unys || (ui?.tray && ui.trayBalls)) && (
          <>
            <PartyTray side="foe" balls={view.tray.foe} tray={ui?.tray ?? ''} trayBalls={ui?.trayBalls ?? ''} leaving={picState !== 'in'} sceneW={SCENE_W} sceneH={SCENE_H} />
            <PartyTray side="player" balls={view.tray.player} tray={ui?.tray ?? ''} trayBalls={ui?.trayBalls ?? ''} leaving={backState !== 'in'} sceneW={SCENE_W} sceneH={SCENE_H} />
          </>
        )}
        </div>
        {multi && (
          <UnysMultiField shape={multi} shown={play.shown} sceneW={SCENE_W} sceneH={SCENE_H} hold={trioHold} />
        )}
        {doubles && !on3d && (
          <SecondMon side={1} mon={seen(foeMon2, 3)} shown={gen4 && vanished[3] === foeMon2?.dexNum ? { ...play.shown[posOf(1, 1)], hidden: true } : play.shown[posOf(1, 1)]} sprites={foeSprites2} off={offFor(1, 1)} sceneW={SCENE_W} sceneH={SCENE_H} enter={enterOf(1)} />
        )}
        {!on3d && !multi && foeMon && foeSprites.front && anim === null && !holdF && !play.shown[1].hidden && !foeGone && vanished[1] !== foeMon.dexNum && (
          <MonPicture
            ref={foeImg}
            enter={enterOf(1)}
            sprites={foeSprites}
            side={1}
            entry={play.shown[1].entry}
            doubles={doubles}
            mon={seen(foeMon, 1)!}
            override={foeOff?.src}
            colors={foeOff?.colors}
            style={{
              ...spriteStyle({ x: foeAt.x + (foeOff?.x ?? 0), y: foeAt.y + (foeOff?.y ?? 0) }, picSize(foeSprites, 1, 0, doubles)),
              ...recallStyle(recallFx[1]),
              ...(foeOff ? fxStyle(foeOff) : {})
            }}
          />
        )}
        {!on3d && !multi && playerMon && playerSprites.back && !holdP && !play.shown[0].hidden && vanished[0] !== playerMon.dexNum && (
          <MonPicture
            ref={playerImg}
            enter={enterOf(0)}
            sprites={playerSprites}
            side={0}
            entry={play.shown[0].entry}
            doubles={doubles}
            mon={seen(playerMon, 0)!}
            override={playerOff?.src}
            colors={playerOff?.colors}
            style={{
              ...spriteStyle({ x: playerAt.x + (playerOff?.x ?? 0), y: playerAt.y + (playerOff?.y ?? 0) }, picSize(playerSprites, 0, 0, doubles)),
              ...recallStyle(recallFx[0]),
              ...(playerOff ? fxStyle(playerOff) : {})
            }}
          />
        )}
        {doubles && !on3d && (
          <SecondMon side={0} mon={seen(playerMon2, 2)} shown={gen4 && (sendP === 'run' || vanished[2] === playerMon2?.dexNum) ? { ...play.shown[posOf(0, 1)], hidden: true } : play.shown[posOf(0, 1)]} sprites={playerSprites2} off={offFor(0, 1)} sceneW={SCENE_W} sceneH={SCENE_H} enter={enterOf(0)} />
        )}
        {arena && !on3d && dsWhy && !dsScene && (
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
            se={gbaSe}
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
        {!gen4 && !on3d && assets?.data.shiny &&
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
        {anim && unysBall && !gen4 && !on3d && (
          <UnysCaptureAnimation
            key={anim.id}
            ball={anim.ball}
            shakes={anim.shakes}
            caught={anim.caught}
            foeSrc={on3d ? null : foeSprites.front}
            foeSize={picSize(foeSprites, 1, 0, doubles)}
            species={foeMon?.dexNum}
            target={foeAt}
            groundY={ballGround}
            onMon={on3d ? setCaptured3d : undefined}
            onDone={() => {
              if (!anim.caught && anim.failText) setFailText(anim.failText)
              setAnim(null)
            }}
          />
        )}
        {anim && ui && !unysBall && !gen4 && !on3d && (
          <CaptureAnimation
            key={anim.id}
            ball={anim.ball}
            shakes={anim.shakes}
            caught={anim.caught}
            ui={ui}
            foeSrc={on3d ? null : foeSprites.front}
            onMon={on3d ? setCaptured3d : undefined}
            foeSize={picSize(foeSprites, 1, 0, doubles)}
            geometry={{
              from: gen4 ? { x: 40, y: 100 } : { x: 28, y: 66 },
              target: foeAt,
              groundY: foe3d ? foe3d.ground : Math.max(gen4 ? 88 : FOE_PLATFORM_Y, foeAt.y + 6)
            }}
            sceneW={SCENE_W}
            sceneH={SCENE_H}
            onDone={() => {
              if (!anim.caught && anim.failText) setFailText(anim.failText)
              setAnim(null)
            }}
          />
        )}
        {ui && multi && sendP === 'run' && (
          <UnysTrioThrow ui={ui} side={0} shape={multi} from={{ x: PLAYER_BASE.x + 22, y: PLAYER_BASE.y - 2 }} sceneW={SCENE_W} sceneH={SCENE_H} onReveal={trioReveal} onDone={() => setSendP('done')} />
        )}
        {ui && multi && sendF === 'run' && (
          <UnysTrioThrow ui={ui} side={1} shape={multi} from={{ x: FOE_BASE.x - 8, y: FOE_BASE.y + 6 }} sceneW={SCENE_W} sceneH={SCENE_H} onReveal={trioReveal} onDone={() => setSendF('done')} />
        )}
        {ui && sendP === 'run' && !gen4 && !multi && !on3d && (
          <SendOutAnimation
            key="send-player"
            ui={ui}
            geometry={{
              from: gen4 ? { x: 114, y: 100 } : { x: PLAYER_BASE.x + 22, y: PLAYER_BASE.y - 2 },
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
        {ui && sendF === 'run' && !gen4 && !multi && !on3d && (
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
        {ui && recall && !gen4 && !on3d && (
          <RecallAnimation
            key={'recall-' + recall.id}
            ui={ui}
            geometry={
              recall.side === 0
                ? { from: BALL_FROM[0], to: playerAt, delayFrames: 4 }
                : { from: BALL_FROM[1], to: foeAt, delayFrames: 4 }
            }
            sceneW={SCENE_W}
            sceneH={SCENE_H}
            onMon={(m) => {
              setRecallFx((p) => (recall.side === 0 ? [m, p[1]] : [p[0], m]))
            }}
            onDone={() => {
              recall.resolve()
              setRecall(null)
            }}
          />
        )}
        {ui && sendNew && sendNew.phase === 'ball' && !gen4 && !on3d && (
          <SendOutAnimation
            key={'send-' + sendNew.id}
            ui={ui}
            geometry={
              sendNew.side === 0
                ? {
                    from: fig?.id === sendNew.id ? { x: PLAYER_BASE.x + 22, y: PLAYER_BASE.y - 2 } : BALL_FROM[0],
                    to: multi ? trioSpot(0, sendNew.slot, multi) : playerAt,
                    delayFrames: fig?.id === sendNew.id ? 4 : 10,
                    arc: 26
                  }
                : {
                    from: fig?.id === sendNew.id ? { x: FOE_BASE.x - 8, y: FOE_BASE.y + 6 } : BALL_FROM[1],
                    to: multi ? trioSpot(1, sendNew.slot, multi) : foeAt,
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
        {g4fx.layer}
        {ui && ds && (
          <DsHealthLayer
            skin={ds}
            mons={[playerMon, foeShown, ...(doubles ? [playerMon2, foeShown2] : [])]}
            visible={[0, 1, 2, 3].map((pos) => !play.shown[pos]?.hidden && !play.shown[pos]?.boxHidden && !(pos < 2 && [holdP, holdF][pos]))}
            doubles={doubles}
            caught={Boolean(foeCaught)}
            edge={edge}
            sceneW={SCENE_W}
            over={(gen4 || pack) && pixelW && frameW ? dockOver(frameW, (pixelW * STRIP_H) / SCENE_W, window.devicePixelRatio || 1) : 0}
          />
        )}
        {unys && (
          <UnysHealthLayer
            ability={play.ability}
            kit={unys}
            mons={multi ? play.shown.map((s) => s.mon) : [playerMon, foeShown, ...(doubles ? [playerMon2, foeShown2] : [])]}
            visible={[0, 1, 2, 3, 4, 5].map((pos) => !play.shown[pos]?.hidden && !play.shown[pos]?.boxHidden && !trioHold[pos])}
            doubles={doubles}
            shape={multi ?? undefined}
            caught={Boolean(foeCaught)}
            edge={edge}
            sceneW={SCENE_W}
          />
        )}
        {unys && levelUp && <UnysLevelUp kit={unys} stats={levelUp.stats} edge={edge} sceneW={SCENE_W} onDone={() => (setLevelUp(null), levelUp.done())} />}
        {ds && levelUp && <DsLevelUpLayer skin={ds} stats={levelUp.stats} edge={edge} sceneW={SCENE_W} onDone={() => (setLevelUp(null), levelUp.done())} />}
        {!plein && ui && !ds && !unys && !(sinnoh && ds === undefined) && doubles && (
          <DoubleHud
            mons={[playerMon, foeMon, playerMon2, foeMon2]}
            shown={play.shown}
            hold={[holdP, holdF]}
            ui={ui}
            modernAt={
              modernHud
                ? [
                    {
                      right: `${((SCENE_W - modernPlayer.right - playerShift) / SCENE_W) * 100}%`,
                      bottom: `${((SCENE_H - doubleBottom) / SCENE_H) * 100}%`,
                      width: `${((MODERN_W * hudScale * doubleScale) / SCENE_W) * 100}%`
                    },
                    // GBA : en face tout en haut, pour couvrir le moins possible le monstre de dos
                    boxStyle(shiftX(gen4 ? MODERN_FOE : { x: MODERN_FOE.x, y: 2 }, -foeShift), MODERN_W * hudScale)
                  ]
                : undefined
            }
            edge={edge}
            sceneW={SCENE_W}
            sceneH={SCENE_H}
          />
        )}
        {!plein && ui && !ds && !unys && !(sinnoh && ds === undefined) && !doubles && foeShown && foeMon && !holdF && !play.shown[1].hidden && !play.shown[1].boxHidden && (
          <div data-cover className="absolute" style={modernHud ? boxStyle(shiftX(MODERN_FOE, -foeShift), MODERN_W * hudScale) : boxStyle(shiftX(FOE_BOX, -foeShift))}>
            {modernHud ? <ModernHealthBox mon={foeMon} side="foe" caught={foeCaught} /> : <HealthBox mon={foeMon} side="foe" ui={ui} caught={foeCaught} />}
          </div>
        )}
        {!plein && ui && !ds && !unys && !(sinnoh && ds === undefined) && !doubles && playerMon && !holdP && !play.shown[0].hidden && !play.shown[0].boxHidden && (
          <div data-cover className="absolute" style={
              modernHud
                ? {
                    right: `${((SCENE_W - modernPlayer.right - playerShift) / SCENE_W) * 100}%`,
                    bottom: `${((SCENE_H - modernPlayer.bottom) / SCENE_H) * 100}%`,
                    width: `${((MODERN_W * hudScale) / SCENE_W) * 100}%`
                  }
                : boxStyle(shiftX(pack && gen4 ? PLAYER_BOX_G4 : PLAYER_BOX, playerShift))
            }>
            {modernHud ? <ModernHealthBox mon={playerMon} side="player" /> : <HealthBox mon={playerMon} side="player" ui={ui} />}
          </div>
        )}
      </div>
      {strip && !plein && (
        // cadres HUD : cette case garde la place (la scène ne bouge pas), la vraie bande est dessinée plus bas
        <div
          ref={hudFill ? setStripSpacer : undefined}
          data-cover
          className="relative w-full shrink-0"
          style={{ aspectRatio: `${SCENE_W} / ${STRIP_H}`, ...(gen4 && !hudFill && pixelW ? { width: frameW, height: (pixelW * STRIP_H) / SCENE_W, aspectRatio: 'auto', marginLeft: (pixelW - frameW) / 2 } : {}) }}
        >
          {!hudFill && (
            <>
              {ds ? (
                <DsBattleBand skin={ds} kind="message" text={lines.join(' ')} />
              ) : unys && strip === 'gba' ? (
                <UnysMessage kit={unys} text={lines.join(' ')} />
              ) : strip === 'gba' && ui?.fontNormal ? (
                <GbaTextbox ui={ui} region={frameRegion} layout={0} lines={wrapGameText(ui.fontNormal, lines.join(' '), 208).slice(-2)} />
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
      {plein && (
        <BattlePlein
          foes={pleinBoxes(1)}
          players={pleinBoxes(0)}
          doubles={doubles}
          hudScale={hudScale}
          lines={canPick && view && !view.targetPrompt && !view.learnPrompt && !(view.askSwitch && !view.askSwitch.picking) ? null : lines}
          top={canPick && Boolean(view?.targetPrompt || view?.learnPrompt || view?.askSwitch)}
          resting={canPick}
          rects={three.rects}
          setSlot={setGbaSlot}
        />
      )}
      {!plein && hudFill && stripTop !== null && (
        <div data-cover className="absolute inset-x-0 bottom-0" style={{ top: stripTop }}>
          <ModernTextbox layout={0} lines={lines} />
          <div ref={setGbaSlot} className="absolute inset-0 empty:pointer-events-none" />
        </div>
      )}
      {leaving && <ExitFade kind={leaving} onDone={() => onClose(view?.result ?? null)} />}
      {/* plein écran : seul le bouton de fin vit ici, au-dessus de la phrase */}
      <div data-cover={plein ? undefined : true} className={plein ? 'absolute bottom-[17.5%] right-[1.4%] z-20 w-[31%]' : hudFill || gbaFill ? 'absolute bottom-4 left-1/2 z-10 w-full max-w-3xl -translate-x-1/2' : 'mx-auto w-full max-w-3xl'}>
        {!gbaBox && !stripPending && <DialogFrame text={lines.join('\n')} waiting={false} />}
        {canPick && view?.targetPrompt && unys && gbaSlot && (
          <UnysTargets prompt={view.targetPrompt} slot={gbaSlot} onPick={(index) => (pvp ? pvp.act({ type: 'target', index }) : void window.api.battleAct({ type: 'target', index }))} />
        )}
        {canPick && view?.targetPrompt && !(unys && gbaSlot) && (
          <TargetMenu plein={plein} prompt={view.targetPrompt} slot={gbaBox ? gbaSlot : null} glass={modernHud} onPick={(index) => (pvp ? pvp.act({ type: 'target', index }) : void window.api.battleAct({ type: 'target', index }))} />
        )}
        {canPick && view && !view.targetPrompt && !stripPending && (!gbaBox || gbaSlot) && (
          // en double, le menu repart de zéro pour chaque monstre qui choisit
          <BattleMenu key={view.choosing ?? 0} plein={plein} view={view} onAct={(a) => (pvp ? pvp.act(a) : void window.api.battleAct(a))} gbaSlot={gbaBox ? gbaSlot : null} ui={ui} menus={menus} screenSlot={frameEl} />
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
            // Platine : la boîte de texte reste nue, un appui n'importe où avance
            aria-label={gate ? tr('Suite (Entrée)', 'Next (Enter)') : tr('Continuer (Entrée)', 'Continue (Enter)')}
            className={gen4 ? 'fixed inset-0 z-30 cursor-pointer bg-transparent' : 'mt-3 w-full rounded-xl border-2 border-[var(--accent)] bg-slate-800 px-3 py-2 text-sm font-semibold text-slate-100 hover:bg-slate-700'}
          >
            {!gen4 && (gate ? tr('Suite (Entrée)', 'Next (Enter)') : tr('Continuer (Entrée)', 'Continue (Enter)'))}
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
