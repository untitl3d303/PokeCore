// Scène du camion de déménagement (début d'Émeraude) : ce qui se passe à chaque image GBA (60 par seconde).
// Données lues dans la ROM (src/main/gbaTruck.ts) : blocs de la porte, sons, cartons, table du freinage.
// Déroulé, durées et petites formules = reconstitution du code du jeu (tâche de la scène et ses 3 sous-tâches).

export interface TruckInfo {
  door: { x: number; y: number; open: number; closed: number }[] // cases de la porte : bloc lumière (ouverte) / fermée
  se: { move: number; stop: number; unload: number; door: number } // numéros de sons (table des chansons)
  boxes: number[] // numéros locaux des 3 cartons qui sautent
  camX: number[] // décalage horizontal de la caméra pendant le freinage, une valeur toutes les 6 images
  introVar: number // la scène se joue tant que cette variable vaut 0 (première arrivée)
}

// Décalage de repos des 3 cartons (pixels), pour qu'ils ne paraissent pas empilés au cordeau.
export const BOX_REST: [number, number][] = [
  [3, 3],
  [0, -3],
  [-3, 0]
]
const FADE_FRAMES = 8 // fondu depuis le noir : 16 niveaux, 2 par image

// Secousse verticale de la caméra : -1 toutes les 120 images, sinon +1 cinq images sur dix.
export function bobbingY(t: number): number {
  if (t % 120 === 0) return -1
  return t % 10 <= 4 ? 1 : 0
}

// Saut d'un carton : -1 une image toutes les 180.
export function boxJump(t: number): number {
  return (t + 120) % 180 === 0 ? -1 : 0
}

export interface TruckFrame {
  panX: number
  panY: number
  boxes: [number, number][] // décalage (pixels) de chaque carton par rapport à sa case
  veil: number // opacité du voile noir (1 = écran noir)
  se?: keyof TruckInfo['se'] // son à lancer à cette image
  open?: boolean // la porte s'ouvre à cette image (blocs lumière)
  done: boolean // contrôles rendus
}

export class TruckRun {
  private st = 0
  private t = 0
  private sub: 0 | 1 | 2 | 3 = 0 // 0 aucune, 1 route, 2 freinage, 3 arrêt
  private t1 = 0
  private h = 0
  private step = 0
  private v = 0
  private fade = -1 // images depuis le début du fondu (-1 : écran encore noir)
  private panX = 0
  private panY = 0
  private boxes: [number, number][] = BOX_REST.map(([x, y]) => [x, y])
  private finished = false

  constructor(private readonly camX: number[]) {}

  private setBoxes(dx: number, ys: number[]): void {
    this.boxes = BOX_REST.map(([x, y], i) => [x - dx, y + ys[i]])
  }

  private runSub(): void {
    if (this.sub === 1) {
      const t = this.t1
      this.setBoxes(0, [boxJump(t + 30) * 4, boxJump(t) * 2, boxJump(t) * 4])
      if (++this.t1 === 30000) this.t1 = 0
      this.panX = 0
      this.panY = bobbingY(this.t1)
    } else if (this.sub === 2) {
      this.h++
      this.v++
      if (this.h > 5) {
        this.h = 0
        this.step++
      }
      if (this.step >= this.camX.length) {
        this.sub = 0
        return
      }
      if (this.camX[this.step] === 2) this.sub = 3
      const x = this.camX[this.step]
      this.panX = x
      this.panY = bobbingY(this.v)
      this.setBoxes(x, [boxJump(this.v + 30) * 4, boxJump(this.v) * 2, boxJump(this.v) * 4])
    } else if (this.sub === 3) {
      this.h++
      if (this.h > 5) {
        this.h = 0
        this.step++
      }
      if (this.step >= this.camX.length) {
        this.sub = 0
        return
      }
      const x = this.camX[this.step]
      this.panX = x
      this.panY = 0
      this.setBoxes(x, [0, 0, 0])
    }
  }

  // Avance d'une image GBA.
  next(): TruckFrame {
    let se: TruckFrame['se']
    let open: boolean | undefined
    if (this.fade >= 0 && this.fade < FADE_FRAMES) this.fade++
    switch (this.st) {
      case 0:
        if (++this.t === 90) {
          this.t = 0
          this.sub = 1
          this.st = 1
          se = 'move'
        }
        break
      case 1:
        if (++this.t === 150) {
          this.fade = 0
          this.t = 0
          this.st = 2
        }
        break
      case 2:
        if (++this.t > 300 && this.fade >= FADE_FRAMES) {
          this.t = 0
          this.sub = 2
          this.h = 0
          this.step = 0
          this.v = 0
          this.st = 3
          se = 'stop'
        }
        break
      case 3:
        if (this.sub === 0) {
          this.panX = 0 // la caméra reprend sa place
          this.panY = 0
          this.t = 0
          this.st = 4
        }
        break
      case 4:
        if (++this.t === 90) {
          this.t = 0
          this.st = 5
          se = 'unload'
        }
        break
      case 5:
        if (++this.t === 120) {
          this.st = 6
          this.finished = true
          se = 'door'
          open = true
        }
        break
    }
    this.runSub() // sous-tâche (route, freinage, arrêt) après la tâche principale, dans la même image
    const veil = this.fade < 0 ? 1 : 1 - this.fade / FADE_FRAMES
    return { panX: this.panX, panY: this.panY, boxes: this.boxes.map(([x, y]) => [x, y]), veil, se, open, done: this.finished }
  }
}
