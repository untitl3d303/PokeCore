import { useEffect, useRef, useState } from 'react'
import { tr } from '@shared/lang/tr'
import type { OakIntroPayload } from '@shared/api'
import { audio, SCENE_BGM, SE } from '../audio'
import DialogBox from './DialogBox'
import { advance, closeDialog, openDialogAuto, setNameVars, waitDialogButton } from './dialogBus'
import OakIntroStage, { STAGE0, type PicKey, type StageState } from './OakIntroStage'

interface Props {
  data: OakIntroPayload
  onDone: (result: { gender: 0 | 1; rivalName: string; playerName: string }) => void
}

interface Ask {
  options: string[]
  resolve: (i: number) => void
}

// Numéros des textes du discours, dans l'ordre où la ROM les range.
const T = { hello: 0, world1: 1, world2: 2, world3: 3, aboutYou: 4, asksName: 5, nameOk: 6, grandson: 7, knowHim: 8, rivalConfirm: 9, rivalOk: 10, final: 11 }
const FRAME = 1000 / 60
const SHIFT = 60 // l'image glisse de 60 px à droite pour laisser la place aux menus de noms (0x81302BC)

// Discours d'ouverture du Prof., image par image comme le code ROM (oak_speech de Rouge Feu) : décor, textes,
// monstre, musique et délais lus dans la ROM ; seuls l'écran de saisie du nom et le style des menus sont à nous.
export default function OakIntro({ data, onDone }: Props) {
  const [st, setSt] = useState<StageState>(STAGE0)
  const stRef = useRef<StageState>(STAGE0)
  const [mon, setMon] = useState<string | null>(null)
  const [ask, setAsk] = useState<Ask | null>(null)
  const [nameBox, setNameBox] = useState<{ title: string; resolve: (v: string) => void } | null>(null)
  const [nameValue, setNameValue] = useState('')
  const [cursor, setCursor] = useState(0)
  const started = useRef(false)
  const species = data.meta.species ?? 29

  useEffect(() => {
    void window.api.getBattleSprites(species, false).then((s) => setMon(s.front))
  }, [species])

  // Entrée / Espace / Z font avancer le texte
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if ((e.key === 'Enter' || e.key === ' ' || e.key.toLowerCase() === 'z') && !ask && !nameBox) advance()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [ask, nameBox])

  // Menus : flèches + Entrée
  useEffect(() => {
    if (!ask) return
    setCursor(0)
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'ArrowUp') setCursor((c) => (c + ask.options.length - 1) % ask.options.length)
      else if (e.key === 'ArrowDown') setCursor((c) => (c + 1) % ask.options.length)
      else if (e.key === 'Enter' || e.key === ' ' || e.key.toLowerCase() === 'z') setCursor((c) => (ask.resolve(c), c))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [ask])

  useEffect(() => {
    if (started.current) return
    started.current = true
    const set = (p: Partial<StageState>): void => {
      stRef.current = { ...stRef.current, ...p }
      setSt(stRef.current)
    }
    const wait = (frames: number): Promise<void> => new Promise((r) => window.setTimeout(r, frames * FRAME))
    const say = async (text: string): Promise<void> => {
      await openDialogAuto(text)
      await waitDialogButton()
    }
    const choose = (options: string[]): Promise<number> =>
      new Promise((resolve) =>
        setAsk({
          options,
          resolve: (i) => {
            setAsk(null)
            audio.se('select')
            resolve(i)
          }
        })
      )
    const askName = (title: string, def: string): Promise<string> =>
      new Promise((resolve) => {
        setNameValue(def)
        setNameBox({
          title,
          resolve: (v) => {
            setNameBox(null)
            resolve(v.trim().slice(0, 10) || def)
          }
        })
      })
    // fondus de l'image (BLDALPHA) : 8 pas de 2/16, un pas toutes les 3 images (délai 2) ; l'estrade bascule à mi-chemin
    const picIn = async (pic: PicKey): Promise<void> => {
      set({ pic, eva: 0, platform: false })
      for (let eva = 2; eva <= 16; eva += 2) {
        await wait(3)
        set({ eva, platform: eva >= 8 })
      }
    }
    const picOut = async (): Promise<void> => {
      for (let eva = 14; eva >= 0; eva -= 2) {
        await wait(3)
        set({ eva, platform: eva > 8 })
      }
      set({ pic: null, eva: 16 }) // l'image est effacée du plan (FillBgTilemapBufferRect)
    }
    // fondu de tout l'écran (BeginNormalPaletteFade) : 8 pas, un toutes les (délai + 1) images
    const veil = async (to: 0 | 1, delay: number): Promise<void> => {
      const from = stRef.current.veil
      for (let k = 1; k <= 8; k++) {
        await wait(delay + 1)
        set({ veil: from + ((to - from) * k) / 8 })
      }
    }
    const slide = async (to: number): Promise<void> => {
      while (stRef.current.dx !== to) {
        await wait(1)
        set({ dx: stRef.current.dx + (to > stRef.current.dx ? 2 : -2) })
      }
    }
    // écran de saisie du nom : le jeu passe au noir, puis revient avec l'image décalée à droite (0x8130F44)
    const nameScreen = async (title: string, def: string, pic: PicKey): Promise<string> => {
      closeDialog()
      await veil(1, 0)
      set({ pic, eva: 16, platform: true, dx: SHIFT })
      const name = await askName(title, def)
      await veil(0, 5)
      return name
    }

    void (async () => {
      const g = data.meta.gender
      // noir 80 images, décor + Prof. + estrade, musique du discours, fondu depuis le noir (délai 5), 80 images
      await wait(80)
      set({ pic: 'oak', eva: 16, platform: true })
      void audio.playSong(data.meta.song ?? SCENE_BGM.oakIntro, { loop: true, fadeMs: 0 })
      await veil(0, 5)
      await wait(80)
      await say(data.texts[T.hello])
      // « Ce monde… » puis 30 images : la Ball (100,66) libère le monstre, 32 images plus tard texte + cri
      await openDialogAuto(data.texts[T.world1])
      await wait(30)
      set({ ball: 0 })
      await wait(28)
      set({ ball: 1 })
      await wait(4)
      set({ ball: 2, mon: true, monScale: 0, monWhite: 1 })
      void audio.playSe(SE.ballOpen)
      const world2 = openDialogAuto(data.texts[T.world2])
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
      await world2
      await wait(32) // le jeu attend au moins 96 images après la sortie du monstre
      await waitDialogButton()
      await say(data.texts[T.world3])
      // retour dans la Ball (64 images), puis 48 images
      set({ ball: 2 })
      for (let k = 1; k <= 8; k++) {
        await wait(1)
        set({ monWhite: k / 8 })
      }
      for (let k = 11; k >= 0; k--) {
        await wait(1)
        set({ monScale: k / 12 })
      }
      set({ mon: false, ball: 1 })
      await wait(4)
      set({ ball: 0 })
      await wait(36)
      set({ ball: null })
      await wait(48)
      await say(data.texts[T.aboutYou])
      // le Prof. s'efface (fondu, délai 2), 48 images, question sans image puis GARÇON / FILLE
      await picOut()
      await wait(48)
      if (g) await openDialogAuto(g.question)
      const gender = (await choose(g?.options ?? [tr('GARÇON', 'BOY'), tr('FILLE', 'GIRL')])) as 0 | 1
      closeDialog()
      const me: PicKey = gender === 0 ? 'red' : 'leaf'
      await picIn(me)
      await wait(32)
      await say(data.texts[T.asksName])
      let player = ''
      for (;;) {
        player = await nameScreen(tr('Ton nom', 'Your name'), player || (gender === 0 ? (data.meta.playerNames?.[0] ?? 'RED') : 'LEAF'), me)
        setNameVars({ PLAYER: player })
        await openDialogAuto(data.texts[T.nameOk])
        await wait(25)
        if ((await choose([tr('OUI', 'YES'), tr('NON', 'NO')])) === 0) break
      }
      closeDialog()
      // le joueur s'efface, 40 images, le rival apparaît au centre
      await picOut()
      await wait(40)
      set({ dx: 0 })
      await picIn('rival')
      await say(data.texts[T.grandson])
      // il glisse à droite (2 px par image), liste « nouveau nom » + noms proposés par le jeu
      await slide(SHIFT)
      const presets = data.meta.rivalNames.length ? data.meta.rivalNames : ['GREEN']
      let rival = ''
      for (;;) {
        const pick = await choose([data.meta.newName ?? tr('NOUVEAU NOM', 'NEW NAME'), ...presets])
        rival = pick === 0 ? await nameScreen(tr('Nom de ton rival', "Your rival's name"), rival || presets[0], 'rival') : presets[pick - 1]
        setNameVars({ RIVAL: rival })
        await openDialogAuto(data.texts[T.rivalConfirm])
        await wait(25)
        if ((await choose([tr('OUI', 'YES'), tr('NON', 'NO')])) === 0) break
        await openDialogAuto(data.texts[T.knowHim])
      }
      closeDialog()
      await say(data.texts[T.rivalOk])
      // le rival s'efface, le joueur revient au centre pour le dernier mot du Prof.
      await picOut()
      await wait(40)
      set({ dx: 0 })
      await picIn(me)
      await openDialogAuto(data.texts[T.final])
      await wait(30)
      await waitDialogButton()
      // fin (0x8130A20) : musique en fondu, fond au noir (délai 4), joueur fondu au blanc et rétréci par paliers
      audio.stopSong(1100)
      const shrink = async (): Promise<void> => {
        let s = 256
        for (let f = 1; s > 96; f++) {
          await wait(1)
          if (f === 40) void audio.playSe(39)
          if (f % 20) continue
          set({ sx: (s - 8) / 256, sy: (s - 48) / 256 })
          s -= 32
        }
      }
      const toWhite = async (): Promise<void> => {
        let delay = 8
        await wait(8)
        for (let c = 1; c <= 15; c++) {
          set({ white: c })
          delay = Math.max(0, delay - 1)
          await wait(delay + 1)
        }
        set({ white: 16 })
      }
      const bgOut = async (): Promise<void> => {
        for (let k = 1; k <= 8; k++) {
          await wait(5)
          set({ dark: k / 8 })
        }
      }
      await Promise.all([shrink(), toWhite(), bgOut()])
      await wait(36)
      for (let k = 1; k <= 8; k++) {
        await wait(3)
        set({ picDark: k / 8 })
      }
      set({ veil: 1 })
      await wait(20)
      onDone({ gender, rivalName: rival, playerName: player })
    })()
  }, [data, onDone, species])

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black">
      <div className="relative overflow-hidden" style={{ aspectRatio: '240 / 160', width: 'min(100%, calc(100vh * 1.5))' }}>
        <OakIntroStage data={data} st={st} monSrc={mon} />

        {ask && (
          <div className="absolute left-[3%] top-[5%] z-20 min-w-[30%] rounded-lg border-4 border-slate-700 bg-white px-2 py-1 text-slate-900 shadow-xl">
            {ask.options.map((o, i) => (
              <button
                key={o + i}
                type="button"
                tabIndex={-1}
                onMouseEnter={() => setCursor(i)}
                onClick={() => ask.resolve(i)}
                className={`block w-full rounded px-2 py-1 text-left text-sm font-bold ${cursor === i ? 'bg-[var(--accent)] text-white' : 'hover:bg-slate-100'}`}
              >
                {cursor === i ? '▶ ' : '  '}
                {o}
              </button>
            ))}
          </div>
        )}

        {nameBox && (
          <div className="absolute inset-x-[20%] top-[26%] z-50 rounded-lg border-4 border-slate-700 bg-white p-3 text-slate-900 shadow-xl">
            <p className="mb-2 text-sm font-semibold">{nameBox.title}</p>
            <input
              autoFocus
              value={nameValue}
              maxLength={10}
              onChange={(e) => setNameValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') nameBox.resolve(nameValue)
              }}
              className="w-full rounded border-2 border-slate-400 px-2 py-1 text-lg font-bold outline-none focus:border-[var(--accent)]"
            />
            <button
              type="button"
              tabIndex={-1}
              onClick={() => nameBox.resolve(nameValue)}
              className="mt-2 rounded bg-[var(--accent)] px-3 py-1 text-sm font-bold text-white"
            >
              OK
            </button>
          </div>
        )}

        <DialogBox />
        <div className="pointer-events-none absolute inset-0 z-40 bg-black" style={{ opacity: st.veil }} />
      </div>
    </div>
  )
}
