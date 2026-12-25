// Déroulé du discours d'ouverture de Sinnoh, dans l'ordre de la console (avec ses retours en arrière).
// Code pur : l'écran fournit l'affichage, les touches et le son ; les tests fournissent les leurs.
import type { Pronoun } from './pronoun'
import { heroChoice } from './heroChoice'
import { introTools } from './introTools'
import { creatureHops } from './rowanCreature'
import { ROWAN, ROWAN_LINES } from './rowanIntro'
import { BALL_SHIFT, CENTRE_SHIFT, type Stage } from './rowanStage'

export type RowanSound = 'bgm' | 'stop' | 'select' | 'open' | 'cry' | 'oak' | 'shrink'
export type RowanMenu = 'info' | 'yesno' | 'yesnoMiddle' | 'rival'
export interface RowanIo {
  stage: () => Stage
  set: (patch: Partial<Stage>) => void
  wait: (frames: number) => Promise<void>
  /** Réplique (numéro dans la ROM, ou texte à nous) dans la boîte de dialogue ; reste affichée jusqu'à `clear` ou la suivante. */
  say: (text: number | string) => Promise<void>
  /** Texte d'aide posé sur le fond (lignes `top` à partir de la tuile), jusqu'à ce qu'on appuie. */
  block: (text: number, x: number, top: (lines: number) => number, ink: 'light' | 'dark') => Promise<void>
  /** Menu : numéro choisi ; -1 = retour (seulement si `back`). */
  menu: (kind: RowanMenu, options: (number | string)[], back: boolean) => Promise<number>
  /** Une action du joueur : gauche / droite, garçon / fille touché, ou valider. */
  input: () => Promise<'ok' | 'left' | 'right' | 'boy' | 'girl'>
  /** Aide au-dessus de la Ball, si le joueur ne fait rien. */
  hint: (on: boolean) => void
  askName: (who: 'player' | 'rival', def: string) => Promise<string>
  names: (player: string, rival: string) => void
  sound: (s: RowanSound) => void
}

export interface RowanResult {
  gender: 0 | 1
  playerName: string
  rivalName: string
  /** Choisi à part de l'apparence. */
  pronoun?: Pronoun
}

/** Images sans rien faire devant la Ball avant l'aide (4 secondes). */
const HINT_AFTER = 240

export async function runRowan(io: RowanIo, texts: string[], pseudo: string): Promise<RowanResult> {
  if (texts.length !== ROWAN_LINES) throw new Error('discours incomplet')
  let player = pseudo
  let rival = texts[ROWAN.rivalChoices[1]]
  let gender: 0 | 1 = 0
  let pronoun: Pronoun = 0
  const ours = heroChoice()
  let told = false // la note du pronom ne se répète pas
  io.names(player, rival)

  const { tween, layer, clear, fadeOut, fadeIn, fade, slide } = introTools(io)
  const yesNo = async (): Promise<boolean> => (await io.menu('yesno', [ROWAN.yes, ROWAN.no], true)) === 0

  // ---- bienvenue
  await fadeIn()
  await io.wait(40)
  await io.say(ROWAN.welcome)
  clear()
  io.sound('bgm')
  io.set({ veil: 1, prof: { a: 1, x: 0 } })
  await tween(64, (k) => ({ veil: 1 - k }))
  await io.say(ROWAN.myName)

  // ---- menu d'aide
  const controls = async (): Promise<void> => {
    io.set({ page: null, bg: 1, prof: { a: 0, x: 0 } })
    await fadeIn()
    for (;;) {
      io.set({ bg: 1 })
      await io.block(ROWAN.control0, 8, () => 3, 'light')
      io.set({ bg: 2 })
      await io.block(ROWAN.control1, 8, () => 7, 'light')
      // les trois pages suivantes de la console parlent de l'écran tactile : il n'y en a pas ici
      io.set({ bg: 3 })
      await io.say(ROWAN.understood)
      const ok = (await io.menu('yesnoMiddle', [ROWAN.yes, ROWAN.no], false)) === 0
      clear()
      if (ok) return
    }
  }
  const adventure = async (): Promise<void> => {
    io.set({ page: null, bg: 4, prof: { a: 0, x: 0 } })
    await fadeIn()
    for (const t of ROWAN.adventure) await io.block(t, 4, (n) => 12 - n, 'dark')
  }
  await slide('prof', CENTRE_SHIFT)
  for (;;) {
    const pick = await io.menu('info', [...ROWAN.infoChoices], false)
    if (pick === 2) break
    await fadeOut()
    if (pick === 0) await controls()
    else await adventure()
    await fadeOut()
    io.set({ page: null, bg: 0, prof: { a: 1, x: 0 } })
    await fadeIn()
    await io.say(ROWAN.anythingElse)
    await slide('prof', CENTRE_SHIFT)
  }
  await slide('prof', 0)

  // ---- la Ball : le professeur s'écarte, elle paraît à côté de lui
  await io.say(ROWAN.inhabited)
  await slide('prof', BALL_SHIFT)
  await tween(12, (k) => ({ ball: { frame: 0, a: k } }))
  await io.say(ROWAN.haveBall)
  let opened = false
  void io.wait(HINT_AFTER).then(() => !opened && io.hint(true))
  await io.input()
  opened = true
  io.hint(false)
  clear()
  for (const frame of [1, 2]) {
    io.set({ ball: { frame, a: 1 } })
    await io.wait(5)
  }
  io.sound('open')
  await tween(1, () => ({ flash: 1 }))
  await tween(1, () => ({ flash: 0 }))
  await tween(4, (k) => ({ flash: k }))
  const hops = creatureHops()
  // sous le blanc : la Ball s'en va et le professeur reprend sa place
  io.set({ ball: null, prof: { a: 1, x: 0 } })
  for (let i = 0; i < hops.length; i++) {
    io.set({ creature: { ...hops[i], a: 1 }, flash: Math.max(0, 1 - i / 16) })
    await io.wait(1)
  }
  io.sound('cry')
  await io.wait(40)
  await io.say(ROWAN.alongside)
  clear()
  const last = hops[hops.length - 1]
  await tween(16, (k) => ({ creature: { ...last, a: 1 - k } }))
  io.set({ creature: null })
  await io.wait(30)
  await io.say(ROWAN.aboutYou)
  await fade('prof', 0)

  // ---- l'apparence, le pronom, puis le nom (à la place de « garçon ou fille » de la console)
  const side = { boy: CENTRE_SHIFT, girl: -CENTRE_SHIFT }
  for (;;) {
    clear()
    io.set({ boy: { a: 0, x: side.boy, frame: 0 }, girl: { a: 0, x: side.girl, frame: 0 } })
    await fade('boy', 1)
    await fade('girl', 1)
    await io.say(ours.look)
    gender = 0
    let answered = false
    let tick = 0
    // le personnage choisi court, l'autre reste pâle
    const run = async (): Promise<void> => {
      while (!answered) {
        const [on, off] = gender ? (['girl', 'boy'] as const) : (['boy', 'girl'] as const)
        io.set({ ...layer(on, { a: 1, frame: Math.floor(tick / 5) % 4 }), ...layer(off, { a: 6 / 16 }) })
        tick++
        await io.wait(1)
      }
    }
    const running = run()
    for (;;) {
      const key = await io.input()
      const touched = key === 'boy' ? 0 : key === 'girl' ? 1 : null
      if (key === 'ok' || touched === gender) break
      gender = touched ?? ((1 - gender) as 0 | 1)
      io.sound('select')
    }
    answered = true
    await running
    const chosen = gender ? 'girl' : 'boy'
    await fade(gender ? 'boy' : 'girl', 0, 6)
    await slide(chosen, 0)
    await io.say(ours.confirm)
    if (!(await yesNo())) {
      clear()
      await fade(chosen, 0)
      continue
    }
    clear()
    if (!told) await io.say(ours.note)
    told = true
    await io.say(ours.ask)
    pronoun = (await io.menu('yesno', [...ours.pronouns], false)) === 1 ? 1 : 0
    clear()
    await io.say(ROWAN.giveName)
    await fadeOut()
    player = await io.askName('player', pseudo)
    io.names(player, rival)
    clear()
    await fadeIn()
    await io.say(pronoun ? ROWAN.nameGirl : ROWAN.nameBoy)
    const ok = await yesNo()
    clear()
    await fade(chosen, 0)
    if (ok) break
    player = pseudo
    io.names(player, rival)
  }
  const chosen = gender ? 'girl' : 'boy'
  io.set({ prof: { a: 0, x: 0 } })
  await fade('prof', 1)
  await io.say(ROWAN.soYouAre)
  clear()
  await fade('prof', 0)

  // ---- le rival
  io.set({ rival: { a: 0, x: 0 } })
  await fade('rival', 1)
  for (;;) {
    await io.say(ROWAN.rivalAsk)
    await slide('rival', CENTRE_SHIFT)
    const pick = await io.menu('rival', [...ROWAN.rivalChoices], false)
    if (pick === 0) {
      await fadeOut()
      rival = await io.askName('rival', texts[ROWAN.rivalChoices[1]])
      io.set(layer('rival', { x: 0 }))
      clear()
      io.names(player, rival)
      await fadeIn()
    } else {
      rival = texts[ROWAN.rivalChoices[pick]]
      io.names(player, rival)
      await slide('rival', 0)
    }
    await io.say(ROWAN.rivalConfirm)
    if (await yesNo()) break
    clear()
  }
  clear()
  await fade('rival', 0)

  // ---- la fin : le héros rétrécit
  await fade('prof', 1)
  await io.wait(30)
  await io.say(ROWAN.end)
  io.sound('stop')
  await fade('prof', 0)
  clear()
  await io.wait(30)
  io.set(layer(chosen, { a: 0, x: 0, frame: 0 }))
  await fade(chosen, 1)
  await io.wait(30)
  for (let k = 0; k < 4; k++) {
    io.set(layer(chosen, { shrink: k }))
    await io.wait(9)
  }
  await io.wait(9)
  await fadeOut()
  return { gender, playerName: player, rivalName: rival, pronoun }
}
