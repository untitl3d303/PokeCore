// Éditeur de capsules du PC : prendre un sceau, le poser, le reprendre ; clic droit : le ranger.
import { tr } from '@shared/lang/tr'
import {
  CAPSULES, CAPSULE_SEALS, SEAL_COUNT, SEAL_RADIUS, attach, detach, inCapsule, placeSeal, removeSeal, wearer,
  type SealEdit
} from '@shared/sinnohSeals'
import { SealPuffs } from '@shared/sinnohSealPuffs'
import { drawSystem } from '@shared/gen4Effect/draw'
import type MapScene from './MapScene'
import { loadSealPics, type Pen, type Spot } from './sinnohSealsDraw'
import { dsFont, screen, type View } from './sinnohSealsScreen'

const CENTER = { x: 188, y: 72 } // centre de la grande capsule du fond de pose
const PAGE = 8

/** Éditeur de capsules du PC ; la partie est mise à jour à la fermeture. */
export async function playSealEditor(scene: MapScene): Promise<void> {
  const data: SealEdit | null = await window.api.sinnohSeals({ kind: 'edit' })
  if (!data) return
  const { art, seals: s, team } = data
  const [pics, font] = await Promise.all([loadSealPics(art, team), dsFont()])
  let capsule = 0
  let page = 0
  let held: { seal: number; x: number; y: number; uid?: string | null } | null = null // x, y autour du centre de la capsule
  let trial: SealPuffs | null = null // bouton « essayer » : l'effet rejoué sur la capsule
  let timer = 0
  const stop = (): void => {
    window.clearInterval(timer)
    trial = null
  }
  await screen(scene, (close, go, redraw) => {
    const tryIt = async (): Promise<void> => {
      const seals = s.capsules[capsule]
      const puffs = seals.length ? await window.api.sinnohSeals({ kind: 'effect', seals }).catch(() => null) : null
      if (!puffs?.length) return
      stop()
      trial = new SealPuffs(puffs, { x: CENTER.x, y: CENTER.y + 30 })
      timer = window.setInterval(() => {
        trial?.step()
        if (!trial || trial.done) stop()
        redraw()
      }, 1000 / 30)
    }
    const free = (): number[] => Array.from({ length: SEAL_COUNT }, (_, i) => i + 1).filter((n) => (s.owned[n] ?? 0) > 0)
    const pages = (): number => Math.max(1, Math.ceil(free().length / PAGE))
    const shown = (): number[] => free().slice(page * PAGE, (page + 1) * PAGE)
    const cellOf = (i: number): Spot => ({ id: `c${i}`, x: 4 + (i % 4) * 63, y: 20 + Math.floor(i / 4) * 48, w: 60, h: 46 })
    const icon = (pen: Pen, uid: string | null, x: number, y: number): void => {
      const img = uid ? pics.mons.get(uid) : undefined
      if (img) pen.g.drawImage(img, 0, 0, 32, 32, x, y, 32, 32) // 1re des deux images de l'icône
    }
    const list: View = {
      spots: () => [...Array.from({ length: CAPSULES }, (_, i) => cellOf(i)), { id: 'end', x: 176, y: 168, w: 76, h: 20 }],
      paint: (pen) => {
        pen.g.drawImage(pics.plain, 0, 0)
        pen.panel(4, 2, 248, 17)
        pen.text(art.texts.choose, 128, 2, 1)
        for (let i = 0; i < CAPSULES; i++) {
          const c = cellOf(i)
          pen.panel(c.x, c.y, c.w, c.h, '#e8f8f8', '#58a8b0')
          pen.g.drawImage(pics.capsule, c.x + 4, c.y + 4)
          pen.text(String(i + 1), c.x + 56, c.y + 2, 2)
          if (s.capsules[i].length) pen.text(`${s.capsules[i].length}/${CAPSULE_SEALS}`, c.x + 4, c.y + 29)
          icon(pen, wearer(s, i), c.x + 26, c.y + 14)
        }
        pen.panel(176, 168, 76, 20)
        pen.text(tr('Terminer', 'Done'), 214, 170, 1)
      },
      act: (id) => {
        if (id === 'end') return close()
        capsule = Number(id.slice(1))
        go(edit)
      },
      back: close
    }
    const slot = (i: number): Spot => ({ id: `s${i}`, x: 6 + (i % 2) * 56, y: 8 + Math.floor(i / 2) * 24, w: 52, h: 24 })
    const place = (p: { x: number; y: number }): Spot => ({ id: '', x: CENTER.x + p.x - 12, y: CENTER.y + p.y - 12, w: 24, h: 24 })
    const hold = (seal: number): void => void (held = { seal, x: 0, y: 0 })
    const putDown = (): void => {
      if (held && placeSeal(s, capsule, held.seal, held.x, held.y) && held.uid) attach(s, capsule, held.uid)
      held = null
    }
    let full = 0 // heure du dernier refus « capsule pleine »
    let empty = false // « attacher » demandé sur une capsule vide
    const edit: View = {
      spots: () => [
        ...shown().map((_, i) => slot(i)),
        { id: 'prev', x: 6, y: 158, w: 26, h: 24 },
        { id: 'next', x: 36, y: 158, w: 26, h: 24 },
        { id: 'worn', x: 68, y: 152, w: 72, h: 36 },
        { id: 'done', x: 156, y: 152, w: 72, h: 36 },
        { id: 'try', x: 76, y: 137, w: 64, h: 15 },
        ...s.capsules[capsule].map((p, i) => ({ ...place(p), id: `p${i}` }))
      ],
      paint: (pen) => {
        pen.g.drawImage(pics.edit, 0, 0)
        shown().forEach((n, i) => {
          const c = slot(i)
          pen.g.drawImage(pics.seals[n]!, c.x, c.y)
          pen.text(`x${s.owned[n]}`, c.x + 25, c.y + 4)
        })
        for (const p of s.capsules[capsule]) {
          const c = place(p)
          pen.g.drawImage(pics.seals[p.seal]!, c.x, c.y)
        }
        pen.panel(15, 137, 38, 17)
        pen.text(`${page + 1}/${pages()}`, 34, 138, 1)
        pen.panel(158, 137, 60, 15)
        pen.text(`${capsule + 1} : ${s.capsules[capsule].length}/${CAPSULE_SEALS}`, 188, 137, 1)
        for (const [x, dir] of [[6, -1], [36, 1]] as const) {
          pen.panel(x, 158, 26, 24)
          pen.arrow(x + 13, 170, dir)
        }
        pen.panel(76, 137, 64, 15)
        pen.text(tr('Essayer', 'Try'), 108, 137, 1)
        const uid = wearer(s, capsule)
        icon(pen, uid, 70, 150)
        pen.text(uid ? tr('Changer', 'Change') : tr('Attacher', 'Attach'), uid ? 138 : 104, 162, uid ? 2 : 1, '#ffffff', '#606060')
        pen.text(tr('Terminer', 'Done'), 192, 162, 1, '#ffffff', '#606060')
        const named = held?.seal ?? 0
        if (empty && !named) pen.text(tr('Capsule vide', 'Empty capsule'), 50, 117, 1)
        if (named) pen.text(art.names[named], 50, 117, 1)
        else if (Date.now() - full < 1500) pen.text(`${CAPSULE_SEALS}/${CAPSULE_SEALS} !`, 50, 117, 1)
        if (held) {
          const c = place(held)
          pen.g.drawImage(pics.seals[held.seal]!, c.x, c.y)
          pen.frame(c, '#f8a800')
        }
        if (trial) {
          const img = pen.g.getImageData(0, 0, 256, 192)
          for (const sys of trial.systems) drawSystem({ width: 256, height: 192, rgba: new Uint8Array(img.data.buffer) }, sys)
          pen.g.putImageData(img, 0, 0)
        }
      },
      act: (id, point) => {
        empty = id === 'worn' && !s.capsules[capsule].length
        stop()
        if (id === 'try') return tryIt()
        if (id === 'prev') page = (page + pages() - 1) % pages()
        else if (id === 'next') page = (page + 1) % pages()
        else if (id === 'done') go(list)
        else if (id === 'worn') {
          if (s.capsules[capsule].length) go(mons)
        } else if (id.startsWith('s')) {
          if (s.capsules[capsule].length >= CAPSULE_SEALS) return void (full = Date.now())
          hold(shown()[Number(id.slice(1))])
          if (point) Object.assign(held!, { x: point.x - CENTER.x, y: point.y - CENTER.y })
        } else if (id.startsWith('p')) {
          const uid = wearer(s, capsule) // gardé si le sceau n'est que déplacé
          const p = removeSeal(s, capsule, Number(id.slice(1)))
          if (p) held = { ...p, uid }
          page = Math.min(page, pages() - 1)
        }
      },
      move: (x, y) => {
        if (held) Object.assign(held, { x: Math.round(x - CENTER.x), y: Math.round(y - CENTER.y) })
      },
      // sceau tenu : dans la capsule il est posé, ailleurs il retourne dans la boîte
      click: (x, y) => {
        if (!held) return false
        if (!Number.isNaN(x)) Object.assign(held, { x: x - CENTER.x, y: y - CENTER.y })
        if (Math.hypot(held.x, held.y) <= SEAL_RADIUS + 10) putDown()
        else held = null
        page = Math.min(page, pages() - 1)
        return true
      },
      arrows: (dir) => {
        if (!held) return false
        const d = 4
        Object.assign(held, inCapsule(held.x + (dir === 'left' ? -d : dir === 'right' ? d : 0), held.y + (dir === 'up' ? -d : dir === 'down' ? d : 0)))
        return true
      },
      drop: (id) => {
        if (held) held = null
        else if (id.startsWith('p')) removeSeal(s, capsule, Number(id.slice(1)))
      },
      back: () => {
        stop()
        if (held) held = null
        else go(list)
      }
    }
    const row = (i: number): Spot => ({ id: `m${i}`, x: 40, y: 2 + i * 26, w: 176, h: 25 })
    const mons: View = {
      spots: () => [...team.map((_, i) => row(i)), { id: 'none', x: 40, y: 164, w: 86, h: 24 }, { id: 'back', x: 130, y: 164, w: 86, h: 24 }],
      paint: (pen) => {
        pen.g.drawImage(pics.plain, 0, 0)
        team.forEach((m, i) => {
          const c = row(i)
          pen.panel(c.x, c.y, c.w, c.h)
          icon(pen, m.uid, c.x + 2, c.y - 6)
          pen.text(m.name, c.x + 40, c.y + 5)
          const at = s.worn[m.uid]
          if (at !== undefined) pen.text(`n° ${at + 1}`, c.x + c.w - 6, c.y + 5, 2)
        })
        for (const [x, label] of [[40, tr('Retirer', 'Remove')], [130, tr('Retour', 'Back')]] as const) {
          pen.panel(x, 164, 86, 24)
          pen.text(label, x + 43, 168, 1)
        }
      },
      act: (id) => {
        if (id === 'none') detach(s, capsule)
        else if (id !== 'back') attach(s, capsule, team[Number(id.slice(1))].uid)
        go(edit)
      },
      back: () => go(edit)
    }
    return list
  }, font)
  stop()
  await window.api.sinnohSeals({ kind: 'save', seals: s })
}
