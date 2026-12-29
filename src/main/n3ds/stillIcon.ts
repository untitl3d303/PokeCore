// L'icône d'Ultra-Soleil (64x32, le monstre au milieu) ramenée au format 32x64 des autres jeux : deux images, la
// seconde d'un pixel plus haute (à nous : la ROM n'a qu'une image).
export function fitIcon(rgba: Uint8Array, width: number, height: number): Uint8Array {
  let x0 = width
  let y0 = height
  let x1 = -1
  let y1 = -1
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (rgba[(y * width + x) * 4 + 3] > 16) {
        x0 = Math.min(x0, x)
        x1 = Math.max(x1, x)
        y0 = Math.min(y0, y)
        y1 = Math.max(y1, y)
      }
  const out = new Uint8Array(32 * 64 * 4)
  if (x1 < 0) return out
  const w = x1 - x0 + 1
  const h = y1 - y0 + 1
  const k = Math.min(1, 32 / w, 31 / h)
  const dw = Math.max(1, Math.round(w * k))
  const dh = Math.max(1, Math.round(h * k))
  const left = Math.floor((32 - dw) / 2)
  const top = 32 - dh // posé en bas de sa case
  for (const [frame, lift] of [[0, 0], [1, 1]]) {
    for (let y = 0; y < dh; y++) {
      const row = frame * 32 + top + y - lift
      if (row < frame * 32) continue
      for (let x = 0; x < dw; x++) {
        const from = ((y0 + Math.min(h - 1, Math.floor(y / k))) * width + x0 + Math.min(w - 1, Math.floor(x / k))) * 4
        out.set(rgba.subarray(from, from + 4), (row * 32 + left + x) * 4)
      }
    }
  }
  return out
}
