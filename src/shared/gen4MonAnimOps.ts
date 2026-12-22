// Les ordres d'un programme d'animation d'entrée.
import { ATTR, Stop, fxCos, fxSin, whole, type Machine } from './gen4MonAnimMachine'

/** Exécute l'ordre en `pc` ; vrai = attendre l'image suivante. */
export function command(m: Machine): boolean {
  const { code, vars, moves, sprite, fade, word, index, operand, setAttr, applyTranslation, applyShape, newTransform } = m
    const op = code[m.pc]
    switch (op) {
      case 0: // fin : retour à la place de départ
        sprite[ATTR.x] = sprite[ATTR.y] = sprite[ATTR.rotation] = sprite[ATTR.pivotX] = 0
        sprite[ATTR.scaleX] = sprite[ATTR.scaleY] = 256
        m.ended = true
        return true
      case 1:
        return true
      case 2:
        sprite[ATTR.x] = sprite[ATTR.y] = sprite[ATTR.rotation] = sprite[ATTR.pivotX] = 0
        sprite[ATTR.scaleX] = sprite[ATTR.scaleY] = 256
        return false
      case 3: {
        const type = word()
        const a = vars[index()]
        const b = operand(type, 20)
        const condition = word()
        const type2 = word()
        const dest = index()
        // Variante « variable » : la destination est la première des deux.
        const value = type2 === 20 ? word() : vars[index()]
        const result = a < b ? 15 : a > b ? 16 : 17
        if (result === condition) vars[dest] = value
        return false
      }
      case 4: {
        const d = index()
        vars[d] = word()
        return false
      }
      case 5: {
        const d = index()
        vars[d] = vars[index()]
        return false
      }
      case 6:
      case 7: {
        const d = index()
        const type = word()
        const a = vars[index()]
        const b = operand(type)
        vars[d] = op === 6 ? (a + b) | 0 : Math.imul(a, b)
        return false
      }
      case 8:
      case 9:
      case 10: {
        const d = index()
        const t1 = word()
        const t2 = word()
        const a = operand(t1)
        const b = operand(t2)
        if (op !== 8 && b === 0) throw new Stop('division par zéro')
        vars[d] = op === 8 ? (a - b) | 0 : op === 9 ? Math.trunc(a / b) : a % b
        return false
      }
      case 11: {
        const count = word()
        m.loop = { at: m.pc, max: count, count: 0 }
        return false
      }
      case 12:
        if (!m.loop) throw new Stop('fin de boucle sans boucle')
        if (++m.loop.count >= m.loop.max) m.loop = null
        else m.pc = m.loop.at
        return false
      case 13:
      case 14: {
        const attr = word()
        setAttr(attr, vars[index()], op === 14)
        return false
      }
      case 15: {
        const attr = word()
        const value = operand(word(), 20)
        const how = word()
        if (how !== 22 && how !== 23) throw new Stop(`mise à jour ${how}`)
        setAttr(attr, value, how === 23)
        return false
      }
      case 16:
      case 17: {
        const d = index()
        const angle = vars[index()]
        const amplitude = operand(word(), 20)
        const phase = operand(word(), 20)
        const turn = (angle + phase) % 0x10000
        vars[d] = whole((op === 16 ? fxSin(turn) : fxCos(turn)) * amplitude)
        return false
      }
      case 18:
      case 19: {
        const value = vars[index()]
        const axis = word()
        if (axis !== 8 && axis !== 9) throw new Stop(`axe ${axis}`)
        const key = axis === 8 ? 'translateX' : 'translateY'
        moves[key] = op === 18 ? value : moves[key] + value
        return false
      }
      case 20: {
        const key = (['translateX', 'translateY', 'offsetX', 'offsetY', 'scaleX', 'scaleY', 'rotationZ'] as const)[word() - 8]
        if (!key) throw new Stop('valeur inconnue')
        const value = operand(word(), 20)
        const how = word()
        if (how !== 22 && how !== 23) throw new Stop(`mise à jour ${how}`)
        moves[key] = how === 22 ? value : moves[key] + value
        return false
      }
      case 21:
        applyTranslation()
        return false
      case 22:
        applyShape()
        return false
      case 23: {
        const value = vars[index()]
        const axis = word()
        if (axis < 8 || axis > 11) throw new Stop(`axe ${axis}`)
        moves[axis & 1 ? 'offsetY' : 'offsetX'] = value
        return false
      }
      case 24:
        m.waitTransform = true
        return false
      case 25:
        m.yNorm = word()
        return false
      case 26:
      case 27:
      case 28:
      case 29:
      case 30:
        newTransform(op - 26)
        return false
      case 31:
        m.startDelay = word()
        return true
      case 32:
        fade.level = word()
        fade.target = word()
        fade.delay = word()
        fade.color = word()
        fade.count = 0
        fade.active = true
        return false
      case 33:
        if (fade.active) m.waitFade = true
        return fade.active
      default:
        throw new Stop(`ordre ${op}`)
    }
}
