// Propriétaire d'une base secrète (Émeraude), lu dans la ROM : ses 10 apparences (5 garçons, 5 filles), leur classe et image
// de dresseur, et la phrase dite quand il perd. Rien en dur : table des personnages par le special qui la lit, classes par la
// forme de la table (10 classes suivies des 6 numéros d'EV), phrases par la forme du script de refus.
import type { Reader } from './gbaMaps'
import { specialFunc } from './romSpecialScan'
import { decode } from './gbaText'
import { findClassTables, literals } from './gbaBattleTent'
import { EM_SPECIAL_ONLY } from '@shared/specialMap'
import { SB_OWNER_KINDS, type SbOwnerRom } from '@shared/secretBaseBattle'

const EM_OWNER_GFX = EM_SPECIAL_ONLY + 22 // SetSecretBaseOwnerGfxId
const FACILITY_CLASSES = 82

// Personnages : table de 10 octets pointée par le code du special.
function ownerGfx(r: Reader): number[] | null {
  const f = specialFunc(r, EM_OWNER_GFX)
  if (f === null) return null
  for (const p of literals(r, f)) {
    if (!r.isPtr(p)) continue
    const t = Array.from({ length: SB_OWNER_KINDS }, (_, i) => r.u8(r.off(p) + i))
    if (t.every((g) => g > 0 && g < 240) && new Set(t).size === SB_OWNER_KINDS) return t
  }
  return null
}

// Classes de la Zone des 10 apparences : 10 octets distincts puis les 6 numéros des EV, les deux derniers croisés.
function ownerClasses(r: Reader): { cls: number[]; pic: number[] } | null {
  const rom = r.rom
  let found: { cls: number[]; pic: number[] } | null = null
  for (let p = 0; p + 16 <= rom.length; p += 4) {
    const ev = [0, 1, 2, 3, 4, 5].map((i) => rom[p + 10 + i])
    const lo = ev[0]
    if (lo < 2 || ![0, 1, 2, 3, 5, 4].every((d, i) => ev[i] === lo + d)) continue // PV, Attaque, Défense, Vitesse, Déf. Spé., Atq. Spé.
    const ten = Array.from({ length: SB_OWNER_KINDS }, (_, i) => rom[p + i])
    if (ten.some((c) => c >= FACILITY_CLASSES) || new Set(ten).size !== SB_OWNER_KINDS) continue
    const t = findClassTables(r, ten)
    if (!t) continue
    if (found) return null // plusieurs candidats : on n'invente rien
    found = { cls: ten.map((c) => t.cls[c]), pic: ten.map((c) => t.pic[c]) }
  }
  return found
}

// Phrases de défaite : le script de refus de chaque apparence (special « refus », VAR_RESULT = 0, EM25, message) est suivi,
// dans les textes, de sa phrase de défaite (non pointée par les scripts).
function defeatTexts(r: Reader): string[] | null {
  const rom = r.rom
  const head = [0x25, 0x62, 0x01, 0x16, 0x0d, 0x80, 0x00, 0x00, 0x25, 0x19, 0x00, 0x0f, 0x00]
  const out: string[] = []
  for (let o = rom.indexOf(Buffer.from(head)); o >= 0; o = rom.indexOf(Buffer.from(head), o + 1)) {
    const p = r.u32(o + head.length)
    if (!r.isPtr(p)) return null
    const end = rom.indexOf(0xff, r.off(p))
    const text = decode(r, end + 1)
    if (end < 0 || !text) return null
    out.push(text)
  }
  return out.length === SB_OWNER_KINDS ? out : null
}

export function extractSbOwners(r: Reader): SbOwnerRom | null {
  const gfx = ownerGfx(r)
  const classes = gfx && ownerClasses(r)
  const defeat = classes && defeatTexts(r)
  return gfx && classes && defeat ? { gfx, cls: classes.cls, pic: classes.pic, defeat } : null
}
