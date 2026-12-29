// État de dessin d'une matière, d'après les registres de la puce graphique qu'elle pose.

export interface MaterialState {
  cull: 'none' | 'front' | 'back'
  depthTest: boolean
  depthFunc: number
  depthWrite: boolean
  colorWrite: boolean
  /** [source rgb, destination rgb, source alpha, destination alpha, équation rgb, équation alpha] */
  blend: number[] | null
  alphaTest: { func: number; ref: number } | null
  stencil: { func: number; ref: number; mask: number; write: number; ops: [number, number, number] } | null
}

export function materialState(reg: Record<number, number>): MaterialState {
  const cull = (reg[0x40] ?? 2) & 3
  const depth = reg[0x107] ?? 0x1f51
  const blend = reg[0x101] ?? 0x01010000
  const factors = [(blend >>> 16) & 15, (blend >>> 20) & 15, (blend >>> 24) & 15, (blend >>> 28) & 15]
  const opaque = factors[0] === 1 && factors[1] === 0 && (blend & 7) === 0
  const alpha = reg[0x104] ?? 0
  const stencil = reg[0x105] ?? 0
  const ops = reg[0x106] ?? 0
  return {
    cull: cull === 0 ? 'none' : cull === 1 ? 'front' : 'back',
    depthTest: (depth & 1) === 1,
    depthFunc: (depth >>> 4) & 7,
    depthWrite: ((depth >>> 12) & 1) === 1,
    colorWrite: ((depth >>> 8) & 15) !== 0,
    blend: opaque ? null : [...factors, blend & 7, (blend >>> 8) & 7],
    alphaTest: alpha & 1 ? { func: (alpha >>> 4) & 7, ref: (alpha >>> 8) & 255 } : null,
    stencil:
      stencil & 1
        ? { func: (stencil >>> 4) & 7, write: (stencil >>> 8) & 255, ref: (stencil >>> 16) & 255, mask: stencil >>> 24, ops: [ops & 7, (ops >>> 4) & 7, (ops >>> 8) & 7] }
        : null
  }
}

/** ordre de dessin : corps opaques, masques, parties dessinées dans un masque, transparences */
export type Pass = 'opaque' | 'mask' | 'masked' | 'blend'

export function passOf(s: MaterialState): Pass {
  if (s.stencil?.func === 1 && s.stencil.ops[2] === 2) return 'mask'
  if (s.stencil && s.stencil.func === 2) return 'masked'
  return s.blend ? 'blend' : 'opaque'
}

export function applyState(gl: WebGL2RenderingContext, s: MaterialState): void {
  const funcs = [gl.NEVER, gl.ALWAYS, gl.EQUAL, gl.NOTEQUAL, gl.LESS, gl.LEQUAL, gl.GREATER, gl.GEQUAL]
  const factors = [gl.ZERO, gl.ONE, gl.SRC_COLOR, gl.ONE_MINUS_SRC_COLOR, gl.DST_COLOR, gl.ONE_MINUS_DST_COLOR, gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.DST_ALPHA, gl.ONE_MINUS_DST_ALPHA, gl.CONSTANT_COLOR, gl.ONE_MINUS_CONSTANT_COLOR, gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA, gl.SRC_ALPHA_SATURATE]
  const equations = [gl.FUNC_ADD, gl.FUNC_SUBTRACT, gl.FUNC_REVERSE_SUBTRACT, gl.MIN, gl.MAX]
  const actions = [gl.KEEP, gl.ZERO, gl.REPLACE, gl.INCR, gl.DECR, gl.INVERT, gl.INCR_WRAP, gl.DECR_WRAP]
  if (s.cull === 'none') gl.disable(gl.CULL_FACE)
  else {
    gl.enable(gl.CULL_FACE)
    gl.cullFace(s.cull === 'back' ? gl.BACK : gl.FRONT)
  }
  if (s.depthTest) gl.enable(gl.DEPTH_TEST)
  else gl.disable(gl.DEPTH_TEST)
  gl.depthFunc(funcs[s.depthFunc])
  gl.depthMask(s.depthWrite)
  gl.colorMask(s.colorWrite, s.colorWrite, s.colorWrite, false)
  if (s.blend) {
    gl.enable(gl.BLEND)
    gl.blendFuncSeparate(factors[s.blend[0]], factors[s.blend[1]], gl.ZERO, gl.ONE)
    gl.blendEquationSeparate(equations[s.blend[4]] ?? gl.FUNC_ADD, gl.FUNC_ADD)
  } else gl.disable(gl.BLEND)
  if (s.stencil) {
    gl.enable(gl.STENCIL_TEST)
    gl.stencilFunc(funcs[s.stencil.func], s.stencil.ref, s.stencil.mask)
    gl.stencilMask(s.stencil.write)
    gl.stencilOp(actions[s.stencil.ops[0]], actions[s.stencil.ops[1]], actions[s.stencil.ops[2]])
  } else gl.disable(gl.STENCIL_TEST)
}
