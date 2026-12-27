// Rangement des textures du décor dans une planche à plusieurs couches de la carte graphique : une seule texture pour tout le
// décor, donc un seul dessin par modèle. Toutes les tailles sont des puissances de deux : on coupe en deux, on recolle.

export interface AtlasSpot {
  x: number
  y: number
  layer: number
  w: number
  h: number
}

export class FieldAtlas {
  private free: AtlasSpot[]
  constructor(readonly side: number, readonly layers: number) {
    this.free = Array.from({ length: layers }, (_, layer) => ({ x: 0, y: 0, layer, w: side, h: side }))
  }

  /** Place pour une image ; null si la planche est pleine. */
  take(w: number, h: number): AtlasSpot | null {
    let best = -1
    for (let i = 0; i < this.free.length; i++) {
      const s = this.free[i]
      if (s.w < w || s.h < h) continue
      if (best < 0 || s.w * s.h < this.free[best].w * this.free[best].h) best = i
    }
    if (best < 0) return null
    let s = this.free.splice(best, 1)[0]
    while (s.w > w || s.h > h) {
      // coupe le côté le plus large par rapport au besoin
      if (s.w / w >= s.h / h) {
        this.free.push({ ...s, x: s.x + s.w / 2, w: s.w / 2 })
        s = { ...s, w: s.w / 2 }
      } else {
        this.free.push({ ...s, y: s.y + s.h / 2, h: s.h / 2 })
        s = { ...s, h: s.h / 2 }
      }
    }
    return s
  }

  /** Rend une place ; deux moitiés voisines redeviennent une seule. */
  give(spot: AtlasSpot): void {
    let s = { ...spot }
    for (let again = true; again; ) {
      again = false
      for (let i = 0; i < this.free.length; i++) {
        const o = this.free[i]
        if (o.layer !== s.layer || o.w !== s.w || o.h !== s.h) continue
        const [x, y] = [Math.min(o.x, s.x), Math.min(o.y, s.y)]
        const wide = o.y === s.y && Math.abs(o.x - s.x) === s.w && x % (s.w * 2) === 0
        const tall = o.x === s.x && Math.abs(o.y - s.y) === s.h && y % (s.h * 2) === 0
        if (!wide && !tall) continue
        this.free.splice(i, 1)
        s = { ...s, x, y, w: wide ? s.w * 2 : s.w, h: wide ? s.h : s.h * 2 }
        again = true
        break
      }
    }
    this.free.push(s)
  }
}
