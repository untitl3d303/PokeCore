// Textes de l'écran de location / d'échange de l'Usine de combat (servent aussi à la Tente de Poivressel), lus dans la ROM.
// Les chaînes de cet écran se suivent dans la ROM (titre, 3 consignes, menus, question, OUI/NON, ..., « 4 espaces », ...) :
// on les reconnaît par leur forme, sans adresse : la chaîne de 4 espaces (rang 26) précédée de 26 chaînes où
// RÉSUMÉ (5) = RÉSUMÉ (16), OUI (9) = OUI (19) et NON (10) = NON (20) — vérifié FR et USA.
import type { TentTexts } from '@shared/battleTent'
import type { Reader } from './gbaMaps'
import { chr } from './gbaText'

const COUNT = 28 // du titre (0) à « déjà dans l'équipe » (27)
const SPACES = 26

// Chaîne de l'écran : glyphe {PKMN} (0x53 0x54) gardé, retour à la ligne = espace ; null si un octet n'est pas du texte.
function text(rom: Buffer, at: number, end: number): string | null {
  let out = ''
  for (let i = at; i < end; i++) {
    const b = rom[i]
    if (b === 0x53 && rom[i + 1] === 0x54) {
      out += 'PKMN'
      i++
      continue
    }
    if (b === 0xfe) {
      out += ' '
      continue
    }
    const c = chr(b)
    if (c === undefined) return null
    out += c
  }
  return out
}

export function extractFactoryTexts(r: Reader): TentTexts | null {
  const rom = r.rom
  const sig = Buffer.from([0xff, 0, 0, 0, 0, 0xff])
  const found: TentTexts[] = []
  for (let i = rom.indexOf(sig); i >= 0; i = rom.indexOf(sig, i + 1)) {
    // débuts des chaînes : on remonte de chaîne en chaîne depuis celle des 4 espaces, puis on descend jusqu'à la dernière
    const starts = [i + 1]
    for (let k = 0, p = i; k < SPACES && p > 0; k++) {
      let q = p - 1
      while (q >= 0 && rom[q] !== 0xff) q--
      starts.unshift(q + 1)
      p = q
    }
    const after = rom.indexOf(0xff, i + 1) + 1
    starts.push(after)
    const ends = starts.map((s) => rom.indexOf(0xff, s))
    if (starts.length !== COUNT || ends.some((e, k) => e - starts[k] > 64 || (k !== SPACES && e === starts[k]))) continue
    const raw = starts.map((s, k) => rom.subarray(s, ends[k]).toString('hex'))
    if (raw[5] !== raw[16] || raw[9] !== raw[19] || raw[10] !== raw[20] || raw[9] === raw[10]) continue
    const s = starts.map((st, k) => text(rom, st, ends[k]))
    if (s.some((x) => x === null)) continue
    const t = s as string[]
    found.push({
      title: t[0], pick: [t[1], t[2], t[3]], rent: t[4], confirm: t[8], yes: t[9], no: t[10],
      swapTitle: t[12], swapMine: t[13], swapTheirs: t[14], quitSwap: t[18], accept: t[25], samePartyMon: t[27]
    })
  }
  return found.length === 1 ? found[0] : null
}
