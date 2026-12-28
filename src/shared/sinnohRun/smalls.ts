// Petits restes de Platine : instructions « ds » jouées par runScript.
import { EC_EMPTY, type ChatGroup, type ChatRequest } from '../easyChat'
import { EC_COUNTS } from '../johtoPrimo'
import { tr } from '../lang/tr'
import type { DsState } from '../sinnohOps'
import type { SinnohOp } from './types'

const TOUGH = 9 // rang du groupe des mots à la mode
// mots choisis pendant le script : la variable garde leur rang (à partir de 1)
const picked = new WeakMap<DsState, string[]>()

export const smallsOp: SinnohOp = async (op, a, c) => {
  if (!op.startsWith('dss_')) return null
  const { vars, host, state } = c
  const value = (v: number): number => (v >= 0x4000 ? vars[v] ?? 0 : v)
  const story = async (name: string, args: number[]): Promise<number> => (await host.story?.(name, args)) ?? 0
  switch (op) {
    case 'dss_diploma':
      c.decision()
      // la ROM montre le diplôme entre son fondu au noir et son retour : on éclaire le temps de le lire
      await host.fade?.(0)
      await host.ds?.('diploma', a[0])
      await host.fade?.(1)
      return true
    case 'dss_journal': await story('journal', a.map(value)); return true
    case 'dss_birthday': vars[a[0]] = (await host.ds?.('birthday')) ?? 0; return true
    case 'dss_wordsall': vars[a[0]] = await story('toughword', [0]); return true
    case 'dss_wordlearn': { // [réponse, emplacement du texte, liste]
      const word = await story('toughword', [1])
      vars[a[0]] = word
      if (word !== 0xffff) state.buffers[value(a[1])] = c.textAt(a[2] + word)
      return true
    }
    case 'dss_word': { // [réponse, mot, second mot ou 0, noms des groupes, une liste par groupe]
      c.decision()
      const slots = a[2] ? [a[1], a[2]] : [a[1]]
      const known = await story('toughword', [2])
      let next = 0
      const texts = new Map<number, string>()
      const groups: ChatGroup[] = EC_COUNTS.map((count, g) => {
        const first = next
        next += count
        const words = Array.from({ length: count }, (_, i) => ({ id: first + i, text: c.textAt(a[4 + g] + i) }))
          .filter((w, i) => w.text && !/^-+$/.test(w.text) && (g !== TOUGH || (known >>> i) & 1))
        for (const w of words) texts.set(w.id, w.text)
        return { id: g, name: c.textAt(a[3] + g), words }
      }).filter((g) => g.words.length > 0)
      const request: ChatRequest = {
        type: 0, words: slots.map(() => EC_EMPTY), columns: slots.length, rows: 1, groups,
        title: tr('Mots choisis', 'Easy chat'), instructions: [tr('Choisis les mots.', 'Choose the words.')], confirm: [tr('Valider ?', 'Confirm?')]
      }
      let chosen: number[] | null = null
      await host.ds?.('jochat', request, (w: number[] | null) => (chosen = w))
      const ids = chosen as number[] | null
      if (!ids || ids.some((id) => !texts.has(id))) {
        vars[a[0]] = 0 // annulé
        return true
      }
      let list = picked.get(state)
      if (!list) picked.set(state, (list = []))
      for (let i = 0; i < slots.length; i++) vars[slots[i]] = list.push(texts.get(ids[i])!)
      vars[a[0]] = 1
      return true
    }
    case 'dss_wordbuf': state.buffers[value(a[0])] = picked.get(state)?.[value(a[1]) - 1] ?? '...'; return true
  }
  return null
}
