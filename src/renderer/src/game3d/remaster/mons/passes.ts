// Passes en plus autour du corps : profondeur des plumes, paroi du fond des gelées, couches de fourrure.
import { transform } from '../../math3d'
import type { Program } from '../../glcore'
import type { Glow, GpuMaterial, Piece } from '../../mon'
import type { FrameInput, Renderer } from '../../renderer'
import { SHELLS } from './shells'
import type { SkinMon } from './skin'

/** dessine avec une variante du programme de la matière */
function using(m: GpuMaterial, program: Program | null | undefined, draw: () => void): void {
  const own = m.program
  m.program = program ?? own
  try {
    draw()
  } finally {
    m.program = own
  }
}

function depthOnly(mon: SkinMon, f: FrameInput, r: Renderer, pieces: Piece[], offset: number, smooth: boolean): void {
  const gl = r.gl
  const p = r.fixed.mask
  gl.useProgram(p.handle)
  gl.uniformMatrix4fv(p.u('uView'), false, f.view)
  gl.uniformMatrix4fv(p.u('uProj'), false, f.projection)
  gl.uniformMatrix4fv(p.u('uModel'), false, mon.matrix)
  gl.colorMask(false, false, false, false)
  gl.enable(gl.DEPTH_TEST)
  gl.depthFunc(gl.LESS)
  gl.depthMask(true)
  gl.disable(gl.BLEND)
  gl.disable(gl.STENCIL_TEST)
  gl.enable(gl.POLYGON_OFFSET_FILL)
  gl.polygonOffset(1, offset)
  for (const q of pieces) {
    if (q.material.state.cull === 'none') gl.disable(gl.CULL_FACE)
    else gl.enable(gl.CULL_FACE)
    mon.drawPiece(q, p, smooth)
  }
  gl.disable(gl.POLYGON_OFFSET_FILL)
  gl.colorMask(true, true, true, true)
  gl.depthFunc(gl.LEQUAL)
}

export function prepareSolids(mon: SkinMon, f: FrameInput, r: Renderer, glow: Glow): void {
  const gl = r.gl
  // profondeur d'abord : les plumes cachées ne coûtent plus rien
  if (mon.type === 'plumes') depthOnly(mon, f, r, mon.visiblePieces().filter((q) => q.feather), 4, false)
  if (!/gelee|cristal/.test(mon.type)) return
  // paroi du fond d'abord, puis la surface la plus proche seulement : on voit à travers sans fouillis
  const solid = mon.visiblePieces().filter((q) => q.material.pass === 'opaque')
  for (const q of solid) {
    if (!q.material.lit || /eye|iris/i.test(q.material.name)) continue
    using(q.material, mon.extra(q.material)?.back, () => {
      r.material(f, mon, q.material, glow, 0)
      gl.depthMask(false)
      gl.enable(gl.CULL_FACE)
      gl.cullFace(gl.FRONT)
      mon.drawPiece(q, q.material.program, true)
    })
  }
  gl.cullFace(gl.BACK)
  depthOnly(mon, f, r, solid, 16, true)
}

export function drawShells(mon: SkinMon, fur: string, f: FrameInput, r: Renderer, glow: Glow): void {
  const gl = r.gl
  const type = mon.type
  if (type === 'spectre' && mon.visiblePieces().some((p) => p.material.pass === 'masked')) return
  const at = transform(f.view, transform(mon.matrix, mon.bounds.center).slice(0, 3) as [number, number, number])
  const tall = (mon.bounds.height * mon.place.scale * f.projection[5] * r.targets!.height) / 2 / Math.max(-at[2], 1)
  // moins de couches quand il est petit à l'écran, puis quand la machine peine
  const count = Math.round(SHELLS[fur][0] * Math.min(1, Math.max(0.4, tall / 900)) * mon.detail.shells)
  // d'une couche à l'autre seul uPoil change : la matière n'est renvoyée que si le morceau précédent en avait une
  // autre (l'ordre de dessin reste couche par couche, pour le mélange des transparences)
  let sent: GpuMaterial | null = null
  for (let i = 1; i <= count; i++) {
    mon.shell = i / count
    for (const p of mon.visiblePieces()) {
      const m = p.material
      const x = mon.extra(m)
      if (!x || m.pass !== 'opaque' || !m.lit || /iris|paras/i.test(m.name) || x.type !== fur) continue
      using(m, x.shell, () => {
        if (sent === m) gl.uniform1f(m.program.u('uPoil'), mon.shell)
        else {
          sent = m
          r.material(f, mon, m, glow, 0)
          gl.enable(gl.BLEND)
          gl.blendEquation(gl.FUNC_ADD)
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
          if (type === 'spectre') {
            gl.depthMask(false)
            gl.disable(gl.CULL_FACE)
          }
        }
        r.triangles += mon.drawPiece(p, m.program, true)
      })
    }
  }
  mon.shell = 0
  gl.disable(gl.BLEND)
  gl.depthMask(true)
  // visage et billes du n° 442 : repeints par-dessus la fumée
  if (mon.subject.__num !== 442) return
  gl.depthFunc(gl.LEQUAL)
  for (const p of mon.visiblePieces())
    if (/^BodyA$|^BodyAErase|^BodyCInc|^BodyBIde/.test(p.material.name)) {
      r.material(f, mon, p.material, glow, 0)
      gl.disable(gl.BLEND)
      r.triangles += mon.drawPiece(p, p.material.program, true)
    }
}
