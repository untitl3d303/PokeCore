import { useEffect, useRef, useState } from 'react'
import BirchBg, { EXT, STAGE_W } from './BirchBg'
import { tr } from '@shared/lang/tr'
import type { BirchIntroPayload } from '@shared/api'
import { heroChoice } from '@shared/heroChoice'
import { audio, SE } from '../audio'
import DialogBox from './DialogBox'
import { closeDialog, openDialogAuto, setNameVars, waitDialogButton } from './dialogBus'
import { useIntroPrompts } from './IntroPrompts'
import { liveChoice } from './liveChoice'

interface Props {
  data: BirchIntroPayload
  onDone: (result: { gender: 0 | 1; rivalName: string; playerName: string; pronoun: 0 | 1 }) => void
}

// Numéros des textes (ordre du discours, voir gbaBirchIntro.ts).
const T = { welcome: 0, monIntro: 1, main: 2, andYou: 3, name: 5, // 4 : « garçon ou fille ? », remplacée par l'apparence et le pronom
  soItsYou: 6, youAre: 7, ready: 8 }
const FRAME = 1000 / 60
const ROUTE_122 = 374 // musique du discours si la ROM ne l'a pas donnée

type Who = 'birch' | 'mon' | 'player'
interface Spr {
  x: number // centre, pixels GBA
  y: number
  alpha: number // 0-16 (BLDALPHA du jeu)
  on: boolean
}
interface Stage {
  veil: number // écran noir (0-1)
  k: number // état du décor : 0 allumé ... 8 éteint (dégradé rechargé par le code)
  hofs: number // décalage du décor (BG1HOFS) : l'estrade glisse vers la droite quand il devient négatif
  dark: number // décor au noir à la fin (0-1)
  ball: number | null // image de la Ball : 0 fermée, 1 entrouverte, 2 ouverte
  monScale: number
  monWhite: number
  gender: 0 | 1
  scale: number // rétrécissement final du joueur
  white: number // joueur fondu au blanc (0-1)
  spr: Record<Who, Spr>
}
const S0: Stage = {
  veil: 1,
  k: 8,
  hofs: 0,
  dark: 0,
  ball: null,
  monScale: 1,
  monWhite: 0,
  gender: 0,
  scale: 1,
  white: 0,
  spr: { birch: { x: 136, y: 60, alpha: 0, on: false }, mon: { x: 100, y: 75, alpha: 0, on: false }, player: { x: 180, y: 60, alpha: 0, on: false } }
}
const px = (x: number): string => `${((x + EXT) / STAGE_W) * 100}%` // position x de la scène 240 dans l'écran 16/9
const pw = (w: number): string => `${(w / STAGE_W) * 100}%`
const py = (y: number): string => `${(y / 160) * 100}%`
const PIXEL = { imageRendering: 'pixelated' as const }

// Discours d'ouverture du Prof. Seko, image par image comme le code de la ROM (main_menu d'Émeraude) : décor,
// textes, images, monstre, musique et délais lus dans la ROM ; seuls l'écran de saisie du nom et les menus sont à nous.
export default function BirchIntro({ data, onDone }: Props) {
  const [st, setSt] = useState<Stage>(S0)
  const stRef = useRef<Stage>(S0)
  const [mon, setMon] = useState<string | null>(null)
  const { choose, askName, view } = useIntroPrompts(STAGE_W)
  const started = useRef(false)
  const species = data.meta.species ?? 270

  useEffect(() => {
    void window.api.getBattleSprites(species, false).then((s) => setMon(s.front))
  }, [species])

  useEffect(() => {
    if (started.current) return
    started.current = true
    const set = (p: Partial<Stage>): void => {
      stRef.current = { ...stRef.current, ...p }
      setSt(stRef.current)
    }
    const spr = (who: Who, p: Partial<Spr>): void => set({ spr: { ...stRef.current.spr, [who]: { ...stRef.current.spr[who], ...p } } })
    const wait = (frames: number): Promise<void> => new Promise((r) => window.setTimeout(r, frames * FRAME))
    const say = async (text: string): Promise<void> => {
      await openDialogAuto(text)
      await waitDialogButton()
    }
    // fondus des images (BLDALPHA) : 16 pas, un toutes les (délai + 1) images
    const fade = async (who: Who[], to: 0 | 16, delay: number): Promise<void> => {
      const from = stRef.current.spr[who[0]].alpha
      for (let a = from; a !== to; ) {
        await wait(delay + 1)
        a += to > a ? 1 : -1
        for (const w of who) spr(w, { alpha: a })
      }
    }
    // décor allumé / éteint : 8 images d'attente puis un pas de dégradé toutes les (délai + 1) images
    const light = async (on: boolean, delay: number): Promise<void> => {
      await wait(8)
      for (let k = stRef.current.k; k !== (on ? 0 : 8); ) {
        await wait(delay + 1)
        k += on ? -1 : 1
        set({ k })
      }
    }
    const slide = async (to: number): Promise<void> => {
      while (stRef.current.hofs !== to) {
        await wait(1)
        set({ hofs: stRef.current.hofs + (to > stRef.current.hofs ? 2 : -2) })
      }
    }
    const veil = async (to: 0 | 1): Promise<void> => {
      const from = stRef.current.veil
      for (let k = 1; k <= 16; k++) {
        await wait(1)
        set({ veil: from + ((to - from) * k) / 16 })
      }
    }

    void (async () => {
      const ours = heroChoice()
      const looks = [data.meta.rivalNames[0] || 'BRENDAN', data.meta.rivalNames[1] || 'MAY']
      let told = false // la note du pronom ne se répète pas
      let pronoun: 0 | 1 = 0
      void audio.playSong(data.meta.song ?? ROUTE_122, { loop: true, fadeMs: 0 })
      await veil(0)
      await wait(216)
      // Seko apparaît (fondu délai 10), l'estrade s'allume (délai 20), 80 images, bienvenue
      spr('birch', { on: true, alpha: 0 })
      await Promise.all([fade(['birch'], 16, 10), light(true, 20)])
      await wait(80)
      // le jeu enchaîne les textes dès que le dernier est écrit (sans attendre de touche), sauf avant la saisie du nom
      await openDialogAuto(data.texts[T.welcome])
      // « Ceci est un {#Mon} » : à la pause du texte, la Ball (112,58) libère le monstre en (100,75)
      const monLine = openDialogAuto(data.texts[T.monIntro])
      await wait(30)
      set({ ball: 0, monScale: 0, monWhite: 1 })
      await wait(20)
      set({ ball: 1 })
      await wait(4)
      set({ ball: 2 })
      spr('mon', { on: true, alpha: 16 })
      void audio.playSe(SE.ballOpen)
      void audio.playCry(species)
      for (let k = 1; k <= 12; k++) {
        await wait(1)
        set({ monScale: k / 12 })
      }
      set({ ball: null })
      for (let k = 1; k <= 16; k++) {
        await wait(1)
        set({ monWhite: 1 - k / 16 })
      }
      await monLine
      await openDialogAuto(data.texts[T.main])
      await openDialogAuto(data.texts[T.andYou])
      // Seko et le monstre s'effacent, l'estrade s'éteint, puis glisse de 60 px ; 64 images ; le joueur apparaît en 180
      await Promise.all([fade(['birch', 'mon'], 0, 2), light(false, 1)])
      await slide(-60)
      spr('birch', { on: false })
      spr('mon', { on: false })
      let gender: 0 | 1 = 0
      let player = ''
      await wait(64)
      spr('player', { on: true, alpha: 0, x: 180 })
      await Promise.all([fade(['player'], 16, 2), light(true, 1)])
      // dès que le curseur bouge (comme la ROM), l'ancienne image sort à droite (4 px par image) en s'effaçant et la
      // nouvelle entre depuis le bord
      const swap = async (to: number): Promise<void> => {
        for (let a = 16; a > 0; a--) {
          await wait(1)
          spr('player', { alpha: a - 1, x: stRef.current.spr.player.x + 4 })
        }
        set({ gender: to as 0 | 1 })
        spr('player', { x: 240 })
        for (let a = 0; stRef.current.spr.player.x > 180 || a < 16; a++) {
          await wait(1)
          spr('player', { alpha: Math.min(16, a + 1), x: Math.max(180, stRef.current.spr.player.x - 4) })
        }
      }
      for (;;) {
        await openDialogAuto(ours.look)
        const live = liveChoice(gender, swap)
        gender = (await choose(looks, { start: gender, onMove: live.move })) as 0 | 1
        await live.settle(gender)
        if (!told) await say(ours.note.trim())
        told = true
        await openDialogAuto(ours.ask)
        pronoun = (await choose([...ours.pronouns])) as 0 | 1
        await say(data.texts[T.name])
        // écran de saisie du nom : noir, puis retour ; nom proposé tiré dans la liste du jeu
        closeDialog()
        await veil(1)
        const names = gender === 0 ? data.meta.boyNames : data.meta.girlNames
        const def = player || names[Math.floor(Math.random() * names.length)] || (gender === 0 ? 'BRENDAN' : 'MAY')
        player = await askName(tr('Ton nom', 'Your name'), def)
        setNameVars({ PLAYER: player })
        await veil(0)
        await openDialogAuto(data.texts[T.soItsYou])
        if ((await choose([tr('OUI', 'YES'), tr('NON', 'NO')])) === 0) break
        // NON : retour au choix de l'apparence
      }
      closeDialog()
      // le joueur s'efface, l'estrade revient au centre, Seko et le monstre reviennent
      await Promise.all([fade(['player'], 0, 2), light(false, 1)])
      await slide(0)
      spr('player', { on: false })
      spr('birch', { on: true, alpha: 0 })
      spr('mon', { on: true, alpha: 0 })
      const youAre = openDialogAuto(data.texts[T.youAre])
      await Promise.all([fade(['birch', 'mon'], 16, 2), light(true, 1)])
      await youAre
      await Promise.all([fade(['birch', 'mon'], 0, 2), light(false, 1)])
      spr('birch', { on: false })
      spr('mon', { on: false })
      await wait(64)
      spr('player', { on: true, alpha: 0, x: 120 })
      const ready = openDialogAuto(data.texts[T.ready])
      await Promise.all([fade(['player'], 16, 2), light(true, 1)])
      await ready
      // fin : le joueur rétrécit (-2/256 par image, 48 images) en descendant, décor au noir, musique en fondu,
      // puis le joueur passe au blanc
      closeDialog()
      audio.stopSong(1100)
      const shrink = async (): Promise<void> => {
        for (let f = 1; f <= 48; f++) {
          await wait(1)
          set({ scale: 1 - (2 * f) / 256 })
          spr('player', { y: 60 + (f * 3) / 4 })
        }
      }
      const bgOut = async (): Promise<void> => {
        for (let k = 1; k <= 16; k++) {
          await wait(1)
          set({ dark: k / 16 })
        }
      }
      await Promise.all([shrink(), bgOut()])
      for (let k = 1; k <= 16; k++) {
        await wait(1)
        set({ white: k / 16 })
      }
      await wait(20)
      onDone({ gender, rivalName: data.meta.rivalNames[gender === 0 ? 1 : 0] ?? '', playerName: player, pronoun })
    })()
  }, [data, onDone, species, choose, askName])

  const pic = (who: Who, src: string | null, extra?: React.CSSProperties, white = 0): React.ReactElement | null => {
    const s = st.spr[who]
    if (!src || !s.on) return null
    return (
      <div className="absolute" style={{ left: px(s.x - 32), top: py(s.y - 32), width: pw(64), height: py(64), opacity: s.alpha / 16, ...extra }}>
        <img src={src} alt="" className="absolute inset-0 h-full w-full" style={PIXEL} />
        {white > 0 && <img src={src} alt="" className="absolute inset-0 h-full w-full" style={{ ...PIXEL, filter: 'brightness(0) invert(1)', opacity: white }} />}
      </div>
    )
  }

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black">
      <div className="relative overflow-hidden" style={{ aspectRatio: '16 / 9', width: 'min(100%, calc(100vh * 16 / 9))', containerType: 'inline-size' }}>
        <BirchBg bgs={data.bg ?? undefined} k={st.k} hofs={st.hofs} />
        <div className="pointer-events-none absolute inset-0 bg-black" style={{ opacity: st.dark }} />
        {pic('birch', data.birch)}
        {pic('mon', mon, { transform: `scale(${st.monScale})`, transformOrigin: '50% 100%' }, st.monWhite)}
        {data.ball && st.ball !== null && (
          <div
            className="absolute"
            style={{
              ...PIXEL,
              left: px(104),
              top: py(50),
              width: pw(16),
              height: py(16),
              backgroundImage: `url(${data.ball})`,
              backgroundSize: '300% 1200%', // 3 images par ligne, 12 balles ; ligne 0 = Ball
              backgroundPosition: `${st.ball * 50}% 0%`
            }}
          />
        )}
        {pic('player', st.gender === 0 ? data.boy : data.girl, { transform: `scale(${st.scale})` }, st.white)}
        {view}
        <DialogBox />
        <div className="pointer-events-none absolute inset-0 z-40 bg-black" style={{ opacity: st.veil }} />
      </div>
    </div>
  )
}
