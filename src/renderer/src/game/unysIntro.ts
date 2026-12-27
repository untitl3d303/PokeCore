// Début de partie de Blanc 2 à l'écran : branche le déroulé (shared/unysIntroFlow) sur la boîte de dialogue, les menus,
// l'écran de saisie de nom et le héros de la carte.
import { unysIntroFlow, type UnysIntroTexts } from '@shared/unysIntroFlow'
import { closeScriptDialog, openDialog, openDialogAuto, setNameVars } from './dialogBus'
import type MapScene from './MapScene'

const OTHER_SHEET = 1100 // planche de l'autre héros (main/nds/gen5/unysSheets)

export interface UnysIntroDeps {
  scene: MapScene | null
  girl: boolean // héros déjà dessiné sur la carte
  setMenu: (menu: { options: string[]; cancelable: boolean; resolve: (i: number) => void }) => void
  setNicknameFor: (ask: { slot: number; name: string; species: string; title: string; save: (name: string | null) => void; done: () => void }) => void
  askQuestion: (text: string) => Promise<boolean>
}

/** Joue le début de partie et rend le héros choisi ; null sans les textes de la ROM (ancienne question). */
export async function playUnysIntro(payload: string | null, d: UnysIntroDeps): Promise<{ gender: 0 | 1; pronoun: 0 | 1 } | null> {
  if (!payload) return null
  const texts = JSON.parse(payload) as UnysIntroTexts
  const choice = await unysIntroFlow(texts, {
    say: (text) => new Promise((done) => openDialog(text, done)),
    ask: d.askQuestion,
    choose: async (text, options) => {
      await openDialogAuto(text)
      const pick = await new Promise<number>((resolve) => d.setMenu({ options, cancelable: false, resolve }))
      closeScriptDialog()
      return pick
    },
    name: (title, initial) => new Promise((save) => d.setNicknameFor({ slot: -1, name: initial, species: '', title, save, done: () => {} })),
    show: (gender) => d.scene?.showHero((gender === 1) === d.girl ? 0 : OTHER_SHEET),
    apply: async (c) => {
      await window.api.sinnohGender(c.gender, c.pronoun, c.name)
      setNameVars({ RIVAL: texts.rival, PLAYER: c.name })
    }
  })
  return choice
}
