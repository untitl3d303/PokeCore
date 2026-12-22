// Sinnoh : ce que le simulateur annonce et que les animations de Platine doivent savoir
// (puissance tirée par Ampleur, forme prise par Morphing).
import type { BattleEvent, BattleMon } from '@shared/battle'
import type { MonLook } from '@shared/monLook'

export type MonForm = { dexNum: number; shiny: boolean; gender?: 'M' | 'F'; look?: MonLook }
type Lines = Omit<BattleEvent, 'seq'>

// formes qui changent l'image (rang = numéro de forme de la ROM)
const SHAPES: Record<number, string[]> = {
  351: ['castform', 'castformsunny', 'castformrainy', 'castformsnowy'],
  386: ['deoxys', 'deoxysattack', 'deoxysdefense', 'deoxysspeed'],
  421: ['cherrim', 'cherrimsunshine'],
  479: ['rotom', 'rotomheat', 'rotomwash', 'rotomfrost', 'rotomfan', 'rotommow'],
  487: ['giratina', 'giratinaorigin'],
  492: ['shaymin', 'shayminsky']
}
const plain = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]/g, '')

const uidOf = (tag: string): string => tag.slice(tag.indexOf(': ') + 2)

export class MoveExtras {
  private forms = new Map<string, MonForm>()
  private landings = 0

  private shape(parts: string[], meta: ReadonlyMap<string, MonForm>): MonForm | undefined {
    const uid = uidOf(parts[2] ?? '')
    const m = meta.get(uid)
    const at = m ? SHAPES[m.dexNum]?.indexOf(plain((parts[3] ?? '').split(',')[0])) ?? -1 : -1
    if (!m || at < 0) return undefined
    const form: MonForm = { dexNum: m.dexNum, shiny: m.shiny, gender: m.gender, look: { ...m.look, form: at } }
    this.forms.set(uid, form)
    return form
  }

  /** Forme prise par une créature (Morphing, climat, forme à l'entrée), à afficher à la place de la sienne. */
  form(uid: string): MonForm | undefined {
    return this.forms.get(uid)
  }

  /** Complète l'attaque en cours et rend l'événement de la ligne (créé au besoin). */
  apply(parts: string[], ev: Lines | null, done: BattleEvent[], meta: ReadonlyMap<string, MonForm>): Lines | null {
    const kind = parts[1]
    if (kind === 'switch' || kind === 'drag') {
      this.forms.delete(uidOf(parts[2] ?? ''))
      const form = this.shape(parts, meta)
      // l'événement d'entrée porte déjà la créature : sa forme s'y ajoute
      if (form && ev?.mon) return { ...ev, mon: { ...ev.mon, look: form.look } }
      return ev
    }
    if (kind === '-formechange' || kind === 'detailschange') {
      const form = this.shape(parts, meta)
      const side = parts[2]?.startsWith('p1') ? 0 : 1
      return form ? { ...(ev ?? { fx: 'text', side }), mon: form as unknown as BattleMon } : ev
    }
    const move = done[done.length - 1]
    if (kind === '-activate' && parts[3] === 'move: Magnitude' && move?.fx === 'move') move.magnitude = Number(parts[4])
    // attaque en deux tours empêchée : la créature partie (Vol, Tunnel...) revient à l'écran
    if (kind === 'cant' && ev) return { ...ev, mon: { landed: ++this.landings } as unknown as BattleMon }
    if (kind !== '-transform') return ev
    const uid = uidOf(parts[2] ?? '')
    const target = uidOf(parts[3] ?? '')
    const from = this.forms.get(target) ?? meta.get(target)
    if (!from) return ev
    // comme le jeu : l'image prend le sexe de la cible, la barre de vie garde celui d'origine
    const form: MonForm = { dexNum: from.dexNum, shiny: from.shiny, gender: meta.get(uid)?.gender, look: { ...from.look, female: from.look?.female ?? from.gender === 'F' } }
    this.forms.set(uid, form)
    if (move?.fx === 'move') move.becomes = form
    const side = parts[2].startsWith('p1') ? 0 : 1
    // seuls ces champs remplacent ceux de la créature affichée
    return { ...(ev ?? { fx: 'text', side }), mon: form as unknown as BattleMon }
  }
}
