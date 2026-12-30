// Tables des nombres au hasard : les mêmes que les formules, calculées une fois (cases -32 à 31, puis ça se répète).
/** la même table lissée par la carte, pour le gaz */
export const smooth = new WeakMap<WebGL2RenderingContext, WebGLTexture>()
export function* tables(gl: WebGL2RenderingContext): Generator<void, WebGLTexture[]> {
  let since = performance.now()
  const n = 64, F = Math.fround, fr = (x: number): number => F(x - Math.floor(x)), s = (i: number): number => (i < 32 ? i : i - 64)
  const h1 = new Float32Array(n ** 3), a = new Uint8Array(n ** 3 * 4), c = new Uint32Array(n ** 3)
  for (let z = 0, o = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, o++) {
    { const p = [fr(F(s(x) * F(0.1031))), fr(F(s(y) * F(0.1031))), fr(F(s(z) * F(0.1031)))], d = p[0] * (p[2] + 31.32) + p[1] * (p[1] + 31.32) + p[2] * (p[0] + 31.32); h1[o] = fr(F(F(p[0] + d + p[1] + d) * F(p[2] + d))) }
    const p = [fr(F(s(x) * F(0.1031))), fr(F(s(y) * F(0.103))), fr(F(s(z) * F(0.0973)))], d = p[0] * (p[1] + 33.33) + p[1] * (p[0] + 33.33) + p[2] * (p[2] + 33.33), q = p.map((v) => F(v + d))
    const h = [fr(F((q[0] + q[1]) * q[2])), fr(F((q[0] + q[0]) * q[1])), fr(F((q[1] + q[0]) * q[0]))].map((v) => Math.round(v * 1023))
    c[o] = h[0] | (h[1] << 10) | (h[2] << 20)
    if (x === n - 1 && y === n - 1 && performance.now() - since > 8) { yield; since = performance.now() }
  }
  const at = (x: number, y: number, z: number): number => Math.round(h1[(z * n + (y & 63)) * n + (x & 63)] * 255)
  for (let z = 0, o = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { a[o++] = at(x, y, z); a[o++] = at(x + 1, y, z); a[o++] = at(x, y + 1, z); a[o++] = at(x + 1, y + 1, z) }
  yield
  gl.activeTexture(gl.TEXTURE0)
  // même table, lissée par la carte : pour le gaz
  const lisse = gl.createTexture()!, o8 = new Uint8Array(n ** 3); for (let i = 0; i < o8.length; i++) o8[i] = Math.round(h1[i] * 255)
  gl.bindTexture(gl.TEXTURE_3D, lisse); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texStorage3D(gl.TEXTURE_3D, 1, gl.R8, n, n, n); gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, n, n, n, gl.RED, gl.UNSIGNED_BYTE, o8); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4)
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); smooth.set(gl, lisse)
  const sets: [number, number, ArrayBufferView][] = [[gl.RGBA8, gl.UNSIGNED_BYTE, a], [gl.RGB10_A2, gl.UNSIGNED_INT_2_10_10_10_REV, c]]
  return sets.map(([i, t, d]) => {
    const x = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_3D, x); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texStorage3D(gl.TEXTURE_3D, 1, i, n, n, n); gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, n, n, n, gl.RGBA, t, d)
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, p, gl.NEAREST)
    return x
  })
}
