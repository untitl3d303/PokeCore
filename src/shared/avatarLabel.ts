// Étiquette de chaque pixel d'une image (visage, cheveux, chapeau, accessoire, haut, bas, chaussures) : voir avatarSeg.
import { ACC, BOTTOM, FACE, FRAME_H, FRAME_W, HAIR, HAT, N4, SHOES, TOP, at, px, warm, type PartSheet } from './avatarPixels'

export interface Marks {
  outline: Set<number>
  skinC: Set<number>
  hairC: Set<number>
  hatC: Set<number>
  shoeC: Set<number>
  longHair: boolean
  eye: number
  chin: number
  waist: number
  gap: number
  feet: number
}

const PRIORITY = [HAT, HAIR, ACC, TOP, SHOES, BOTTOM, FACE] // contour partagé : va à la pièce la plus « dessus »

export function labelFrame(s: PartSheet, f: number, m: Marks, lab: Uint8Array, skin: Uint8Array): void {
  const get = (x: number, y: number): number => (x < 0 || y < 0 || x >= FRAME_W || y >= FRAME_H ? 0 : lab[at(s, f, x, y)])
  const set = (x: number, y: number, l: number): void => {
    lab[at(s, f, x, y)] = l
  }
  const isSkin = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < FRAME_W && y < FRAME_H && skin[at(s, f, x, y)] === 1
  const zone = (y: number): number => (y <= m.chin ? FACE : y < m.waist ? TOP : BOTTOM)
  // 1. peau claire
  for (let y = 0; y < FRAME_H; y++) for (let x = 0; x < FRAME_W; x++)
    if (m.skinC.has(px(s, f, x, y))) skin[at(s, f, x, y)] = 1
  // ombre de peau (couleur chaude foncée collée à la peau)
  for (let y = 0; y < FRAME_H; y++) for (let x = 0; x < FRAME_W; x++) {
    const v = px(s, f, x, y)
    if (!v || m.outline.has(v) || m.skinC.has(v) || !warm(s.pal[v])) continue
    if (N4.some(([dx, dy]) => isSkin(x + dx, y + dy))) skin[at(s, f, x, y)] = 2
  }
  // 2. couleurs : tête par jeux de couleurs, corps par zone
  for (let y = 0; y < FRAME_H; y++) for (let x = 0; x < FRAME_W; x++) {
    const v = px(s, f, x, y)
    if (!v || m.outline.has(v)) continue
    const k = skin[at(s, f, x, y)]
    if (k === 1) set(x, y, zone(y))
    else if (k === 2 && y <= m.chin) set(x, y, FACE)
    else if (y < m.chin) {
      // ligne du menton : épaules et col sur les côtés = haut
      if (m.hatC.has(v)) set(x, y, HAT)
      else if (m.hairC.has(v)) set(x, y, HAIR)
    } else if (y < m.waist) set(x, y, TOP)
    else set(x, y, (m.shoeC.has(v) && y >= m.gap - 1) || y >= m.feet - 1 ? SHOES : BOTTOM)
  }
  // chapeau : tout ce qui est relié aux couleurs du chapeau au-dessus des yeux (visière, ombre de la visière)
  const st: [number, number][] = []
  for (let y = 0; y <= m.eye; y++) for (let x = 0; x < FRAME_W; x++) if (get(x, y) === HAT) st.push([x, y])
  while (st.length) {
    const [cx, cy] = st.pop()!
    for (const [dx, dy] of N4) {
      const nx = cx + dx, ny = cy + dy
      if (nx < 0 || ny < 0 || nx >= FRAME_W || ny > m.eye || get(nx, ny)) continue
      const v = px(s, f, nx, ny)
      if (!v || m.outline.has(v) || isSkin(nx, ny) || m.hairC.has(v)) continue
      set(nx, ny, HAT)
      st.push([nx, ny])
    }
  }
  // « chapeau » qui ne monte pas au-dessus des yeux = lunettes de soleil, masque : accessoire
  const hatSeen = new Uint8Array(FRAME_W * FRAME_H)
  for (let y = 0; y < m.chin; y++) for (let x = 0; x < FRAME_W; x++) {
    if (get(x, y) !== HAT || hatSeen[y * FRAME_W + x]) continue
    const comp: [number, number][] = [[x, y]]
    hatSeen[y * FRAME_W + x] = 1
    for (let i = 0; i < comp.length; i++)
      for (const [dx, dy] of N4) {
        const nx = comp[i][0] + dx, ny = comp[i][1] + dy
        if (get(nx, ny) === HAT && !hatSeen[ny * FRAME_W + nx]) {
          hatSeen[ny * FRAME_W + nx] = 1
          comp.push([nx, ny])
        }
      }
    if (comp.every(([, cy]) => cy >= m.eye - 1)) for (const [cx, cy] of comp) set(cx, cy, ACC)
  }
  // petits reflets entourés de cheveux (mèche plus claire) = cheveux
  const done = new Uint8Array(FRAME_W * FRAME_H)
  for (let y = 0; y < m.chin; y++) for (let x = 0; x < FRAME_W; x++) {
    if (get(x, y) !== HAT || done[y * FRAME_W + x]) continue
    const comp: [number, number][] = [[x, y]]
    done[y * FRAME_W + x] = 1
    let hair = 0, other = 0
    for (let i = 0; i < comp.length; i++) {
      const [cx, cy] = comp[i]
      for (const [dx, dy] of N4) {
        const nx = cx + dx, ny = cy + dy
        const l = get(nx, ny)
        if (l === HAT) {
          if (!done[ny * FRAME_W + nx]) {
            done[ny * FRAME_W + nx] = 1
            comp.push([nx, ny])
          }
        } else if (l === HAIR) hair++
        else if (px(s, f, nx, ny) && !m.outline.has(px(s, f, nx, ny))) other++
      }
    }
    if (comp.length < 12 && hair > other) for (const [cx, cy] of comp) set(cx, cy, HAIR)
  }
  // reste de la tête : au-dessus des yeux = cheveux ; dessous, collé à la peau = accessoire (lunettes, moustache, barbe)
  for (let y = 0; y < m.chin; y++) for (let x = 0; x < FRAME_W; x++) {
    const v = px(s, f, x, y)
    if (!v || m.outline.has(v) || get(x, y)) continue
    if (y < m.eye) set(x, y, HAIR)
    else if (N4.some(([dx, dy]) => isSkin(x + dx, y + dy))) set(x, y, ACC)
  }
  // 3. cheveux : morceaux reliés ; ceux qui ne montent pas au-dessus des yeux ni ne tombent sous le menton = ombre du visage
  const seen = new Uint8Array(FRAME_W * FRAME_H)
  for (let y = 0; y <= m.chin; y++) for (let x = 0; x < FRAME_W; x++) {
    if (get(x, y) !== HAIR || seen[y * FRAME_W + x]) continue
    const comp: [number, number][] = []
    const st: [number, number][] = [[x, y]]
    seen[y * FRAME_W + x] = 1
    while (st.length) {
      const [cx, cy] = st.pop()!
      comp.push([cx, cy])
      for (const [dx, dy] of N4) {
        const nx = cx + dx, ny = cy + dy
        if (nx < 0 || ny < 0 || nx >= FRAME_W || ny >= FRAME_H || seen[ny * FRAME_W + nx]) continue
        const v = px(s, f, nx, ny)
        if (get(nx, ny) === HAIR || (ny >= m.chin && m.longHair && m.hairC.has(v) && !isSkin(nx, ny))) {
          seen[ny * FRAME_W + nx] = 1
          st.push([nx, ny])
        }
      }
    }
    const main = comp.some(([, cy]) => cy < m.eye || cy > m.chin) || comp.length >= 6
    for (const [cx, cy] of comp) {
      if (!main) set(cx, cy, skin[at(s, f, cx, cy)] ? FACE : ACC)
      else set(cx, cy, HAIR) // cheveux longs sur les épaules / le dos
    }
  }
  // 4. couleurs restantes et contour : d'après les voisins (plusieurs passes)
  for (let pass = 0; pass < 4; pass++)
    for (let y = 0; y < FRAME_H; y++) for (let x = 0; x < FRAME_W; x++) {
      const v = px(s, f, x, y)
      if (!v || get(x, y)) continue
      const nb = N4.map(([dx, dy]) => get(x + dx, y + dy)).filter((l) => l)
      if (!nb.length) continue
      const isOutline = m.outline.has(v)
      let l: number
      if (isOutline && nb.filter((n) => n === FACE).length >= 3) l = FACE // yeux, bouche
      else if (isOutline && get(x - 1, y) === FACE && get(x + 1, y) === FACE) l = FACE
      else if (isOutline) l = PRIORITY.find((p) => nb.includes(p))!
      else {
        const cnt = new Map<number, number>()
        for (const n of nb) cnt.set(n, (cnt.get(n) ?? 0) + 1)
        l = [...cnt].sort((a, b) => b[1] - a[1])[0][0]
      }
      if (pass < 3 && isOutline && !nb.length) continue
      set(x, y, l)
    }
  // restes isolés : zone
  for (let y = 0; y < FRAME_H; y++) for (let x = 0; x < FRAME_W; x++) if (px(s, f, x, y) && !get(x, y)) set(x, y, zone(y) === FACE ? HAIR : zone(y))
  // éclaboussures, poussière : groupes de moins de 3 pixels détachés du personnage
  const blob = new Uint8Array(FRAME_W * FRAME_H)
  for (let y = 0; y < FRAME_H; y++) for (let x = 0; x < FRAME_W; x++) {
    if (!px(s, f, x, y) || blob[y * FRAME_W + x]) continue
    const comp: [number, number][] = [[x, y]]
    blob[y * FRAME_W + x] = 1
    for (let i = 0; i < comp.length; i++)
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = comp[i][0] + dx, ny = comp[i][1] + dy
        if (nx < 0 || ny < 0 || nx >= FRAME_W || ny >= FRAME_H || blob[ny * FRAME_W + nx] || !px(s, f, nx, ny)) continue
        blob[ny * FRAME_W + nx] = 1
        comp.push([nx, ny])
      }
    if (comp.length < 3) for (const [cx, cy] of comp) set(cx, cy, 0)
  }
}
