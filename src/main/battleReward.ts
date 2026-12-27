// Expérience gagnée à chaque K.O. adverse, comme la 3e génération (Cmd_getexp de la ROM) :
// - elle va aux monstres du joueur qui ont affronté CE monstre adverse et sont encore debout à son K.O. ;
// - Multi Exp tenu : moitié aux porteurs debout, moitié aux participants ;
// - combat de dresseur : × 1,5 pour chaque monstre.
// - Sinnoh et Johto : Oeuf Chance tenu, × 1,5 avant le bonus du dresseur (la console DS).
// Elle reste acquise même si le monstre tombe K.O. plus tard ou si le combat est perdu ensuite.
// Elle est donnée tout de suite (messages, niveaux, attaques), avant la suite du combat (battle.ts grantExp).

// Expérience de base d'un adversaire vaincu : rendement × niveau / 7 (division entière du jeu).
export function baseExp(expYield: number, level: number): number {
  return Math.floor((expYield * level) / 7)
}

export class ExpLedger {
  private facing = new Map<string, Set<string>>() // adversaire -> monstre du joueur qui l'ont affronté
  private activePlayer = new Map<string, string>() // place (p1a, p1b) -> monstre du joueur
  private activeFoe = new Map<string, string>() // place (p2a, p2b) -> adversaire
  private down = new Set<string>() // monstre du joueur K.O.
  private earned = new Map<string, number>()

  constructor(fainted: string[] = []) {
    for (const uid of fainted) this.down.add(uid)
  }

  // Entrée d'un monstre (place « p1a », « p2b »...) : il affronte les adversaires présents, ou ceux-ci l'affrontent.
  switchIn(place: string, uid: string): void {
    if (place.startsWith('p1')) {
      this.activePlayer.set(place, uid)
      for (const foe of this.activeFoe.values()) this.facing.get(foe)?.add(uid)
    } else {
      this.activeFoe.set(place, uid)
      this.facing.set(uid, new Set([...this.activePlayer.values()].filter((p) => !this.down.has(p))))
    }
  }

  // Changement de place sans entrée (Dépl. en combat triple)
  placed(place: string, uid: string): void {
    ;(place.startsWith('p1') ? this.activePlayer : this.activeFoe).set(place, uid)
  }

  playerFainted(uid: string): void {
    this.down.add(uid)
  }

  playerRevived(uid: string): void {
    this.down.delete(uid)
  }

  // K.O. d'un adversaire : partage de son expérience (rend ce que chacun gagne sur CE K.O.). `holders` = porteurs de Multi Exp de l'équipe (debout ou non).
  foeFainted(foe: string, base: number, holders: string[], trainer: boolean, lucky: string[] = []): Map<string, number> {
    const sentIn = [...(this.facing.get(foe) ?? [])].filter((p) => !this.down.has(p))
    const share = holders.filter((p) => !this.down.has(p))
    const now = new Map<string, number>()
    if (sentIn.length === 0 && share.length === 0) return now
    const part = Math.max(1, Math.floor((share.length > 0 ? base / 2 : base) / Math.max(1, sentIn.length)))
    const shareExp = share.length > 0 ? Math.max(1, Math.floor(base / 2 / share.length)) : 0
    for (const uid of new Set([...sentIn, ...share])) {
      let gain = (share.includes(uid) ? shareExp : 0) + (sentIn.includes(uid) ? part : 0)
      if (lucky.includes(uid)) gain = Math.floor((gain * 150) / 100)
      if (trainer) gain = Math.floor((gain * 150) / 100)
      this.earned.set(uid, (this.earned.get(uid) ?? 0) + gain)
      now.set(uid, gain)
    }
    this.facing.delete(foe)
    return now
  }

  // Expérience gagnée par chaque monstre depuis le début du combat.
  gains(): Map<string, number> {
    return new Map(this.earned)
  }

  isDown(uid: string): boolean {
    return this.down.has(uid)
  }
}
