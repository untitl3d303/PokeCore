// Tables des musiques lues dans la ROM Platine, trouvées par leur forme (aucune adresse en dur) :
// - zones : musique de jour et de nuit (en-têtes de zone) ;
// - rencontre d'un dresseur : paires (classe, séquence « rencontre ») ;
// - combats : 35 paires (effet d'entrée, séquence « combat »), 8 Champions puis le Conseil 4 en tête.
import { GEN4_ENCOUNTER_COUNT } from '@shared/gen4Songs'
import type { NdsRom } from '../ndsRom'
import { readZoneHeaders } from './gen4Maps'

export interface Gen4MusicTables {
  zones: { day: number; night: number }[] // indice = zone
  /** classe de dresseur -> musique de rencontre */
  eyes: Map<number, number>
  /** musique de combat par rang (voir GEN4_ENCOUNTER) */
  battle: number[]
}

/** Plus longue suite de paires (u16 clé < 200, u16 séquence acceptée). */
function longestPairs(code: Buffer, ok: (seq: number) => boolean): [number, number][] {
  let best: [number, number][] = []
  for (let off = 0; off < 4; off += 2) {
    let run: [number, number][] = []
    for (let o = off; o + 4 <= code.length; o += 4) {
      const k = code.readUInt16LE(o), s = code.readUInt16LE(o + 2)
      if (k < 200 && ok(s)) run.push([k, s])
      else run = []
      if (run.length > best.length) best = run.slice()
    }
  }
  return best
}

/** Table des combats : 35 paires dont les 8 premières et les 4 suivantes ont chacune la même musique. */
export function findBattleTable(code: Buffer, ok: (seq: number) => boolean): number[] | null {
  const found: number[][] = []
  for (let o = 0; o + GEN4_ENCOUNTER_COUNT * 4 <= code.length; o += 4) {
    const seqAt = (i: number): number => code.readUInt16LE(o + i * 4 + 2)
    const first = seqAt(0)
    if (!ok(first)) continue
    const seqs = Array.from({ length: GEN4_ENCOUNTER_COUNT }, (_, i) => seqAt(i))
    if (!seqs.every(ok)) continue
    const four = seqs[8]
    if (seqs.slice(0, 8).every((s) => s === first) && four !== first && seqs.slice(8, 12).every((s) => s === four) && seqs[12] !== four) found.push(seqs)
  }
  return found.length === 1 ? found[0] : null
}

/** `names` = noms des séquences de l'archive son (indice = numéro). */
export function readGen4MusicTables(rom: NdsRom, names: string[]): Gen4MusicTables {
  const h = rom.read(0x20, 0x10)
  const code = rom.read(h.readUInt32LE(0), h.readUInt32LE(12))
  const eyes = longestPairs(code, (s) => /^SEQ_(PL_)?EYE/.test(names[s] ?? ''))
  if (eyes.length < 50) throw new Error('table des musiques de rencontre introuvable')
  const battle = findBattleTable(code, (s) => /^SEQ_(PL_)?BA_/.test(names[s] ?? ''))
  if (!battle) throw new Error('table des musiques de combat introuvable')
  return { zones: readZoneHeaders(rom).map((z) => ({ day: z.dayMusic, night: z.nightMusic })), eyes: new Map(eyes), battle }
}
