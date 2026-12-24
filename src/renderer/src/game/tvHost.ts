// Specials d'Émeraude côté hôte : écran des mots choisis, télé, interviews, reporters Gabby et Ty, chanson du barde.
// Les règles et les textes sont dans le processus principal (main/tvSpecials.ts).
import type { ChatRequest } from '@shared/easyChat'
import type { SpecialResult } from '@shared/daycare'
import type { ObjectEvent } from '@shared/maps'
import { EC_DONE, EC_SET_WORD, FLAG_SYS_CHAT_USED, FLAG_SYS_TV_WATCH, TV_SPECIAL_IDS, TV_SPECIALS as TV } from '@shared/tvShows'
import { EASY_CHAT_SCREEN } from '@shared/specialCoverage'

const VAR_RESULT = 0x800d
const VAR_TEMP_3 = 0x4003
const LITTLEROOT_HOUSES = [0x0100, 0x0102] // rez-de-chaussée des maisons de Bourg-en-Vol (groupe << 8 | carte)

interface Ctx {
  vars: Record<number, number>
  buffers: string[]
  flags?: Set<number>
}

export interface TvHost {
  silent: boolean
  screen: (request: ChatRequest) => Promise<number[] | null>
  say: (text: string) => Promise<void>
  sayAuto: (text: string) => Promise<void> // chanson : le texte s'écrit et se ferme seul
  talked?: number
  objects: () => ObjectEvent[]
  map: () => number | undefined // carte du moment (groupe << 8 | numéro)
}

export const isTvSpecial = (id: number): boolean => id === EASY_CHAT_SCREEN || TV_SPECIAL_IDS.includes(id)

export async function tvHostSpecial(id: number, ctx: Ctx | undefined, host: TvHost): Promise<number> {
  const vars = ctx?.vars ?? {}
  const set = (k: number, v: number): void => {
    if (ctx) ctx.vars[k] = v
  }
  const ask = async (v8004 = 0, v8005 = 0, special = id): Promise<SpecialResult> => (await window.api.daycareSpecial(special, v8004, v8005)) ?? { result: 0 }
  const apply = (r: SpecialResult): void => {
    if (ctx && r.str) for (const [k, v] of Object.entries(r.str)) if (Number(k) < 3) ctx.buffers[Number(k)] = v
    if (ctx && r.vars) Object.assign(ctx.vars, r.vars)
  }
  const answer = (r: SpecialResult): number => {
    apply(r)
    set(VAR_RESULT, r.result)
    return r.result
  }

  if (id === EASY_CHAT_SCREEN) {
    const type = vars[0x8004] ?? 0
    if (host.silent) return answer({ result: 0 })
    const r = await ask(type, (vars[0x8005] ?? 0) | ((vars[0x8006] ?? 0) << 8))
    const words = r.chat ? await host.screen(r.chat) : null
    if (!words) return answer({ result: 0 })
    for (let i = 0; i < words.length; i++) await ask(i, words[i], EC_SET_WORD)
    const done = await ask(0, 0, EC_DONE)
    if (type === 0 && done.result) ctx?.flags?.add(FLAG_SYS_CHAT_USED)
    return answer(done)
  }
  if (id === TV.showProfile || id === TV.playBard) {
    if (host.silent) return 0
    const text = (await ask(vars[0x8004] ?? 0)).str?.[3]
    if (text) await (id === TV.playBard ? host.sayAuto(text) : host.say(text))
    return 0
  }
  if (id === TV.doShow || id === TV.gabbyShow) {
    if (host.silent) return answer({ result: 1 })
    const r = await ask(vars[0x8004] ?? 0)
    if (r.str?.[3]) await host.say(r.str[3])
    return answer({ result: r.result })
  }
  if (id === TV.reset) {
    const r = await ask()
    if (r.result) ctx?.flags?.delete(FLAG_SYS_TV_WATCH) // une émission attend : le poste n'est pas « déjà vu »
    return 0
  }
  if (id === TV.momDad) {
    let who = LITTLEROOT_HOUSES.includes(host.map() ?? -1) ? 1 : (vars[VAR_TEMP_3] ?? 0)
    if (who !== 1 && who !== 2) who = Math.random() < 0.5 ? 1 : 2
    set(VAR_TEMP_3, who)
    apply(await ask(who))
    return 0
  }
  if (id === TV.gabbyIds) {
    // les deux reporters : celui à qui l'on parle et son voisin
    const objects = host.objects()
    const me = objects.find((o) => o.localId === (host.talked ?? vars[0x800f]))
    const other = me && objects.find((o) => o.localId !== me.localId && o.trainer && Math.abs(o.x - me.x) + Math.abs(o.y - me.y) === 1)
    set(0x8004, me?.localId ?? 0)
    set(0x8005, other?.localId ?? me?.localId ?? 0)
    return 0
  }
  if (id === TV.before) return answer(await ask(vars[0x8004] ?? 0, vars[0x8005] ?? 0))
  if (id === TV.after) {
    await ask(vars[0x8007] ?? 0, vars[0x8005] ?? 0)
    return 0
  }
  if (id === TV.gabbyAfter) {
    await ask(host.map() ?? 0)
    return 0
  }
  if (id === TV.pokeNews) return answer(await ask())
  const r = await ask(vars[0x8004] ?? 0)
  apply(r)
  return r.result
}
