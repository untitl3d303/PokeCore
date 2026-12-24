import type { IrInstr, ScriptIR } from '@shared/scriptIr'
import { engineOf, type Reader } from './gbaMaps'
import { specialFromEmerald } from '@shared/specialMap'
import { movesFromEmerald } from '@shared/movement'
import { decodeGraph, type OpInfo } from './gbaScripts'
import { decode } from './gbaText'
import { BRAILLE_HEADER, decodeBraille } from '@shared/braille'
import type { MultiTable } from './gbaMultichoice'

// Opérandes qui pointent vers un texte : (commande -> position de l'opérande).
const TEXT_ARG: Record<string, number> = { loadword: 1, message: 0, messageautoscroll: 0, bufferstring: 1, messageinstant: 0, pokenavcall: 0 }

// Décode les scripts accessibles depuis `roots` (pointeurs de la ROM) et les scripts standards.
export function buildScriptIr(r: Reader, table: OpInfo[], std: number[], roots: number[], multiTable: MultiTable | null = null, stdStrings: Record<number, string> | null = null, listMenus: string[][] | null = null): ScriptIR {
  const offs = roots.filter((p) => r.isPtr(p)).map((p) => r.off(p))
  const graph = decodeGraph(r, table, [...offs, ...std])
  const scripts: Record<string, IrInstr[]> = {}
  const texts: Record<string, string> = {}
  const moves: Record<string, number[]> = {}
  const marts: Record<string, number[]> = {}
  const multi: Record<string, string[]> = {}
  let usesList = false
  const emerald = engineOf(r) === 'emerald'
  for (const [at, instrs] of graph.scripts) {
    scripts[String(at)] = instrs.map((i) => {
      // Émeraude : specials ramenés aux numéros Rouge Feu (voir specialMap)
      if (emerald && i.op === 'special') i.args[0] = specialFromEmerald(i.args[0])
      if (emerald && i.op === 'specialvar') i.args[1] = specialFromEmerald(i.args[1])
      if ((i.op === "applymovement" || i.op === "applymovementat") && r.isPtr(i.args[1])) {
        const key = String(r.off(i.args[1]))
        if (!moves[key]) {
          const bytes: number[] = []
          for (let o = r.off(i.args[1]); r.u8(o) !== 0xfe && bytes.length < 300; o++) bytes.push(r.u8(o))
          moves[key] = emerald ? movesFromEmerald(bytes) : bytes
        }
      }
      if (i.op === 'mart' && r.isPtr(i.args[0]) && !marts[String(r.off(i.args[0]))]) {
        const ids: number[] = []
        for (let o = r.off(i.args[0]); r.u16(o) !== 0 && ids.length < 64; o += 2) ids.push(r.u16(o))
        marts[String(r.off(i.args[0]))] = ids
      }
      if ((i.op === 'multichoice' || i.op === 'multichoicedefault' || i.op === 'multichoicegrid') && multiTable?.[i.args[2]]) {
        multi[String(i.args[2])] = multiTable[i.args[2]]
      }
      if (i.op === 'special' && (i.args[0] === 344 || i.args[0] === 345)) usesList = true
      const k = TEXT_ARG[i.op]
      const v = k === undefined ? undefined : i.args[k]
      if (v !== undefined && r.isPtr(v) && texts[String(r.off(v))] === undefined) {
        const t = decode(r, r.off(v))
        if (t) texts[String(r.off(v))] = t
      }
      if (i.op === 'braillemessage' && r.isPtr(i.args[0]) && texts[String(r.off(i.args[0]))] === undefined) {
        // texte braille (Émeraude : 6 octets de mise en page avant les signes ; Rouge Feu : aucun) : relu en lettres
        const bytes: number[] = []
        for (let o = r.off(i.args[0]) + (emerald ? BRAILLE_HEADER : 0); bytes.length < 200 && r.u8(o) !== 0xff; o++) bytes.push(r.u8(o))
        texts[String(r.off(i.args[0]))] = decodeBraille(bytes)
      }
      if (i.op === 'trainerbattle') {
        // textes d'avant et d'après combat : pointeurs écrits en deux demi-mots
        const idx = i.args[0] === 3 ? [3] : [3, 5]
        for (const k of idx) {
          const ptr = ((i.args[k] ?? 0) | ((i.args[k + 1] ?? 0) << 16)) >>> 0
          if (r.isPtr(ptr) && texts[String(r.off(ptr))] === undefined) {
            const t = decode(r, r.off(ptr))
            if (t) texts[String(r.off(ptr))] = t
          }
        }
      }
      return [i.op, ...i.args] as IrInstr
    })
  }
  return { scripts, texts, std, moves, marts, multi, stdStrings: stdStrings ?? undefined, listMenus: usesList && listMenus ? listMenus : undefined }
}

