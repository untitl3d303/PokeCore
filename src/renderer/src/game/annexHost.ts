// Salles annexes de la Zone de Combat côté hôte : affiche les messages de la ROM, le tableau du Salon des records (menu existant) et
// recopie les variables posées par le processus principal (src/main/frontierAnnex.ts). Met aussi à jour le pari du Parieur en fin de défi.
import { AN_BP_CLOSE, AN_BP_SHOW, AN_BP_UPDATE, AN_GAMBLER_GO, AN_GAMBLER_LOOK, AN_INFO, AN_IV_RATER, AN_MANIAC, AN_MAP_NAME, AN_NATURE, AN_RANK_SCROLL, AN_RANK_SHOW, AN_SPECIALS, AN_TUTOR_INDEX, AN_TUTOR_NAME, gamblerNext } from '@shared/frontierAnnex'
import { EM_FRONTIER_UTIL, VAR_TEMP_CHALLENGE_STATUS } from '@shared/battleTent'

const VAR_RESULT = 0x800d
const CHALLENGE_SAVING = 1
const CHALLENGE_WON = 3
const CHALLENGE_LOST = 4
const GET_CHALLENGE_STATUS = 0

interface Ctx {
  vars: Record<number, number>
  buffers: string[]
}
export interface AnnexHost {
  silent: boolean
  say: (text: string) => Promise<void> // message du jeu
  menu: (options: string[]) => Promise<number> // menu à choix (tableau du Salon des records : n'importe quelle touche le ferme)
  points?: (text: string) => void // solde de Points de Combat affiché ('' = fenêtre fermée)
  banner?: (text: string) => void // nom du lieu en haut de l'écran, sans arrêter le script
}
interface Info { vars: number[]; gambler: { challenge: number; set: number; mode: number; facility: number; state: number }; challenges: number[] }

// Menu défilant de la ROM dont chaque ligne finit par un prix (« NOM16BP » : Maîtres des capacités, Coin des échanges) : nom, espace, prix
export function listOptions(list: string[]): string[] {
  const re = /^(.*\D)(\d[\d,]*)(BP|PC)?$/
  if (list.length < 4 || !list.slice(0, -1).every((l) => re.test(l))) return list
  return list.map((l) => {
    const m = re.exec(l)
    return m ? `${m[1]}   ${m[2]}${m[3] ? ' ' + m[3] : ''}` : l
  })
}

export const isAnnexSpecial = (id: number): boolean => AN_SPECIALS.includes(id)

async function infoOf(): Promise<Info | null> {
  const r = await window.api.annexSpecial(AN_INFO, [0, 0, 0], {})
  return r?.str?.[0] ? (JSON.parse(r.str[0]) as Info) : null
}

export async function annexHostSpecial(id: number, ctx: Ctx | undefined, host: AnnexHost): Promise<number> {
  if (id === AN_BP_CLOSE) {
    host.points?.('')
    return 0
  }
  if (id === AN_BP_SHOW || id === AN_BP_UPDATE) {
    if (!host.silent) host.points?.((await window.api.annexSpecial(id, [0, 0, 0], {}))?.str?.[0] ?? '')
    return 0
  }
  const vars = ctx?.vars ?? {}
  const result = (v: number): number => {
    if (ctx) ctx.vars[VAR_RESULT] = v
    return v
  }
  const info = await infoOf()
  const vals: Record<number, number> = {}
  for (const k of info?.vars ?? []) vals[k] = vars[k] ?? 0
  const r = await window.api.annexSpecial(id, [vars[0x8004] ?? 0, vars[0x8005] ?? 0, vars[0x8006] ?? 0], vals)
  if (!r) return result(0)
  if (ctx && r.vars) Object.assign(ctx.vars, r.vars)
  const s = r.str ?? {}
  if (id === AN_TUTOR_NAME) {
    if (ctx) ctx.buffers[0] = s[0] ?? '' // {STR_VAR_1} : nom de l'attaque
    return 0
  }
  if (id === AN_TUTOR_INDEX || id === AN_IV_RATER) return 0
  if (host.silent) return 0
  if (id === AN_MAP_NAME) {
    if (s[0]) host.banner?.(s[0])
    return 0
  }
  if (id === AN_RANK_SHOW || id === AN_RANK_SCROLL) {
    // tableau : titre et niveau en tête, puis les trois lignes (seul le joueur peut y figurer)
    await host.menu([`${s[0] ?? ''}  ${s[1] ?? ''}`, ...(s[2] ?? '').split('\n')])
    return 0
  }
  if (id === AN_MANIAC || id === AN_NATURE || id === AN_GAMBLER_LOOK || id === AN_GAMBLER_GO) {
    if (s[0]) await host.say(s[0])
    return 0
  }
  return 0
}

// Fin de défi : l'appel GetChallengeStatus de la Zone (fonction utilitaire 0) range l'état du défi dans VAR_TEMP_0 ;
// le pari posé auprès du Parieur devient gagné ou perdu si c'est ce défi-là (FrontierGamblerSetWonOrLost).
export async function annexAfterTent(id: number, ctx: Ctx | undefined): Promise<void> {
  if (!ctx || id !== EM_FRONTIER_UTIL || (ctx.vars[0x8004] ?? 0) !== GET_CHALLENGE_STATUS) return
  const st = ctx.vars[VAR_TEMP_CHALLENGE_STATUS] ?? 0
  if (st !== CHALLENGE_SAVING && st !== CHALLENGE_LOST && st !== CHALLENGE_WON) return
  const info = await infoOf()
  if (!info) return
  const g = info.gambler
  ctx.vars[g.state] = gamblerNext(ctx.vars[g.state] ?? 0, ctx.vars[g.set] ?? 0, info.challenges, ctx.vars[g.facility] ?? 0, ctx.vars[g.mode] ?? 0, st === CHALLENGE_WON)
}
