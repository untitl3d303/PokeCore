// Specials qui copient dans {STR_VAR_1} un texte choisi selon le sexe du joueur (Émeraude : GetPlayerBigGuyGirlString,
// GetRivalSonDaughterString). Lu dans la ROM en exécutant la fonction du special dans l'émulateur Thumb, une fois en
// garçon et une fois en fille : l'appel StringCopy(gStringVar1, texte) donne le texte (r1). Aucune adresse en dur.
import { readFile } from 'fs/promises'
import { Cpu, Memory } from '@shared/thumb'
import { GENDER_STRING_SPECIALS } from '@shared/specialCoverage'
import { createReader, type Reader } from './gbaMaps'
import { decode } from './gbaText'
import { specialFunc } from './romSpecials'
import { activeRomPath } from './romStore'

const BASE = 0x08000000
const BUF = 0x02010000 // bloc de sauvegarde factice : rempli de l'octet « sexe », quel que soit le champ lu

// [texte garçon, texte fille] du special `id`, ou null si la fonction n'a pas cette forme.
export function genderStringsOf(r: Reader, id: number): [string, string] | null {
  const f = specialFunc(r, id)
  if (f === null) return null
  const out: string[] = []
  for (const gender of [0, 1]) {
    const mem = new Memory(new Uint8Array(r.rom))
    // pointeurs vers la RAM du pool littéral (gSaveBlock2Ptr, gStringVar1) : tous pointent vers le bloc factice
    for (let o = (f + 2) & ~3; o < f + 0x40; o += 4) {
      const w = r.u32(o)
      if (w >>> 24 === 3 || w >>> 24 === 2) mem.w32(w, BUF)
    }
    for (let i = 0; i < 0x200; i++) mem.w8(BUF + i, gender)
    let text: number | null = null
    const cpu = new Cpu(mem)
    cpu.hook = (addr, c) => {
      if (addr === f + BASE) return false // la fonction elle-même
      if (text === null && c.r[1] >>> 24 === 8) text = c.r[1]
      return true
    }
    cpu.call(f + BASE + 1, [], 2000)
    if (text === null) return null
    out.push(decode(r, (text as number) - BASE) ?? '')
  }
  return [out[0], out[1]]
}

export function extractGenderStrings(r: Reader): Record<number, [string, string]> {
  const out: Record<number, [string, string]> = {}
  for (const id of GENDER_STRING_SPECIALS) {
    const t = genderStringsOf(r, id)
    if (t) out[id] = t
  }
  return out
}

let cached: { path: string; table: Record<number, [string, string]> } | null = null
// Texte du special pour ce sexe (0 garçon, 1 fille), lu dans la ROM de la partie.
export async function genderString(id: number, gender: 0 | 1): Promise<string> {
  const path = await activeRomPath()
  if (!path) return ''
  if (cached?.path !== path) {
    try {
      cached = { path, table: extractGenderStrings(createReader(await readFile(path))) }
    } catch {
      cached = { path, table: {} }
    }
  }
  return cached.table[id]?.[gender] ?? ''
}
