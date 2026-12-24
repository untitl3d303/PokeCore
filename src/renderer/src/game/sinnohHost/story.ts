// Commandes d'histoire propres à un lieu : ce que la fenêtre fait pour les scripts de Sinnoh.
import { sysIds } from '@shared/gameProfile'
import { DS_SYS, SINNOH_STARTERS } from '@shared/sinnohRun/story'
import { tr } from '@shared/lang/tr'
import { currentLocation } from '../saveLocation'
import type { HostDeps, HostPart } from './types'

const NONE = 255 // rien choisi

async function pickMon(d: HostDeps): Promise<number> {
  const names: string[] = []
  for (let i = 0; i < 6; i++) {
    const mon = await window.api.partySlot(i)
    if (mon) names.push(mon.name)
  }
  const i = await d.choose(names, true)
  return i < 0 ? NONE : i
}

async function pickMove(slot: number, d: HostDeps): Promise<number> {
  const info = await window.api.relearnInfo(slot)
  const i = info ? await d.choose(info.known, true) : -1
  return i < 0 ? NONE : i
}

// Maître des capacités : 0 = apprise, 255 = rien
async function remind(slot: number, d: HostDeps): Promise<number> {
  const info = await window.api.relearnInfo(slot)
  if (!info || info.egg || info.moves.length === 0) return NONE
  const i = await d.choose(info.moves.map((m) => m.name), true)
  if (i < 0) return NONE
  let forget: number | undefined
  if (info.known.length >= 4) {
    await d.message(tr('Quelle capacité oublier ?', 'Which move should be forgotten?'))
    const j = await d.choose(info.known, true)
    if (j < 0) return NONE
    forget = j
  }
  const r = await window.api.relearnTeach(slot, info.moves[i].id, forget)
  await d.message(r.message)
  return r.ok ? 0 : NONE
}

const CANCEL = 0xfffe // liste d'attaques quittée

async function tutorPick(slot: number, place: number, d: HostDeps): Promise<number> {
  const names = (await window.api.getNames())?.moves ?? []
  const colors = [tr('rouge', 'red'), tr('bleu', 'blue'), tr('jaune', 'yellow'), tr('vert', 'green')]
  const moves: number[] = []
  const labels: string[] = []
  for (let i = 0; ; i++) {
    const move = await window.api.storyOp('sinnohtutorat', [slot, place, i])
    if (!move) break
    const price = await window.api.storyOp('sinnohtutorprice', [move])
    const cost = colors.map((c, k) => [(price >> (4 * k)) & 15, c] as const).filter(([n]) => n > 0).map(([n, c]) => `${n} ${c}`)
    moves.push(move)
    labels.push(`${names[move] ?? move} (${cost.join(', ')})`)
  }
  const i = await d.choose(labels, true)
  return i < 0 ? CANCEL : moves[i]
}

// Maître d'une seule attaque : 0 = apprise, 255 = rien
async function teach(slot: number, move: number, d: HostDeps): Promise<number> {
  const info = await window.api.relearnInfo(slot)
  if (!info || info.egg) return NONE
  let at = info.known.length
  if (at >= 4) {
    await d.message(tr('Quelle capacité oublier ?', 'Which move should be forgotten?'))
    at = await d.choose(info.known, true)
    if (at < 0) return NONE
  }
  await window.api.storyOp('sinnohsetmove', [slot, at, move])
  return 0
}

// La pension existante : mêmes demandes que sur GBA, ses noms recopiés dans les textes à trous
async function daycare(id: number, value: number, buffers?: string[], copy?: [number, number][]): Promise<number> {
  const r = await window.api.daycareSpecial(id, value, 0)
  for (const [from, to] of copy ?? []) if (buffers) buffers[to] = r?.str?.[from as 0] ?? ''
  return r?.result ?? 0
}

export const storyHost: HostPart = (op, args, d) => {
  switch (op) {
    case 'sysFlag': // drapeaux de la ROM d'appui : dex et chaussures de course
      return window.api.getSaveStatus().then((s) => sysIds(s.region)[Number(args[0]) === DS_SYS.dex ? 'dexGet' : 'runShoes'])
    case 'starter': { // boîte de choix des trois monstres de départ
      if (d.silent) return SINNOH_STARTERS[0]
      return window.api.sinnohStarter(-1).then(async (labels) => {
        const picked = await d.starterCase?.()
        if (picked !== undefined && picked !== null) return SINNOH_STARTERS[picked] ?? SINNOH_STARTERS[0]
        const known = await window.api.getNames()
        const names: string[] = labels ?? SINNOH_STARTERS.map((n) => known?.species[n] || String(n))
        await d.message(tr('Choisis ton premier {#Mon}.', 'Choose your first {#Mon}.'))
        const i = await d.choose(names, false)
        return SINNOH_STARTERS[i] ?? SINNOH_STARTERS[0]
      })
    }
    case 'firstBattle': return d.silent ? 0 : d.fight(Number(args[0])).then(() => 0)
    case 'demo': return d.silent ? 0 : d.demo().then(() => 0)
    case 'pickMon': return d.silent ? 255 : pickMon(d)
    case 'pickMove': return d.silent ? 255 : pickMove(Number(args[0]), d)
    case 'remind': return d.silent ? 255 : remind(Number(args[0]), d)
    case 'tutorPick': return d.silent ? CANCEL : tutorPick(Number(args[0]), Number(args[1]), d)
    case 'tutorForget': return d.silent ? 4 : pickMove(Number(args[0]), d).then((i) => (i === NONE ? 4 : i))
    case 'teach': return d.silent ? NONE : teach(Number(args[0]), Number(args[1]), d)
    case 'daycare': return daycare(Number(args[0]), Number(args[1]), args[2] as string[] | undefined, args[3] as [number, number][] | undefined)
    case 'safari': { // entrée (0) ou sortie (1) du Grand Marais
      const at = currentLocation()
      return window.api.storyOp('sinnohsafari', Number(args[0]) === 0 && at ? [0, at.group, at.index, at.x, at.y] : [1])
    }
    case 'nickname': return d.silent ? 0 : d.nickname(Number(args[0])).then(() => 0)
  }
  return null
}
