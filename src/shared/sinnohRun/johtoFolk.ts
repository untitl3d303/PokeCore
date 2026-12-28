// Gens de Johto : objets, codes, concours, Pension, juge : déroulement.
import { EC_EMPTY, type ChatGroup, type ChatRequest } from '../easyChat'
import { EC_COUNTS, HGSS_SIZE_RECORD, PRIMO_NONE, WALLPAPER_VAR } from '../johtoPrimo'
import { tr } from '../lang/tr'
import { ASK, SIZE_RECORD_VAR } from './extras'
import type { SinnohOp } from './types'

export const johtoFolkOp: SinnohOp = async (op, a, c) => {
  if (!op.startsWith('jo')) return null
  const { vars, host, state } = c
  const value = (v: number): number => (v >= 0x4000 ? vars[v] ?? 0 : v)
  const story = async (name: string, args: number[]): Promise<number> => (await host.story?.(name, args)) ?? 0
  const ask = (code: number, ...args: number[]): Promise<number> => story('sinnohx', [code, ...args])
  const size = (species: number, hash: number): Promise<number> => story('johtosize', [species, hash]) // en mm
  const write = (slotInt: number, slotFrac: number, mm: number): boolean => {
    state.buffers[slotInt] = String(Math.floor(mm / 10))
    state.buffers[slotFrac] = String(mm % 10)
    return true
  }
  const record = (): number => vars[SIZE_RECORD_VAR] ?? HGSS_SIZE_RECORD
  switch (op) {
    case 'josizemon': {
      const species = await ask(ASK.species, value(a[2]))
      return write(value(a[0]), value(a[1]), await size(species, await ask(ASK.sizeFactor, value(a[2]))))
    }
    case 'josizerec': return write(value(a[0]), value(a[1]), await size(value(a[2]), record()))
    case 'josizecmp': { // 0 plus petit, 2 plus grand ; à égalité la console laisse la réponse en l'état
      const species = await ask(ASK.species, value(a[1]))
      const mine = await size(species, await ask(ASK.sizeFactor, value(a[1])))
      const best = await size(species, record())
      if (mine !== best) vars[a[0]] = mine > best ? 2 : 0
      return true
    }
    case 'josizekeep': vars[SIZE_RECORD_VAR] = await ask(ASK.sizeFactor, value(a[0])); return true
    case 'jofacing': vars[a[1]] = (await host.ds?.('jofacing', value(a[0]))) ?? 0; return true
    case 'jodaycare': await host.ds?.('jodaycare'); return true
    case 'jochat': { // [réponse, mot 1, mot 2, noms des groupes, une banque par groupe]
      c.decision()
      let next = 0
      const groups: ChatGroup[] = EC_COUNTS.map((count, g) => {
        const first = next
        next += count
        const words = Array.from({ length: count }, (_, i) => ({ id: first + i, text: c.textAt(a[4 + g] + i) }))
        return { id: g, name: c.textAt(a[3] + g), words: words.filter((w) => w.text && !/^-+$/.test(w.text)) }
      })
      const request: ChatRequest = {
        type: 0, words: [EC_EMPTY, EC_EMPTY], columns: 2, rows: 1, groups,
        title: tr('Mots choisis', 'Easy chat'), instructions: [tr('Choisis deux mots.', 'Choose two words.')], confirm: [tr('Valider ces mots ?', 'Use these words?')]
      }
      let words: number[] | null = null
      await host.ds?.('jochat', request, (w: number[] | null) => (words = w))
      const picked = words as number[] | null
      vars[a[0]] = picked ? 1 : 0
      vars[a[1]] = picked?.[0] ?? EC_EMPTY
      vars[a[2]] = picked?.[1] ?? EC_EMPTY
      return true
    }
    case 'joprimo': { // [1 fonds / 2 Oeufs, réponse, quatre mots]
      const r = await story('johtoprimo', [a[0], ...a.slice(2, 6).map(value)])
      if (a[0] !== 1 || r === PRIMO_NONE) vars[a[1]] = r
      else { // fond : 0 = déjà reçu, sinon son numéro + 1
        const got = vars[WALLPAPER_VAR] ?? 0
        vars[a[1]] = got & (1 << r) ? 0 : r + 1
        vars[WALLPAPER_VAR] = got | (1 << r)
      }
      return true
    }
  }
  return null
}
