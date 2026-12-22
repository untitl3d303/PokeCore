import type { FontData } from '@shared/battleUi'
import { engineOf, type Reader } from './gbaMaps'

const RAM_MIN = 0x03000000
const RAM_MAX = 0x03008000

function plausibleWidths(r: Reader, t: number): boolean {
  if (t < 0 || t + 256 > r.rom.length) return false
  for (let c = 0xbb; c <= 0xee; c++) if (r.u8(t + c) < 3 || r.u8(t + c) > 10) return false // lettres
  for (let c = 0xa1; c <= 0xaa; c++) if (r.u8(t + c) < 4 || r.u8(t + c) > 9) return false // chiffres
  if (r.u8(t) < 2 || r.u8(t) > 8) return false // espace
  for (let c = 0; c < 256; c++) if (r.u8(t + c) > 16) return false
  return true
}

interface Candidate {
  glyphs: number
  widths: number
  bytes: number // taille d'un glyphe : 32 (8x16) ou 64 (16x16)
}

// Dans le code du jeu, chaque police est décrite par trois mots voisins :
// pointeur vers les glyphes, adresse en RAM du tampon de glyphe, pointeur vers les largeurs.
// Les 512 glyphes précèdent directement la table des largeurs.
function fontCandidates(r: Reader): Candidate[] {
  const out: Candidate[] = []
  for (let p = 8; p + 4 <= r.rom.length; p += 4) {
    const w = r.u32(p)
    if (!r.isPtr(w)) continue
    const ram = r.u32(p - 4)
    const g = r.u32(p - 8)
    if (ram < RAM_MIN || ram >= RAM_MAX || !r.isPtr(g)) continue
    const t = r.off(w)
    if (!plausibleWidths(r, t)) continue
    const bytes = (t - r.off(g)) / 512
    if (bytes === 32 || bytes === 64) out.push({ glyphs: r.off(g), widths: t, bytes })
  }
  return out
}

// Glyphes en 2 bits : la valeur 1 = encre, 2 = ombre. Tuiles de 8x8 rangées haut-gauche, haut-droite, bas-gauche, bas-droite.
function readFont(r: Reader, c: Candidate): FontData {
  const cols = c.bytes === 64 ? 2 : 1
  const widths: number[] = []
  const glyphs: string[] = []
  for (let ch = 0; ch < 256; ch++) {
    widths.push(r.u8(c.widths + ch))
    let rows = ''
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < cols * 8; x++) {
        const tile = (y >> 3) * cols + (x >> 3)
        const v = r.u16(c.glyphs + ch * c.bytes + tile * 16 + (y & 7) * 2)
        rows += String((v >> ((7 - (x & 7)) * 2)) & 3)
      }
    }
    glyphs.push(rows)
  }
  return { widths, glyphs }
}

// Émeraude : toutes les polices latines ont des glyphes 16x16, rangées dans l'ordre petite étroite, petite, étroite,
// courte, normale (glyphes suivis de leurs largeurs, à la suite dans la ROM).
function emeraldFonts(r: Reader): Candidate[] | null {
  if (engineOf(r) !== 'emerald') return null
  const c = fontCandidates(r).filter((f) => f.bytes === 64).sort((a, b) => a.glyphs - b.glyphs)
  return c.length >= 5 ? c : null
}

// Police étroite d'Émeraude (noms d'attaques, « TYPE/ », noms trop longs pour la normale) ; Rouge Feu n'en a pas besoin.
export function extractNarrowFont(r: Reader): FontData | null {
  const em = emeraldFonts(r)
  if (!em) return null
  const font = readFont(r, em[2])
  // comme la console : seules les colonnes de la largeur du caractère sont dessinées (le reste du dessin traîne)
  font.glyphs = font.glyphs.map((g, ch) => g.replace(/./g, (v, i: number) => (i % 16 < font.widths[ch] ? v : '0')))
  return font
}

// La police « petite » (celle du cadre de PV) est celle dont les lettres sont les plus étroites (glyphes 8x16).
export function extractSmallFont(r: Reader): FontData | null {
  const em = emeraldFonts(r)
  if (em) return readFont(r, em[1])
  let best: Candidate | null = null
  for (const c of fontCandidates(r)) {
    if (c.bytes !== 32) continue
    if (!best || r.u8(c.widths + 0xbb) < r.u8(best.widths + 0xbb)) best = c
  }
  return best ? readFont(r, best) : null
}

// La police « normale » (boîte de texte et menus du combat) : la première police à glyphes 16x16 du jeu.
export function extractNormalFont(r: Reader): FontData | null {
  const em = emeraldFonts(r)
  if (em) return readFont(r, em[4])
  const c = fontCandidates(r).find((f) => f.bytes === 64)
  return c ? readFont(r, c) : null
}
