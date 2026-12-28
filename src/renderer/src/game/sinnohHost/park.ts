// Parc de l'Amitié : l'écran de choix, avec les menus du jeu (dans le cadre, mode 2J compris).
import { tr } from '@shared/lang/tr'
import type { SinnohParkView } from '@shared/sinnohParkAsk'
import type { HostDeps, HostPart } from './types'

const PAGE = 7

// liste en pages ; -1 = retour. `from` garde la page d'un choix à l'autre
async function pick(d: HostDeps, rows: string[], from = { page: 0 }): Promise<number> {
  for (;;) {
    const page = from.page
    const shown = rows.slice(page * PAGE, (page + 1) * PAGE)
    const more = rows.length > PAGE
    const at = await d.choose([...shown, ...(more ? [tr('Suite', 'More')] : []), tr('Retour', 'Back')], true)
    if (at >= 0 && at < shown.length) return page * PAGE + at
    if (more && at === shown.length) from.page = (page + 1) % Math.ceil(rows.length / PAGE)
    else return -1
  }
}

async function choose(d: HostDeps): Promise<void> {
  const call = window.api.sinnohPark
  const first = await call({ op: 'list' })
  if (!first) return
  let view: SinnohParkView = first
  const ask = async (text: string): Promise<boolean> => (await d.ask?.(text)) ?? false
  for (;;) {
    if (view.error) await d.message(view.error)
    if (!view.sources.length && !view.waiting.length) return d.message(tr('Aucune autre partie Rouge Feu ou Émeraude à toi ici.', 'No FireRed or Emerald game of yours here.'))
    await d.message(tr(`Parc des Amis : ${view.waiting.length}/6 en attente.`, `Pal Park: ${view.waiting.length}/6 waiting.`))
    const top = [tr('Faire venir', 'Bring over'), tr('Renvoyer', 'Send back'), tr('Continuer', 'Continue')]
    const what = await d.choose(top, true)
    if (what === 0 && view.free) {
      const s = await pick(d, view.sources.map((x) => x.label))
      if (s < 0) continue
      const source: SinnohParkView['sources'][number] = view.sources[s]
      const chosen: string[] = []
      const from = { page: 0 }
      for (;;) {
        const rows = source.mons.map((m) => `${chosen.includes(m.uid) ? '> ' : ''}${m.label}`)
        const i = await pick(d, [tr(`Valider (${chosen.length})`, `Done (${chosen.length})`), ...rows], from)
        if (i < 0) { chosen.length = 0; break }
        if (i === 0) break
        const mon = source.mons[i - 1]
        if (mon.why) await d.message(mon.why)
        else if (chosen.includes(mon.uid)) chosen.splice(chosen.indexOf(mon.uid), 1)
        else if (chosen.length < view.free) chosen.push(mon.uid)
      }
      if (!chosen.length) continue
      const sure = tr(`${chosen.length} {#Mon} vont quitter « ${source.label} » pour de bon. Continuer ?`, `${chosen.length} {#Mon} will leave "${source.label}" for good. Continue?`)
      if (await ask(sure)) view = (await call({ op: 'deposit', from: source.id, uids: chosen })) ?? view
    } else if (what === 0) await d.message(tr('Le parc est complet.', 'The park is full.'))
    else if (what === 1) {
      const i = await pick(d, view.waiting.map((m) => m.label))
      if (i < 0) continue
      const mon: SinnohParkView['waiting'][number] = view.waiting[i]
      if (!mon.home) await d.message(tr('Sa partie d’origine n’est plus là (ou elle est ouverte).', 'Its game is gone (or open).'))
      else if (await ask(tr(`Renvoyer ${mon.label} dans sa partie ?`, `Send ${mon.label} back?`))) view = (await call({ op: 'return', uid: mon.uid })) ?? view
    } else return
  }
}

export const parkHost: HostPart = (op, _args, d) => {
  if (op !== 'parkchoose') return null
  return d.silent ? 0 : choose(d).then(() => 0, (e) => (console.error('Parc', e), 0))
}
