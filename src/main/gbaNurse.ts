import type { NurseTexts } from '@shared/nurse'
import { decode } from './gbaText'
import type { Reader } from './gbaMaps'

// Encodage du jeu pour une phrase simple (lettres, espace, ponctuation courante).
function encode(s: string): Buffer {
  const out: number[] = []
  for (const c of s) {
    if (c === ' ') out.push(0)
    else if (c === 'é') out.push(0x1b)
    else if (c >= 'A' && c <= 'Z') out.push(0xbb + c.charCodeAt(0) - 65)
    else if (c >= 'a' && c <= 'z') out.push(0xd5 + c.charCodeAt(0) - 97)
    else if (c === '!') out.push(0xab)
    else if (c === ',') out.push(0xb8)
    else if (c === '\n') out.push(0xfe)
    else throw new Error(`caractère non géré : ${c}`)
  }
  return Buffer.from(out)
}

// Phrases de départ (français, anglais) et mots de contrôle de l'accueil et de la fin de soin.
const E_ACUTE = String.fromCharCode(0xe9) // é du jeu
// order : place de l'accueil, accepter, au revoir, soin terminé (Émeraude : « soin terminé » avant « au revoir »).
const VARIANTS = [
  { start: 'Bienvenue dans notre CENTRE', checks: [/m'occupe/, /attendu/], order: [0, 1, 2, 3] },
  { start: `Welcome to our POK${E_ACUTE}MON CENTER`, checks: [/heal your/, /restored/], order: [0, 1, 2, 3] }, // texte de la ROM US
  { start: 'Bonjour! Bienvenue au CENTRE', checks: [/soigner/, /attendu/], order: [0, 1, 3, 2] }, // Émeraude
  { start: 'Hello, and welcome to\nthe POK', checks: [/rest your/, /restored/], order: [0, 1, 3, 2] }
]
const PC_BOOT = ['allume le PC', 'booted up the PC']

// Retrouve les phrases de l'infirmière par leur contenu : l'accueil, puis les trois phrases qui le suivent
// (accepter, refuser, soin terminé). Une phrase de départ et une validation par langue (français, anglais).
export function extractNurse(r: Reader): NurseTexts | null {
  let start = -1
  let lang = 0
  for (; lang < VARIANTS.length; lang++) {
    start = r.rom.indexOf(encode(VARIANTS[lang].start))
    if (start >= 1 && r.rom[start - 1] === 0xff) break
  }
  if (lang === VARIANTS.length) return null
  const texts: string[] = []
  let o = start
  for (let i = 0; i < 4; i++) {
    const t = decode(r, o)
    if (!t) return null
    texts.push(t)
    o = r.rom.indexOf(0xff, o) + 1
  }
  const [greeting, taking, bye, done] = VARIANTS[lang].order.map((i) => texts[i])
  if (!VARIANTS[lang].checks[0].test(greeting) || !VARIANTS[lang].checks[1].test(done)) return null
  return { greeting, taking, bye, done, pcBoot: findPcBoot(r) }
}

// Phrase « {1} allume le PC. » : retrouvée par son contenu (code {PLAYER} puis « allume le PC »), (français ou anglais).
function findPcBoot(r: Reader): string | undefined {
  for (const p of PC_BOOT) {
    const at = r.rom.indexOf(Buffer.concat([Buffer.from([0xfd, 0x01, 0x00]), encode(p)]))
    if (at >= 0) return decode(r, at) ?? undefined
  }
  return undefined
}
