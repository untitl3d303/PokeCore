// Étal de sceaux du marché : choisir, combien, payer.
import { tr } from '@shared/lang/tr'
import { SEAL_MAX, type SealStall } from '@shared/sinnohSeals'
import type MapScene from './MapScene'
import { loadSealPics, type Pen, type Spot } from './sinnohSealsDraw'
import { dsFont, screen, type View } from './sinnohSealsScreen'

/** Étal de sceaux du marché : choisir, combien, payer. */
export async function playSealStall(scene: MapScene, day: number): Promise<void> {
  const data: SealStall | null = await window.api.sinnohSeals({ kind: 'stall', day })
  if (!data) return
  const { art, items } = data
  const [pics, font] = await Promise.all([loadSealPics(art, []), dsFont()])
  let money = data.money
  let said = ''
  await screen(scene, (close, go) => {
    let pick = 0
    let qty = 1
    const row = (i: number): Spot => ({ id: `i${i}`, x: 6, y: 20 + i * 22, w: 244, h: 22 })
    const room = (): number => Math.max(1, Math.min(SEAL_MAX - items[pick].have, Math.floor(money / items[pick].price)))
    const head = (pen: Pen): void => {
      pen.g.drawImage(pics.plain, 0, 0)
      pen.panel(150, 1, 100, 18)
      pen.text(`${money} ₽`, 244, 2, 2)
    }
    const list: View = {
      spots: () => [...items.map((_, i) => row(i)), { id: 'end', x: 176, y: 174, w: 74, h: 18 }],
      paint: (pen) => {
        head(pen)
        items.forEach((it, i) => {
          const c = row(i)
          pen.panel(c.x, c.y, c.w, c.h + 1)
          pen.g.drawImage(pics.seals[it.seal]!, c.x + 4, c.y - 1)
          pen.text(art.names[it.seal], c.x + 34, c.y + 3)
          pen.text(`x${it.have}`, c.x + 168, c.y + 3, 2)
          pen.text(`${it.price} ₽`, c.x + 238, c.y + 3, 2)
        })
        pen.panel(176, 174, 74, 18)
        pen.text(tr('Retour', 'Back'), 213, 175, 1)
        if (said) {
          pen.panel(3, 174, 170, 18) // le fond de HeartGold a ses propres cadres à cet endroit
          pen.text(said, 9, 175)
        }
      },
      act: (id) => {
        said = ''
        if (id === 'end') return close()
        pick = Number(id.slice(1))
        qty = 1
        if (items[pick].have >= SEAL_MAX) said = tr('Boîte pleine.', 'Case full.')
        else if (items[pick].price > money) said = tr('Pas assez d’argent.', 'Not enough money.')
        else go(count)
      },
      back: close
    }
    const step = (n: number): void => void (qty = ((qty - 1 + n + room() * 10) % room()) + 1)
    const count: View = {
      spots: () => [
        { id: 'less', x: 60, y: 92, w: 30, h: 24 },
        { id: 'more', x: 166, y: 92, w: 30, h: 24 },
        { id: 'buy', x: 48, y: 130, w: 74, h: 24 },
        { id: 'no', x: 134, y: 130, w: 74, h: 24 }
      ],
      paint: (pen) => {
        head(pen)
        const it = items[pick]
        pen.panel(40, 36, 176, 126)
        pen.g.drawImage(pics.seals[it.seal]!, 116, 40)
        pen.text(art.names[it.seal], 128, 66, 1)
        pen.text(`x ${qty}`, 128, 96, 1)
        pen.text(`${it.price * qty} ₽`, 128, 112, 1)
        count.spots().forEach((c, i) => {
          pen.panel(c.x, c.y, c.w, c.h, '#d8f0f8')
          if (i < 2) pen.arrow(c.x + c.w / 2, c.y + 12, i ? 1 : -1)
          else pen.text(i === 2 ? tr('Acheter', 'Buy') : tr('Annuler', 'Cancel'), c.x + c.w / 2, c.y + 4, 1)
        })
      },
      act: async (id) => {
        if (id === 'less') return step(-1)
        if (id === 'more') return step(1)
        if (id === 'buy') {
          const got = await window.api.sinnohSeals({ kind: 'buy', day, seal: items[pick].seal, qty })
          if (got && got.ok) {
            money = got.money
            items[pick].have = got.have
            said = tr('Rangé dans la Boîte.', 'Put in the case.')
          } else said = got && got.why === 'full' ? tr('Boîte pleine.', 'Case full.') : tr('Pas assez d’argent.', 'Not enough money.')
        }
        go(list)
      },
      arrows: (dir) => {
        if (dir !== 'up' && dir !== 'down') return false
        step(dir === 'up' ? 1 : -1)
        return true
      },
      back: () => go(list)
    }
    return list
  }, font)
}
