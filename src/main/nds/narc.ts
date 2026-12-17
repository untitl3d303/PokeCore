// Archive NARC : blocs BTAF (positions), BTNF (noms, ignorés), GMIF (données).
export function parseNarc(b: Buffer): Buffer[] {
  if (b.toString('latin1', 0, 4) !== 'NARC') throw new Error('pas une archive NARC')
  let o = b.readUInt16LE(12)
  const spans: [number, number][] = []
  let data = -1
  for (let i = b.readUInt16LE(14); i > 0 && o + 8 <= b.length; i--) {
    const tag = b.toString('latin1', o, o + 4)
    if (tag === 'BTAF') {
      const n = b.readUInt16LE(o + 8)
      for (let k = 0; k < n; k++) spans.push([b.readUInt32LE(o + 12 + k * 8), b.readUInt32LE(o + 16 + k * 8)])
    } else if (tag === 'GMIF') data = o + 8
    o += b.readUInt32LE(o + 4)
  }
  if (data < 0) throw new Error('archive NARC sans données')
  return spans.map(([s, e]) => b.subarray(data + s, data + e))
}
