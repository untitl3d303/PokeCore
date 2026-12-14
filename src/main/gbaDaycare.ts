import type { DaycareTexts } from '@shared/daycare'
import type { Reader } from './gbaMaps'
import { decode } from './gbaText'

// Code compilé de SetDaycareCompatibilityString (special 185) : « cmp r0,#20 ; bne ; mov r1,#2 ; cmp r0,#50 ; bne ; mov r1,#1 ;
// cmp r2,#70 ». Juste après, « ldr r2,=table » charge la table des 4 phrases (70, 50, 20, 0 % de chances d'oeuf).
const COMPAT_CODE = Buffer.from([0x14, 0x28, 0x00, 0xd1, 0x02, 0x21, 0x32, 0x28, 0x00, 0xd1, 0x01, 0x21, 0x46, 0x2a])

function compatTexts(r: Reader): string[] | null {
  const at = r.rom.indexOf(COMPAT_CODE)
  if (at < 0) return null
  // les « ldr rX, [pc, #n] » des quelques instructions suivantes : on garde la valeur qui pointe vers 4 pointeurs de textes
  for (let o = at + COMPAT_CODE.length; o < at + COMPAT_CODE.length + 16; o += 2) {
    const h = r.u16(o)
    if ((h & 0xf800) !== 0x4800) continue
    const v = r.u32(((o + 4) & ~3) + (h & 255) * 4)
    if (!r.isPtr(v)) continue
    const texts = [0, 1, 2, 3].map((i) => {
      const p = r.u32(r.off(v) + i * 4)
      return r.isPtr(p) ? decode(r, r.off(p)) : null
    })
    if (texts.every((t) => t && t.length > 5 && t.length < 120)) return texts as string[]
  }
  return null
}

// « {STR1} vient de sortir de l'OEUF ! » / « {STR1} hatched from the EGG! » : retrouvée par son contenu ;
// la phrase suivante dans la ROM est la proposition de surnom (« Voulez-vous donner un surnom au {STR1} nouveau-né ? »).
function hatchText(r: Reader): { hatch: string; nick?: string } | null {
  const enc = (s: string): number[] =>
    [...s].map((c) => (c === ' ' ? 0 : c === "'" ? 0xb4 : c >= 'A' && c <= 'Z' ? 0xbb + c.charCodeAt(0) - 65 : 0xd5 + c.charCodeAt(0) - 97))
  for (const p of ["vient de sortir de l'OEUF", 'hatched from the EGG']) {
    const at = r.rom.indexOf(Buffer.from([0xfd, 0x02, 0x00, ...enc(p)]))
    if (at > 0 && r.rom[at - 1] === 0xff) {
      let e = at
      while (e < r.rom.length && r.rom[e] !== 0xff) e++
      const nick = decode(r, e + 1)
      return { hatch: decode(r, at) ?? '', nick: nick && nick.includes('{STR1}') && nick.length < 120 ? nick : undefined }
    }
  }
  return null
}

export function extractDaycare(r: Reader): DaycareTexts | null {
  const compat = compatTexts(r)
  if (!compat) return null
  const h = hatchText(r)
  return { compat, hatch: h?.hatch || undefined, nick: h?.nick }
}
