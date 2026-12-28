// Scripts : le comptoir de la Tour de Combat (Platine ; HeartGold pourra émettre les mêmes instructions). La fenêtre
// répond (renderer game/sinnohHost/sinnohFrontier) ; sans elle, le personnage s'arrête poliment comme avant.
import type { SinnohOp } from './types'

// Prix d'un achat en PCo pas encore livré : il part avec l'objet ou l'attaque (même enregistrement)
let due = 0
export const takeDsBpDue = (): number => {
  const price = due
  due = 0
  return price
}

export const frontierOp: SinnohOp = async (op, a, c) => {
  if (!op.startsWith('dsfr')) return null
  const { vars, host, state } = c
  const ask = async (...args: unknown[]): Promise<number> => (await host.ds?.('frontier', ...args)) ?? 0
  const value = (v: number): number => (v >= 0x4000 ? vars[v] ?? 0 : v)
  switch (op) {
    // 1 : le script continue ; sinon (hôte sans choix, série reprise) il s'arrête là
    case 'dsfropen': return (await ask('open')) === 1 ? true : 'end'
    case 'dsfrmode': return (await ask('mode', a[0])) === 1 ? true : 'end'
    case 'dsfrask': { // a : question, argument, variable de réponse
      const answer = await ask('func', a[0], value(a[1]))
      if (a[2] >= 0x4000) vars[a[2]] = answer
      return true
    }
    case 'dsfrban': { // a : phrase sans nom, nombre de créatures demandé ; une phrase de plus par espèce interdite déjà vue
      const n = await ask('banseen')
      state.buffers[0] = String(a[1])
      for (let k = 0; k < n; k++) state.buffers[k + 1] = (await host.name?.('species', await ask('banned', k))) ?? '...'
      await c.show(c.textAt(a[0] + n))
      return true
    }
    case 'dsfrbp': { // a : action, valeur, réponse ou « payé à la livraison »
      if (a[0] === 0) vars[a[1]] = await ask('bp', 0, 0)
      else if (a[0] === 2 && a[2]) due = value(a[1])
      else if (a[0] === 3) {
        due = 0
        vars[a[2]] = await ask('bp', 3, value(a[1]))
      } else await ask('bp', a[0], value(a[1]))
      return true
    }
    case 'dsfrbox': // a : montrer / fermer / mettre à jour, texte « N PCo » (ou -1)
      await ask('box', a[0], a[1] < 0 ? '' : c.textAt(a[1]), due)
      return true
    case 'dsfrtutor': { // a : question, puis case et maître (ou attaque), puis réponse
      if (a[0] === 1) c.decision()
      const answer = a[0] === 2 ? await ask('tutorprice', value(a[1])) : await ask(a[0] === 0 ? 'tutorcount' : 'tutorpick', value(a[1]), value(a[2]))
      vars[a[a[0] === 2 ? 2 : 3]] = answer
      return true
    }
    case 'dsfrshop': // Service d'Échange de Platine : la boutique, en PCo
      c.decision()
      await host.mart?.([-1 - a[0]])
      return true
    case 'dsfrfactory':
      c.decision()
      await ask('factory', value(a[0]))
      return true
    case 'dsfrhall':
      c.decision()
      await ask('hall', value(a[0]))
      return true
    case 'dsfrrecords':
      await ask('records', value(a[0]), value(a[1]), value(a[2]))
      return true
    case 'dsfrhallmon': // a : groupe de lettres, variable de réponse
      vars[a[1]] = await ask('hallmon', value(a[0]))
      return true
    case 'dsfrcastle':
      c.decision()
      await ask('castle', value(a[0]))
      return true
    case 'dsfrarcade':
      c.decision()
      await ask('arcade', value(a[0]))
      return true
    case 'dsfrrun':
      c.decision()
      await ask('run')
      return true
  }
  return null
}
