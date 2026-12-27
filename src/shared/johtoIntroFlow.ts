// Déroulé du discours d'ouverture de Johto, dans l'ordre de la console. Code pur : mêmes commandes d'écran que
// le discours de Sinnoh. Laissé : les explications du stylet et des boutons de la console.
import { introTools } from './introTools'
import { heroChoice } from './heroChoice'
import type { Pronoun } from './pronoun'
import { JOHTO, JOHTO_BG, JOHTO_LINES, johtoGreeting, type JohtoScene, type JohtoStep } from './johtoIntro'
import type { RowanIo, RowanResult } from './rowanFlow'

/** Glissement du professeur qui laisse la place à la créature. */
export const OAK_SHIFT = 52
/** Écart des deux personnages au choix : le garçon à gauche, la fille à droite, comme sur la console. */
const SIDE = 64
const WHITE = [255, 255, 255]
/** Temps où la Ball est montrée avant de s'ouvrir. */
const BALL_WAIT = 30

export async function runJohto(io: RowanIo, texts: string[], scene: JohtoScene, pseudo: string, hour: number): Promise<RowanResult> {
  if (texts.length !== JOHTO_LINES) throw new Error('discours incomplet')
  const { tween, layer, clear, fadeOut, fadeIn, fade, slide } = introTools(io)
  let player = pseudo
  let gender: 0 | 1 = 0 // l'apparence
  let pronoun: Pronoun = 0
  const ours = heroChoice()
  let told = false // la note du pronom ne se répète pas
  io.names(player, scene.rival)
  const yesNo = async (): Promise<boolean> => (await io.menu('yesno', [JOHTO.yes, JOHTO.no], true)) === 0
  const creature = ({ frame, x, y, sx, sy }: JohtoStep, tint: number, dance = false): void => io.set({ creature: { frame, x, y, sx, sy, tint, a: 1, to: WHITE, dance } })

  // ---- le menu : l'aventure, ou droit au but
  io.sound('bgm')
  io.set({ bg: JOHTO_BG.menu })
  await fadeIn()
  await io.wait(20)
  while ((await io.menu('yesnoMiddle', [...JOHTO.infoChoices], false)) === 0) {
    await fadeOut()
    io.set({ bg: JOHTO_BG.adventure })
    await fadeIn()
    for (const t of JOHTO.adventure) await io.block(t, 4, (n) => 12 - n, 'dark')
    await fadeOut()
    io.set({ bg: JOHTO_BG.menu })
    await fadeIn()
  }
  await fadeOut()

  // ---- l'heure, puis le professeur
  io.set({ bg: JOHTO_BG.dark })
  await fadeIn()
  await io.wait(20)
  await io.say(johtoGreeting(hour))
  clear()
  await fadeOut()
  io.sound('oak')
  io.set({ bg: JOHTO_BG.oak, prof: { a: 1, x: 0 } })
  await tween(16, (k) => ({ veil: 1 - k }))
  await io.say(JOHTO.welcome)
  clear()

  // ---- la Ball et la créature
  await slide('prof', OAK_SHIFT, 2)
  await io.say(JOHTO.inhabited)
  clear()
  creature(scene.ball, 0)
  await io.wait(BALL_WAIT)
  io.sound('open')
  await tween(4, (k) => ({ flash: k, creature: { ...io.stage().creature!, tint: k } }))
  io.set({ flash: 0 }) // sur la console, le décor revient d'un coup ; seule la créature reste blanche
  for (const step of scene.leap) {
    creature(step, 1)
    await io.wait(step.time)
  }
  await tween(16, (k) => ({ creature: { ...io.stage().creature!, tint: 1 - k } }))
  creature(scene.idle[0], 0, true)
  io.sound('cry')
  await io.wait(40)
  await io.say(JOHTO.alongside)
  clear()
  await tween(16, (k) => ({ creature: { ...io.stage().creature!, a: 1 - k } }))
  io.set({ creature: null })
  await io.wait(30)
  await slide('prof', 0, 2)
  await io.say(JOHTO.aboutYou)

  // ---- l'apparence, le pronom, puis le nom (à la place de « garçon ou fille » de la console)
  for (;;) {
    await io.say(ours.look)
    clear()
    await fade('prof', 0)
    io.set({ boy: { a: 0, x: -SIDE }, girl: { a: 0, x: SIDE } })
    await fade('boy', 1)
    await fade('girl', 1)
    gender = 0
    for (;;) {
      io.set({ ...layer(gender ? 'girl' : 'boy', { a: 1 }), ...layer(gender ? 'boy' : 'girl', { a: 6 / 16 }) })
      const key = await io.input()
      const touched = key === 'boy' ? 0 : key === 'girl' ? 1 : null
      if (key === 'ok' || touched === gender) break
      gender = touched ?? ((1 - gender) as 0 | 1)
      io.sound('select')
    }
    const chosen = gender ? 'girl' : 'boy'
    await fade(gender ? 'boy' : 'girl', 0, 6)
    await slide(chosen, 0)
    await io.say(ours.confirm)
    const sure = await yesNo()
    clear()
    if (sure) {
      if (!told) await io.say(ours.note)
      told = true
      await io.say(ours.ask)
      pronoun = (await io.menu('yesno', [...ours.pronouns], false)) === 1 ? 1 : 0
      clear()
      await io.say(JOHTO.giveName)
      await io.wait(40)
      await fadeOut()
      player = await io.askName('player', pseudo)
      io.names(player, scene.rival)
      clear()
      await fadeIn()
      await io.say(pronoun ? JOHTO.nameGirl : JOHTO.nameBoy)
      const ok = await yesNo()
      clear()
      if (ok) break
      player = pseudo
      io.names(player, scene.rival)
    }
    await fade(chosen, 0)
    await fade('prof', 1)
  }

  // ---- la fin : le héros rétrécit
  const chosen = gender ? 'girl' : 'boy'
  await fade(chosen, 0)
  await fade('prof', 1)
  await io.say(JOHTO.end)
  io.sound('stop')
  await fadeOut()
  io.set({ page: null, prof: { a: 0, x: 0 }, ...layer(chosen, { a: 1, x: 0 }) })
  await fadeIn()
  await io.wait(30)
  io.sound('shrink')
  for (let k = 0; k < 4; k++) {
    io.set(layer(chosen, { shrink: k }))
    await io.wait(9)
  }
  await io.wait(9)
  await fadeOut()
  return { gender, playerName: player, rivalName: scene.rival, pronoun }
}
