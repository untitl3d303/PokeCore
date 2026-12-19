// Cherche VS (Rouge Feu / Vert Feuille) : table des revanches et 3 messages, lus dans la ROM du joueur.
// - table : le special ShouldTryRematchBattle (57) charge son adresse (première constante qui pointe vers une table valide) ;
//   lignes de 16 octets = 6 numéros de dresseur (0 = fin, 0xFFFF = sauté) + groupe et numéro de carte, lues tant qu'elles sont valides ;
// - messages : la fonction qui répond après l'utilisation (elle aussi cite la table) charge « les autres dresseurs ne sont pas prêts » ;
//   les deux messages qui le précèdent dans la ROM sont « batterie pas assez chargée ({STR1} pas) » et « personne aux alentours ».
// Vérifié (ROM FR) : special 0x810CE8C, table 0x844C8AC (221 lignes, boucle « cmp r3,#220 »), textes 0x81BFDFF / 0x81BFE5B / 0x81BFEB0.
import { functionStart, romLiterals } from '@shared/romScan'
import type { VsSeekerData } from '@shared/vsSeeker'
import { engineOf, type Reader } from './gbaMaps'
import { decode } from './gbaText'
import { specialFunc } from './romSpecialScan'
import { BASE, isData, isRom } from './gbaSpriteKit'

const SHOULD_TRY_REMATCH = 57
const MAX_TRAINER = 0x400 // borne large : la table cite des dresseurs au-delà du compte de findTrainerTable (731 > 718)

function validRow(r: Reader, o: number, max: number): boolean {
  if (o + 16 > r.rom.length) return false
  const t0 = r.u16(o)
  if (t0 < 1 || t0 >= max) return false
  for (let j = 1; j < 6; j++) {
    const t = r.u16(o + j * 2)
    if (t !== 0 && t !== 0xffff && t >= max) return false
  }
  return r.u16(o + 12) < 64 && r.u16(o + 14) < 256
}

function readRows(r: Reader, o: number, max: number): number[][] {
  const rows: number[][] = []
  for (; validRow(r, o, max) && rows.length < 1000; o += 16) rows.push([0, 1, 2, 3, 4, 5].map((j) => r.u16(o + j * 2)))
  return rows
}

// Début de la chaîne qui finit juste avant `at` (octet 0xFF de fin), ou null.
function prevString(r: Reader, at: number): number | null {
  if (r.rom[at - 1] !== 0xff) return null
  let k = at - 2
  while (k > 0 && at - k < 400 && r.rom[k] !== 0xff) k--
  return r.rom[k] === 0xff ? k + 1 : null
}

function texts(r: Reader, table: number): VsSeekerData['texts'] | null {
  const ptr = BASE + table
  for (let o = 0; o + 4 <= r.rom.length; o += 4) {
    if (r.u32(o) !== ptr) continue
    const f = functionStart(r.rom, BASE + o, 0x600)
    if (f === null) continue
    for (const v of romLiterals(r.rom, f, 400)) {
      if (!isRom(r, v) || v === ptr) continue
      const notReady = decode(r, v - BASE)
      if (!notReady || notReady.length < 20 || !/[a-zA-Zé]{4}/.test(notReady)) continue
      const n = prevString(r, v - BASE)
      const b = n === null ? null : prevString(r, n)
      const none = n === null ? null : decode(r, n)
      const battery = b === null ? null : decode(r, b)
      if (battery?.includes('{STR1}') && none && none.length > 20) return { battery, none, notReady }
    }
  }
  return null
}

export function extractVsSeeker(r: Reader): VsSeekerData | null {
  if (engineOf(r) !== 'firered') return null
  const f = specialFunc(r, SHOULD_TRY_REMATCH)
  if (f === null) return null
  for (const v of romLiterals(r.rom, BASE + f, 40)) {
    if (!isData(r, v)) continue
    const rows = readRows(r, v - BASE, MAX_TRAINER)
    if (rows.length < 50) continue
    const t = texts(r, v - BASE)
    return t ? { rows, texts: t } : null
  }
  return null
}
