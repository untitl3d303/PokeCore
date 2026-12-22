import type { DsContext } from '../sinnohOps'

/** true = jouée, 'end' = le script s'arrête là, null = pas de ce sujet. */
export type SinnohOpResult = boolean | 'end' | null
export type SinnohOp = (op: string, a: number[], c: DsContext) => SinnohOpResult | Promise<SinnohOpResult>
