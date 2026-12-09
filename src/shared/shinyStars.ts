// Étoiles d'un monstre Shiny, reproduites depuis le code du jeu (FR : Task_ShinyStars 0x80F1B64,
// étoile qui tourne 0x80F1D74, étoile en diagonale 0x80F1DC8). Deux tâches en même temps :
// - attente de 60 images, puis une étoile toutes les 4 images, 5 au total ;
// - 1re étoile : grande (16x16), puis petites (tuile +4 pour les 2e à 4e, +5 pour la 5e) ;
// - tâche « tourne » : x2 = Sin(a, 24), y2 = Cos(a, 24), a += 12 par image, disparaît après 255 ;
// - tâche « diagonale » : cachée 4 images en (-32, 32), puis +5 / -5 par image jusqu'à x2 > 32 ;
// - le son est joué par la tâche diagonale à sa 1re étoile.

export interface Star {
  big: boolean
  tile: number // décalage en tuiles dans l'image des étoiles
  x2: number
  y2: number
  hidden: boolean
}

interface Live extends Star {
  diag: boolean
  t: number
}

const WAIT = 60
const COUNT = 5

// Sin/Cos du jeu : table de 256 pas sur un tour, amplitude en pixels (arrondi vers le bas, >> 8)
const gbaSin = (a: number, amp: number): number => Math.floor((Math.round(Math.sin((a & 255) * Math.PI / 128) * 256) * amp) / 256)
const gbaCos = (a: number, amp: number): number => gbaSin(a + 64, amp)

export class ShinyStars {
  private frame = 0
  private spawned = 0
  private live: Live[] = []
  sound = false // vrai pendant l'image où le son doit partir

  get done(): boolean {
    return this.spawned >= COUNT && this.live.length === 0
  }

  get stars(): Star[] {
    return this.live
  }

  step(): void {
    this.sound = false
    // rappels des sprites existants (avant ceux créés à cette image, comme le jeu)
    this.live = this.live.filter((s) => {
      if (!s.diag) {
        s.x2 = gbaSin(s.t, 24)
        s.y2 = gbaCos(s.t, 24)
        s.t += 12
        return s.t <= 255
      }
      if (s.t <= 3) {
        s.t++
        return true
      }
      s.hidden = false
      s.x2 += 5
      s.y2 -= 5
      return s.x2 <= 32
    })
    if (this.frame >= WAIT && this.spawned < COUNT && (this.frame - WAIT) % 4 === 0) {
      const n = this.spawned
      const big = n === 0
      const tile = big ? 0 : n <= 3 ? 4 : 5
      this.live.push({ diag: false, t: 0, big, tile, x2: 0, y2: 0, hidden: false })
      this.live.push({ diag: true, t: 0, big, tile, x2: -32, y2: 32, hidden: true })
      if (n === 0) this.sound = true
      this.spawned++
    }
    this.frame++
  }
}
