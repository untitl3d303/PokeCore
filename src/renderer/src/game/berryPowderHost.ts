// Poudre Baies et Croque-Baies : specials des scripts (marchand, guichet du Coin Direct), côté écran.
import { tr } from '@shared/lang/tr'
import { speedText } from '@shared/berryCrush'
import * as P from '@shared/berryPowder'

export interface PowderUi {
  silent: boolean
  label: () => Promise<string> // « Poudre », lu dans la ROM
  window: (w: { label: string; amount: number } | null) => void
  say: (text: string) => Promise<void>
  crush: () => Promise<void> // écran du Croque-Baies, jusqu'à sa fermeture
}

export const isPowderSpecial = (id: number): boolean => P.POWDER_SPECIALS.includes(id) || id === P.WIRELESS || id === P.LEAD_GROUP || id === P.JOIN_GROUP

const op = (name: string, args: number[] = []): Promise<number> => window.api.storyOp(name, args)

async function showWindow(ui: PowderUi): Promise<void> {
  ui.window({ label: await ui.label(), amount: await op('powder') })
}

// `arg` = VAR_0x8004 ; renvoie ce que le script lit
export async function powderHostSpecial(id: number, arg: number, ui: PowderUi): Promise<number> {
  if (id === P.HAS_BERRY) return op('hasberry')
  if (id === P.FR_HAS_POWDER || id === P.EM_HAS_POWDER) return (await op('powder')) >= arg ? 1 : 0
  if (id === P.FR_TAKE_POWDER || id === P.EM_TAKE_POWDER) return op('takepowder', [arg])
  if (id === P.WIRELESS) return (await op('checkitem', [P.POWDER_JAR, 1])) === 1 ? 1 : 0 // scriptVm ne l'appelle qu'au guichet du Coin Direct
  if (ui.silent) return 0
  if (id === P.POWDER_SHOW || id === P.POWDER_PRINT) await showWindow(ui)
  else if (id === P.POWDER_HIDE) ui.window(null)
  else if (id === P.LEAD_GROUP || id === P.JOIN_GROUP) {
    if (arg === P.GROUP_BERRY_CRUSH) await ui.crush()
    else await ui.say(tr('Échange et combat entre joueurs : passez par le salon.', 'Trading and battling between players: use the lobby.'))
  } else if (id === P.CRUSH_RANKING) {
    const assets = (await window.api.berryCrushGet())?.assets
    if (!assets) return 0
    const t = assets.texts
    const lines: string[] = []
    for (let k = 0; k < 3; k++) {
      const v = speedText(await op('crushrecord', [k]))
      lines.push(`${t.playersCount.replace('{1}', String(k + 2))} : ${t.decimal.replace('{1}', String(v.whole)).replace('{2}', v.frac)} ${t.perSec.trim()}`)
    }
    await ui.say(`${t.title}\n${t.speedRanking}\f${lines.join('\f')}`)
  }
  return 0
}
