// Parc Safari d'Émeraude : constantes de l'entrée (balles, pas), textes de combat de la table de la ROM,
// menu BALL / bloc / APPROCHER / FUITE et script des mangeoires, tout retrouvé par structure (aucune adresse en dur).
import type { SafariEmData } from '@shared/safariData'
import { SAFARI_ENTER } from '@shared/safari'
import { template, stringTable } from './gbaBattleText'
import { type Reader } from './gbaMaps'
import { chr } from './gbaText'
import { specialFunc } from './romSpecialScan'

const BASE = 0x08000000
export const EM_FEEDER_SPECIAL = 210 // GetPokeblockFeederInFront (numéro dans la table gSpecials d'Émeraude)

// EnterSafariMode : « mov r0,#balles ; strb r0,[r1] » puis « mov r2,#a ; lsl r2,r2,#s » (pas = a << s).
export function enterConstants(r: Reader): { balls: number; steps: number } | null {
  const f = specialFunc(r, SAFARI_ENTER)
  if (f === null) return null
  let balls = 0
  let steps = 0
  for (let o = f; o < f + 0x40; o += 2) {
    const h = r.u16(o)
    const n = r.u16(o + 2)
    if (!balls && (h & 0xff00) === 0x2000 && n === 0x7008) balls = h & 0xff
    if (!steps && (h & 0xff00) === 0x2200 && (n & 0xf83f) === 0x0012) steps = (h & 0xff) << ((n >> 6) & 31)
  }
  return balls && steps ? { balls, steps } : null
}

// Menu : « BALL / bloc / APPROCHER / FUITE » en quatre mots séparés par des codes 0xFC et un saut de ligne.
function menuWords(r: Reader): string[] | null {
  const ball = Buffer.from([0xbc, 0xbb, 0xc6, 0xc6, 0xfc]) // « BALL » suivi d'un code de texte
  for (let at = r.rom.indexOf(ball); at >= 0; at = r.rom.indexOf(ball, at + 1)) {
    if (at > 0 && r.u8(at - 1) !== 0xff) continue // début de chaîne
    const parts = readWords(r, at)
    if (parts.length === 4) return parts
  }
  return null
}

// Mot du jeu (5 glyphes de police) : écrit selon la langue de la ROM (4e lettre du code : F français).
export function blockWord(r: Reader): string {
  return r.u8(0xaf) === 0x46 ? 'POKéBLOC' : 'POKéBLOCK'
}

function readWords(r: Reader, start: number): string[] {
  const out: string[] = []
  let cur = ''
  const push = (): void => {
    const w = cur.trim()
    if (w) out.push(w)
    cur = ''
  }
  for (let i = start; i < start + 80; i++) {
    const b = r.u8(i)
    if (b === 0xff) break
    if (b === 0xfc) {
      i += r.u8(i + 1) === 0x11 || r.u8(i + 1) === 0x13 ? 2 : 1 // CLEAR_TO / PAUSE : un argument
      push()
    } else if (b === 0xfe || b === 0xfa) push()
    else if (b === 0x55) {
      cur += blockWord(r) // les 5 cases de police du mot de la ROM (0x55 à 0x59)
      i += 4
    } else cur += chr(b) ?? ''
  }
  push()
  return out
}

// Position dans gBattleStringsTable (numéro de texte - 12) des phrases du Safari.
const PLACE = { closer: 271, cantCloser: 272, watch: 273, curious: 274, enthralled: 275, ignored: 276, threw: 277, noBalls: 278 }

// « lockall ; special 210 » : script d'une mangeoire (EventScript_PokeBlockFeeder).
export function findFeederScript(r: Reader): number | null {
  const pat = Buffer.from([0x69, 0x25, EM_FEEDER_SPECIAL & 0xff, EM_FEEDER_SPECIAL >> 8])
  const at = r.rom.indexOf(pat)
  return at >= 0 ? at : null
}

export function extractSafariEm(r: Reader): SafariEmData | null {
  const consts = enterConstants(r)
  const table = stringTable(r)
  const menu = menuWords(r)
  if (!consts || table === null || !menu) return null
  const at = (i: number): string => {
    const p = r.u32(table + i * 4)
    return r.isPtr(p) ? template(r, p - BASE, { 0x00: '{BLOCK}', 0x06: '{MON}', 0x23: '{PLAYER}' }).replace(/\n/g, ' ').trim() : ''
  }
  const feeder = findFeederScript(r)
  return {
    ...consts,
    menu,
    feeder: feeder ?? undefined,
    texts: {
      closer: at(PLACE.closer),
      cantCloser: at(PLACE.cantCloser),
      watch: at(PLACE.watch),
      curious: at(PLACE.curious),
      enthralled: at(PLACE.enthralled),
      ignored: at(PLACE.ignored),
      threw: at(PLACE.threw).replace(/ {2}|{#BLOCK}/, (m) => (m === '{#BLOCK}' ? blockWord(r) : ` ${blockWord(r)} `)), // le mot du jeu (glyphes) tombe entre deux espaces
      noBalls: at(PLACE.noBalls)
    }
  }
}
