// Nénucrique (étape B7a-2), hôte du renderer : Fan Club, loterie, dames du Centre. La logique est dans shared/lilycove* ;
// ici seulement les écrans (Sac, Coffret, choix de la réponse) et les données du processus principal.
import { tr } from '@shared/lang/tr'
import { todayNumber } from '@shared/dailyFlags'
import { EM_SHOW_DIPLOMA, LILYCOVE_API, lilycoveSpecial, type LilycoveData } from '@shared/lilycove'
import type { ScriptState, SpecialCtx } from '@shared/scriptVm'

export interface LilycoveUi {
  silent: boolean
  state: ScriptState
  menu: (options: string[]) => Promise<number> // -1 = annulé
  bag: () => Promise<number | null> // Sac complet : numéro d'objet de la ROM, null = annulé
  blocks: () => Promise<number> // Coffret à blocs en mode choix : rang du bloc, -1 = annulé
  say: (text: string) => Promise<void>
}

async function dataOf(): Promise<LilycoveData | null> {
  const r = await window.api.daycareSpecial(LILYCOVE_API, 0, 0)
  const json = r?.str?.[0]
  return json ? (JSON.parse(json) as LilycoveData) : null
}

export async function lilycoveHostSpecial(id: number, ctx: SpecialCtx | undefined, ui: LilycoveUi): Promise<number> {
  if (id === EM_SHOW_DIPLOMA) {
    // diplôme du {#Dex} de Hoenn : pas d'image de ROM, un message simple
    if (!ui.silent) await ui.say(tr('DIPLÔME\n{PLAYER} a rempli le {#Dex} de Hoenn.\nFélicitations !', 'DIPLOMA\n{PLAYER} completed the Hoenn {#Dex}.\nCongratulations!'))
    return 0
  }
  const data = await dataOf()
  if (!data || !ctx) return 0
  return lilycoveSpecial(id, ui.state, ctx, {
    data,
    day: todayNumber(),
    rand: Math.random,
    ladyWord: tr('Dame', 'Lady'),
    pickItem: async () => {
      if (ui.silent) return null
      const n = await ui.bag()
      if (n === null) return null
      await window.api.storyOp('removeitem', [n, 1]) // l'objet est donné à la dame
      return n
    },
    chooseAnswer: async (question, choices) => {
      if (ui.silent) return -1
      await ui.say(question)
      return ui.menu(choices)
    },
    pickBlock: async () => {
      const blocks = await window.api.safariBlocks()
      if (ui.silent || blocks.length === 0) return null
      const i = await ui.blocks()
      if (i < 0 || !blocks[i]) return null
      await window.api.blockToss(i) // le bloc est donné à la dame
      return blocks[i]
    }
  })
}
