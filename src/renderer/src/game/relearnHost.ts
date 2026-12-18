// Maître des attaques côté hôte : écran Équipe pour choisir le monstre, liste des attaques, attaque à oublier ; la liste
// et l'apprentissage viennent du processus principal (src/main/moveRelearner.ts). Le Cœur d'écaille reste dans le script.
import { tr } from '@shared/lang/tr'
import { IS_SELECTED_EGG, PARTY_NOTHING_CHOSEN, RELEARN_CHOOSE, RELEARN_TEACH } from '@shared/relearner'

const VAR_RESULT = 0x800d

export interface RelearnHost {
  silent: boolean
  pickParty: () => Promise<number> // place choisie, -1 = annulé
  menu: (options: string[]) => Promise<number> // indice, -1 = annulé
  say: (text: string) => Promise<void>
}

interface Ctx {
  vars: Record<number, number>
}

export async function relearnSpecial(id: number, ctx: Ctx | undefined, host: RelearnHost): Promise<number> {
  const vars = ctx?.vars ?? {}
  const slot = vars[0x8004] ?? PARTY_NOTHING_CHOSEN
  if (id === IS_SELECTED_EGG) {
    const egg = host.silent ? false : !!(await window.api.relearnInfo(slot))?.egg
    vars[VAR_RESULT] = egg ? 1 : 0
    return egg ? 1 : 0
  }
  if (id === RELEARN_CHOOSE) {
    const i = host.silent ? -1 : await host.pickParty()
    vars[0x8004] = i < 0 ? PARTY_NOTHING_CHOSEN : i
    vars[0x8005] = i < 0 ? 0 : ((await window.api.relearnInfo(i))?.moves.length ?? 0)
    return 0
  }
  if (id === RELEARN_TEACH) {
    vars[0x8004] = 0
    const info = host.silent ? null : await window.api.relearnInfo(slot)
    while (info && info.moves.length > 0) {
      const i = await host.menu(info.moves.map((m) => `${m.name}  ${tr('Niv.', 'Lv.')}${m.level}`))
      if (i < 0) break
      const move = info.moves[i]
      let forget: number | undefined
      if (info.known.length >= 4) {
        const j = await host.menu([...info.known.map((m) => tr(`Oublier ${m}`, `Forget ${m}`)), tr(`Ne pas apprendre ${move.name}`, `Don't learn ${move.name}`)])
        if (j < 0 || j >= info.known.length) continue
        forget = j
      }
      const r = await window.api.relearnTeach(slot, move.id, forget)
      await host.say(r.message)
      if (r.ok) {
        vars[0x8004] = 1
        break
      }
    }
    return 0
  }
  return 0
}
