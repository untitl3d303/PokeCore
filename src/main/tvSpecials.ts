// Specials d'Émeraude de la télé, des mots choisis, des reporters Gabby et Ty et de la chanson du barde (processus
// principal). Données de la ROM lues à la volée ; ce qui se garde est dans SaveData.tv.
import { readFile } from 'fs/promises'
import { join } from 'path'
import { bardText, EC_EMPTY, EC_HANDLED, EC_TYPE, isEmptyPhrase, padWords, phraseChanged, phraseText, type ChatRequest } from '@shared/easyChat'
import {
  EC_DONE, EC_SET_WORD, gabbyAfter, gabbyBattleNum, gabbyBefore, gabbyStep, gabbyTrivia, interviewBefore, randomActiveShow,
  SHOW, SHOW_KINDS, showStep, TV_SPECIAL_IDS, TV_SPECIALS as TV, type BattleFacts, type Hole, type Show, type ShowStep, type TvSave
} from '@shared/tvShows'
import { EASY_CHAT_SCREEN } from '@shared/specialCoverage'
import type { SpecialResult } from '@shared/daycare'
import type { SaveData } from '@shared/mon'
import { trainerStart } from './battleSnapshot'
import { currentSession } from './contestSpecials'
import { loadGameNames } from './frNames'
import { gameDex } from './gameData'
import { readChatRom } from './gbaEasyChatScreen'
import { engineOf } from './gbaMaps'
import { readTvTexts } from './gbaTvText'
import { cacheDirFor } from './mapCache'
import { activeRom } from './romStore'
import { activeReader } from './romSpecials'
import { loadSave, writeSave } from './saveStore'
import { chatGroups, wordText } from './tvWords'

// En mémoire, comme la console : interview en cours, saisie en cours, déroulé de l'émission, chanson essayée.
let draft: { slot: number; show: Show } | null = null
let input: { type: number; index: number; before: number[]; words: number[] } | null = null
let showState = 0
let newSong: number[] | null = null
let snapshot: { hp: number[]; pp: number[][]; items: Record<string, number> } | null = null

trainerStart.run = async () => {
  const save = await loadSave()
  snapshot = { hp: save.party.map((m) => m.currentHp), pp: save.party.map((m) => [...(m.pp ?? [])]), items: { ...save.items } }
}

const dexNum = (species: string): number => gameDex.species.get(species).num

// Ce qui s'est passé pendant le combat : comparaison avec l'équipe et le Sac d'avant.
function battleFacts(save: SaveData): BattleFacts {
  const before = snapshot
  const party = save.party.filter((m) => !m.egg)
  let move = ''
  save.party.forEach((m, i) => m.moves.forEach((name, k) => { if (!move && (m.pp?.[k] ?? 0) < (before?.pp[i]?.[k] ?? 0)) move = name }))
  return {
    damaged: !before || save.party.some((m, i) => m.currentHp < (before.hp[i] ?? 0)),
    lost: save.party.some((m, i) => m.currentHp <= 0 && (before?.hp[i] ?? 0) > 0),
    item: !!before && Object.entries(before.items).some(([k, n]) => (save.items[k] ?? 0) < n),
    ball: false, // une Ball ne se lance pas sur un dresseur ici
    mon1: party[0] ? dexNum(party[0].species) : 0,
    mon2: party[1] ? dexNum(party[1].species) : party[0] ? dexNum(party[0].species) : 0,
    move: gameDex.moves.get(move || party[0]?.moves[0] || '').num || 0
  }
}

async function placeName(packed: number): Promise<string> {
  const rom = await activeRom()
  if (!rom) return ''
  try {
    const read = async <T>(n: string): Promise<T> => JSON.parse(await readFile(join(cacheDirFor(rom.sha1), n), 'utf-8')) as T
    const map = (await read<{ maps: { group: number; index: number; mapsec: number }[] }>('index.json')).maps.find((m) => m.group === packed >> 8 && m.index === (packed & 255))
    return map ? ((await read<Record<string, string>>('mapnames.json'))[String(map.mapsec)] ?? '') : ''
  } catch {
    return ''
  }
}

export async function tvSpecial(id: number, v8004: number, v8005: number): Promise<SpecialResult | null> {
  if (id !== EASY_CHAT_SCREEN && id !== EC_SET_WORD && id !== EC_DONE && !TV_SPECIAL_IDS.includes(id)) return null
  const reader = await activeReader()
  if (!reader || engineOf(reader) !== 'emerald') return { result: 0 } // Rouge Feu : comme avant (abandonné)
  if (id === EC_SET_WORD) {
    if (input && v8004 >= 0 && v8004 < input.words.length) input.words[v8004] = v8005
    return { result: 0 }
  }
  const chat = readChatRom(reader)
  const names = await loadGameNames()
  const save = await loadSave()
  const tv: TvSave = save.tv ?? {}
  const shows = tv.shows ?? []
  const keep = async (r: SpecialResult): Promise<SpecialResult> => {
    save.tv = tv
    await writeSave(save)
    return r
  }
  const word = (w: number): string => (chat ? wordText(reader, chat, names, w) : '')
  const species = (n: number): string => names?.species[n] ?? ''

  if (id === EASY_CHAT_SCREEN) {
    const type = v8004
    const index = v8005 >> 8
    const template = chat?.templates[type]
    if (!chat || !template || !EC_HANDLED.includes(type)) return { result: 0 }
    const n = template.columns * template.rows
    const current: number[] | undefined =
      type === EC_TYPE.profile ? tv.profile
      : type >= EC_TYPE.battleStart && type <= EC_TYPE.battleLost ? tv.battle?.[type - 1]
      : type === EC_TYPE.interview ? draft?.show.words
      : type === EC_TYPE.fanClub || type === EC_TYPE.contest ? [draft?.show.words[index] ?? EC_EMPTY]
      : type === EC_TYPE.bard ? (tv.bard ?? chat.bard)
      : type === EC_TYPE.trendy ? save.dewfordTrend?.words
      : undefined
    const words = padWords(current, n)
    input = { type, index, before: words, words: [...words] }
    const request: ChatRequest = { ...template, type, words, groups: chatGroups(reader, chat, names, save) }
    return { result: 0, chat: request }
  }
  if (id === EC_DONE) {
    const done = input
    input = null
    if (!done || !phraseChanged(done.before, done.words) || (isEmptyPhrase(done.words) && done.type !== EC_TYPE.bard)) return { result: 0 }
    const w = done.words
    const vars: Record<number, number> = {}
    if (done.type === EC_TYPE.profile) tv.profile = w
    else if (done.type <= EC_TYPE.battleLost) {
      tv.battle = [0, 1, 2].map((i) => (i === done.type - 1 ? w : (tv.battle?.[i] ?? [])))
    } else if (done.type === EC_TYPE.interview && draft) draft.show.words = w
    else if ((done.type === EC_TYPE.fanClub || done.type === EC_TYPE.contest) && draft) draft.show.words = padWords(draft.show.words, 2).map((x, i) => (i === done.index ? w[0] : x))
    else if (done.type === EC_TYPE.bard) newSong = w
    else if (done.type === EC_TYPE.gabby && tv.gabby) tv.gabby.quote = w[0]
    else if (done.type === EC_TYPE.trendy && w.length >= 2) {
      // 1re expression proposée : toujours adoptée ; ensuite une chance sur deux d'être plus « à la mode » (simplifié)
      const first = !save.dewfordTrend || !save.dewfordTrend.changed
      const accepted = first || Math.random() < 0.5
      if (accepted) save.dewfordTrend = { words: [w[0], w[1]], luck: Math.floor(Math.random() * 65536), changed: true }
      vars[0x8004] = accepted ? 1 : 0
    }
    return keep({ result: 1, vars })
  }
  if (id === TV.showProfile) return { result: 0, str: { 3: phraseText(padWords(tv.profile, 4), 2, word) } }
  if (id === TV.bardChanged) return { result: tv.bard ? 1 : 0 }
  if (id === TV.playBard) {
    const song = (v8004 ? newSong : null) ?? tv.bard ?? chat?.bard
    return { result: 0, str: song?.length === 6 ? { 3: bardText(song, word) } : {} }
  }
  if (id === TV.saveBard) {
    if (newSong) tv.bard = newSong
    return keep({ result: 0 })
  }

  // --- interviews ---
  if (id === TV.before) {
    draft = null
    const kind = v8005
    if (!SHOW_KINDS.includes(kind)) return { result: 0 }
    const session = kind === SHOW.bravo ? currentSession() : null
    if (kind === SHOW.bravo && !session) return { result: 1 }
    const next = interviewBefore(shows, kind)
    if (next.done) return { result: 1 }
    const lead = save.party.find((p) => !p.egg)
    const mon = session ? save.party[session.slot] : lead
    const num = mon ? dexNum(mon.species) : 0
    draft = { slot: next.slot, show: { kind, active: false, words: [], species: num, nickname: mon?.nickname } }
    if (session) draft.show.contest = { category: session.category, rank: session.rank, place: session.outcome?.placing[3] ?? 0 }
    tv.shows = next.shows
    return keep({ result: 0, vars: { 0x8006: next.slot }, str: { 0: species(num), 1: mon?.nickname || species(num) } })
  }
  if (id === TV.after) {
    if (!draft || draft.show.kind !== v8005 || isEmptyPhrase(padWords(draft.show.words, 1))) return { result: 0 }
    if (v8005 === SHOW.opinions) draft.show.question = v8004
    tv.shows = [...shows.filter((s) => s.kind !== v8005), { ...draft.show, words: draft.show.words.map((w) => w ?? EC_EMPTY), active: true }]
    draft = null
    return keep({ result: 0 })
  }
  if (id === TV.contestString) {
    const c = draft?.show.contest ?? shows[v8004]?.contest
    return { result: 0, str: { 1: readTvTexts(reader)?.std[c?.category ?? 0] ?? '' } }
  }
  if (id === TV.inQueue) return { result: shows.some((s) => s.kind === v8004 && s.active) ? 1 : 0 }

  // --- télé ---
  if (id === TV.reset) {
    showState = 0
    return { result: shows.some((s) => s.active) || tv.gabby?.onAir ? 1 : 0 }
  }
  if (id === TV.homeNews || id === TV.pokeNews) return { result: 0 } // flashs et films : pas d'émission de ce genre
  if (id === TV.randomShow) return { result: randomActiveShow(shows, Math.random) }
  if (id === TV.nextShow) return { result: v8004 }
  if (id === TV.selectedShow) return { result: shows[v8004]?.active ? shows[v8004].kind : 0 }
  if (id === TV.momDad) {
    const t = readTvTexts(reader)
    return { result: 0, str: { 0: (v8004 === 2 ? t?.dad : t?.mom) ?? '' } }
  }
  const say = async (texts: string[] | undefined, step: ShowStep, phrase: () => string): Promise<string> => {
    const hole = async (h: Hole | undefined): Promise<string> => {
      if (h === undefined) return ''
      if (typeof h === 'string') return h
      if ('word' in h) return word(h.word)
      if ('species' in h) return species(h.species)
      if ('move' in h) return names?.moves[h.move] ?? ''
      if ('category' in h) return readTvTexts(reader)?.std[h.category] ?? ''
      if ('rank' in h) return readTvTexts(reader)?.std[5 + h.rank] ?? ''
      if ('place' in h) return tv.gabby?.place ?? ''
      return save.trainerName
    }
    if (step.text === 'phrase') return phrase()
    const holes = { 1: await hole(step.holes[1]), 2: await hole(step.holes[2]), 3: await hole(step.holes[3]) }
    return (texts?.[step.text] ?? '').replace(/\{STR([123])\}/g, (_all, n: '1' | '2' | '3') => holes[n]).replace(/\{PLAYER\}/g, save.trainerName)
  }
  if (id === TV.doShow) {
    const show = shows[v8004]
    if (!show) return { result: 1 }
    const step = showStep(show, showState)
    const message = await say(readTvTexts(reader)?.shows[show.kind], step, () => phraseText(show.words, 2, word))
    showState = step.done ? 0 : step.next
    if (!step.done) return { result: 0, str: { 3: message } }
    show.active = false
    return keep({ result: 1, str: { 3: message } })
  }

  // --- reporters Gabby et Ty ---
  if (id === TV.gabbyBattleNum) return { result: gabbyBattleNum(tv.gabby) }
  if (id === TV.gabbyOnAir) return { result: tv.gabby?.onAir ? 1 : 0 }
  if (id === TV.gabbyBefore) {
    tv.gabby = gabbyBefore(tv.gabby, battleFacts(save))
    snapshot = null
    return keep({ result: 0 })
  }
  if (id === TV.gabbyTrivia) return { result: gabbyTrivia(tv.gabby) }
  if (!tv.gabby) return { result: 0 }
  if (id === TV.gabbyAfter) {
    tv.gabby = gabbyAfter(tv.gabby, await placeName(v8004))
    return keep({ result: 0 })
  }
  if (id === TV.gabbyQuote) {
    const quote = tv.gabby.quote
    if (quote === undefined || quote === EC_EMPTY) return { result: 0 }
    tv.gabby.quote = undefined
    return keep({ result: 1, str: { 0: word(quote) } })
  }
  if (id === TV.gabbyShow) {
    const step = gabbyStep(tv.gabby, showState)
    const message = await say(readTvTexts(reader)?.gabby, step, () => '')
    showState = step.done ? 0 : step.next
    if (!step.done) return { result: 0, str: { 3: message } }
    tv.gabby.onAir = false
    return keep({ result: 1, str: { 3: message } })
  }
  return { result: 0 }
}
