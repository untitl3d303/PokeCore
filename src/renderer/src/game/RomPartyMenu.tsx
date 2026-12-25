import { useEffect, useState } from 'react'
import { filledPixels, hpColorRow, textWidth, type BattleUi } from '@shared/battleUi'
import type { PartyMember } from '@shared/battle'
import type { MenuScreens } from '@shared/menuScreens'
import { tr } from '@shared/lang/tr'
import { audio } from '../audio'
import { isBackKey } from './controls'
import { isConfirmKey, menuDirection } from './menuNav'
import { gbaUpper } from './gameText'
import { CANCEL, movePartyCursor, partySlots, partySpread, WIDE_W } from './romPartyLayout'
import { useUserFrame } from './userFrames'
import RomScreen, { blit, partyBackdrop, img, S, text, windowFrame, WIN_INK, type Ctx, type Hit, type View } from './RomScreen'

// Écran Équipe de la ROM pendant un combat : changer de monstre, ou choisir qui reçoit un objet.
interface Props {
  ui: BattleUi
  menus: MenuScreens
  party: (PartyMember & { index: number })[] // index = place dans view.party
  doubles: boolean
  use: { name: string; revive: boolean; pp?: 'one' | 'all' } | null // objet à donner
  sendOut: boolean // « ENVOYER » (après un K.O.) au lieu de « ECHANGER »
  onPick: (index: number, move?: number) => void // move : attaque qui reçoit les PP
  onBack: (() => void) | null // null : un monstre doit être envoyé
}

const STATUS_FRAME: Record<string, number> = { psn: 0, tox: 0, par: 1, slp: 2, frz: 3, brn: 4 }
const FAINTED = 6
const HP_COLOR = { 1: 'green', 2: 'yellow', 3: 'red' } as const
const ICON_SPEED = { 1: 8, 2: 14, 3: 22 } as const // images par pose de l'icône, selon les PV

const STRETCH = 71 // colonne de la petite case qui s'étire

export default function RomPartyMenu({ ui, menus, party, doubles, use, sendOut, onPick, onBack }: Props) {
  const mons = party.slice(0, 6)
  const slots = partySlots(doubles)
  const [cursor, setCursor] = useState(0)
  const [action, setAction] = useState<0 | 1 | null>(null) // fenêtre ECHANGER / RETOUR ouverte
  const [move, setMove] = useState<number | null>(null) // Huile : fenêtre de choix de l'attaque
  const [notice, setNotice] = useState<string | null>(null)
  const [icons, setIcons] = useState<Record<string, string>>({})
  const { images, info } = menus
  const menuFrame = useUserFrame(ui.menu)
  const small = ui.font!
  const normal = ui.fontNormal!
  const ink: [string, string] = [info.party.ink, info.party.shade]
  const actions = [sendOut ? tr('ENVOYER', 'SEND OUT') : tr('ECHANGER', 'SHIFT'), tr('RETOUR', 'CANCEL')]

  const iconKey = (m?: (typeof mons)[number]): string => `${m?.dexNum ?? 0}-${m?.look?.form ?? 0}`
  const dexKey = mons.map(iconKey).join()
  useEffect(() => {
    let alive = true
    for (const key of new Set(dexKey.split(','))) {
      const [n, form] = key.split('-').map(Number)
      if (n > 0) void window.api.getMonIcon(n, form).then((src) => alive && src && setIcons((o) => ({ ...o, [key]: src })))
    }
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dexKey])

  const pick = (i: number): void => {
    const m = mons[i]
    if (!m) return
    if (use?.pp) {
      const low = (m.moves ?? []).some((v) => v.pp < v.maxPp)
      if (!low) setNotice(tr("Ça n'aura aucun effet.", "It won't have any effect."))
      else if (use.pp === 'all') onPick(m.index)
      else setMove(0)
    } else if (use) {
      if (use.revive ? m.fainted : !m.fainted) onPick(m.index)
      else setNotice(tr("Ça n'aura aucun effet.", "It won't have any effect."))
    } else setAction(0)
  }
  const doAction = (a: 0 | 1): void => {
    setAction(null)
    const m = mons[cursor]
    if (a === 1 || !m) return
    const name = gbaUpper(m.name)
    if (m.fainted) setNotice(tr(`${name} n'a plus d'énergie\npour combattre!`, `${name} has no energy\nleft to battle!`))
    else if (m.active) setNotice(tr(`${name} est déjà\nau combat!`, `${name} is already\nin battle!`))
    else onPick(m.index)
  }
  const moves = (move !== null && mons[cursor]?.moves) || []
  const doMove = (i: number): void => {
    const v = moves[i]
    setMove(null)
    if (!v) return
    if (v.pp >= v.maxPp) setNotice(tr("Ça n'aura aucun effet.", "It won't have any effect."))
    else onPick(mons[cursor].index, i)
  }
  const confirm = (): void => {
    audio.se('select')
    if (notice) setNotice(null)
    else if (move !== null) doMove(move)
    else if (action !== null) doAction(action)
    else if (cursor === CANCEL) onBack?.()
    else pick(cursor)
  }
  const cancel = (): void => {
    if (notice) setNotice(null)
    else if (move !== null) setMove(null)
    else if (action !== null) setAction(null)
    else onBack?.()
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const dir = menuDirection(e.keyCode)
      if (isBackKey(e)) {
        if (!e.repeat) cancel()
      } else if (dir) {
        e.preventDefault()
        if (notice) return
        audio.se('select')
        if (move !== null) setMove(Math.max(0, Math.min(moves.length - 1, move + (dir === 'down' ? 1 : dir === 'up' ? -1 : 0))))
        else if (action !== null) setAction(action === 0 ? 1 : 0)
        else setCursor(movePartyCursor(cursor, dir, mons.length, doubles, !!onBack))
      } else if (isConfirmKey(e.keyCode)) {
        e.preventDefault()
        if (!e.repeat) confirm()
      } else if (!notice && action === null && move === null && Number(e.key) >= 1 && Number(e.key) <= mons.length) {
        setCursor(Number(e.key) - 1)
        pick(Number(e.key) - 1)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // cases à leur place dans la fenêtre : grandes cases à gauche, petites allongées jusqu'à droite
  const place = (v: View): { x: number; y: number; big: boolean }[] => slots.map((s) => ({ ...s, x: s.x + partySpread(v.left, v.right).left }))

  const base = (g: Ctx, v: View): void => {
    partyBackdrop(g, img(images['party-bg']), v)
    const sp = partySpread(v.left, v.right)
    place(v).forEach((s, i) => {
      const m = mons[i]
      const sheet = img(images[s.big ? 'party-main' : 'party-wide'])
      const h = s.big ? 56 : 24
      const ex = s.big ? 0 : sp.extra
      // la petite case s'allonge entre le nom et la barre de PV (colonne unie)
      const box = (sy: number): void => {
        if (s.big) return blit(g, sheet, 0, sy, 80, h, s.x, s.y)
        blit(g, sheet, 0, sy, STRETCH, h, s.x, s.y)
        if (sheet && ex) g.drawImage(sheet, STRETCH, sy, 1, h, (s.x + STRETCH) * S, s.y * S, ex * S, h * S)
        blit(g, sheet, STRETCH, sy, WIDE_W - STRETCH, h, s.x + STRETCH + ex, s.y)
      }
      if (!m) {
        if (!s.big) box(4 * h)
        return
      }
      const state = (m.fainted ? 2 : 0) + (i === cursor ? 1 : 0)
      box(state * h)
      const at = s.big ? { name: [24, 11], lv: [32, 20], sex: [64, 20], hp: [38, 36], bar: [24, 35], room: 54 } : { name: [22, 3], lv: [32, 12], sex: [64, 12], hp: [102 + ex, 12], bar: [88 + ex, 10], room: 50 + ex }
      const name = gbaUpper(m.name)
      text(g, small, name, s.x + at.name[0], s.y + at.name[1], ink, Math.min(1, at.room / textWidth(small, name)))
      if (!m.status && !m.fainted) text(g, small, tr('N.', 'Lv.') + m.level, s.x + at.lv[0], s.y + at.lv[1], ink)
      if (m.gender) text(g, small, m.gender === 'M' ? '♂' : '♀', s.x + at.sex[0], s.y + at.sex[1], m.gender === 'M' ? info.party.male : info.party.female)
      const num = (n: number, x: number): number => text(g, small, String(n), x + textWidth(small, '000') - textWidth(small, String(n)), s.y + at.hp[1], ink)
      const slash = text(g, small, '/', num(m.hp, s.x + at.hp[0]), s.y + at.hp[1], ink)
      num(m.maxHp, slash)
      const fill = filledPixels(m.hp, m.maxHp, 48)
      const bar = (x: number, bw: number, c: [string, string]): void => {
        g.fillStyle = c[0]
        g.fillRect((s.x + at.bar[0] + x) * 4, (s.y + at.bar[1]) * 4, bw * 4, 4)
        g.fillStyle = c[1]
        g.fillRect((s.x + at.bar[0] + x) * 4, (s.y + at.bar[1] + 1) * 4, bw * 4, 8)
      }
      bar(0, fill, info.party.hp[HP_COLOR[hpColorRow(m.hp, m.maxHp)]])
      bar(fill, 48 - fill, info.party.hp.empty)
    })
    if (onBack) {
      blit(g, img(images['party-cancel']), 0, cursor === CANCEL ? 16 : 0, 56, 16, 184 + sp.right, 136 + v.bottom)
      const label = tr('RETOUR', 'CANCEL')
      text(g, small, label, 195 + sp.right + Math.floor((48 - textWidth(small, label)) / 2), 137 + v.bottom, ink)
    }
  }

  const sprites = (g: Ctx, f: number, v: View): void => {
    const ball = img(images['party-ball'])
    place(v).forEach((s, i) => {
      const m = mons[i]
      if (!m) return
      // points d'accroche de la console (centre des sprites), mesurés depuis le coin de la case
      const at = s.big ? { mon: [8, 16], ball: [8, 10], hold: [12, 26], status: [48, 28] } : { mon: [8, 10], ball: [6, 17], hold: [12, 20], status: [48, 19] }
      const on = i === cursor
      blit(g, ball, 0, on ? 32 : 0, 32, 32, s.x + at.ball[0] - 16, s.y + at.ball[1] - 16)
      const speed = m.hp >= m.maxHp ? 6 : ICON_SPEED[hpColorRow(m.hp, m.maxHp)]
      const pose = m.fainted ? 0 : Math.floor(f / speed) & 1
      const dx = !on && !s.big ? -4 : 0
      const dy = on ? (pose ? -3 : 1) : s.big ? -4 : 0
      blit(g, img(icons[iconKey(m)]), 0, pose * 32, 32, 32, s.x + at.mon[0] - 16 + dx, s.y + at.mon[1] - 16 + dy)
      if (m.item) blit(g, img(images['party-hold']), 0, 0, 8, 8, s.x + at.hold[0] - 4, s.y + at.hold[1] - 4)
      const st = m.fainted ? FAINTED : m.status ? STATUS_FRAME[m.status] : undefined
      if (st !== undefined) blit(g, img(images['party-status']), 0, st * 8, 32, 8, s.x + at.status[0] - 16, s.y + at.status[1] - 4)
    })
    if (onBack) blit(g, ball, 0, cursor === CANCEL ? 32 : 0, 32, 32, 198 - 16 + partySpread(v.left, v.right).right, 148 - 16 + v.bottom)
  }

  // fenêtres : accrochées en bas ; le message part de la gauche, les choix sont à droite
  const top = (g: Ctx, v: View): void => {
    const frame = img(menuFrame)
    const { extra, left, right } = partySpread(v.left, v.right)
    const b = v.bottom
    const box = (x: number, y: number, w: number, h: number, lines: string[]): void => {
      windowFrame(g, frame, x, y, w, h)
      lines.forEach((l, i) => text(g, normal, l, x, y + (h > 16 ? i * 16 : 0) + 1, WIN_INK, Math.min(1, w / textWidth(normal, l))))
    }
    if (notice) return box(8 + left, 120 + b, 224 + extra, 32, notice.split('\n'))
    if (move !== null) {
      box(8 + left, 136 + b, 120 + extra, 16, [tr('Quelle attaque?', 'Which move?')])
      windowFrame(g, frame, 144 + right, 88 + b, 88, 64)
      moves.forEach((v, i) => {
        if (i === move) text(g, normal, '▶', 144 + right, 89 + b + i * 16, WIN_INK)
        const name = gbaUpper(v.name)
        text(g, normal, name, 152 + right, 89 + b + i * 16, WIN_INK, Math.min(1, 80 / textWidth(normal, name)))
      })
      return
    }
    if (action !== null) {
      box(8 + left, 136 + b, 128 + extra, 16, [tr('Que faire?', 'Do what?')])
      windowFrame(g, frame, 152 + right, 120 + b, 80, 32)
      actions.forEach((a, i) => {
        if (i === action) text(g, normal, '▶', 152 + right, 121 + b + i * 16, WIN_INK)
        text(g, normal, a, 160 + right, 121 + b + i * 16, WIN_INK)
      })
      return
    }
    box(8 + left, 136 + b, 168 + extra, 16, [use ? tr('Utiliser sur quel {#MON}?', 'Use on which {#MON}?') : tr('Choisir un {#MON}.', 'Choose a {#MON}.')])
  }

  const hits = (v: View): Hit[] => {
    const { extra, right } = partySpread(v.left, v.right)
    const all = { x: -v.left, y: -v.top, w: 240 + v.left + v.right, h: 160 + v.top + v.bottom }
    const at = place(v)
    return notice
    ? [{ label: tr('Suite', 'Next'), ...all, onPick: () => setNotice(null) }]
    : move !== null
      ? [
          { label: tr('Retour', 'Back'), ...all, onPick: () => setMove(null) },
          ...moves.map((mv, i) => ({ label: mv.name, x: 144 + right, y: 88 + v.bottom + i * 16, w: 88, h: 16, onHover: () => setMove(i), onPick: () => doMove(i) }))
        ]
    : action !== null
      ? [
          { label: tr('Retour', 'Back'), ...all, onPick: () => setAction(null) },
          ...actions.map((a, i) => ({ label: a, x: 152 + right, y: 120 + v.bottom + i * 16, w: 80, h: 16, onHover: () => setAction(i as 0 | 1), onPick: () => doAction(i as 0 | 1) }))
        ]
      : [
          ...mons.map((m, i) => ({
            label: m.name,
            x: at[i].x,
            y: at[i].y,
            w: slots[i].big ? 80 : WIDE_W + extra,
            h: slots[i].big ? 56 : 24,
            onHover: () => setCursor(i),
            onPick: () => {
              setCursor(i)
              pick(i)
            }
          })),
          ...(onBack ? [{ label: tr('Retour', 'Back'), x: 184 + right, y: 136 + v.bottom, w: 56, h: 16, onHover: () => setCursor(CANCEL), onPick: onBack }] : [])
        ]
  }

  return <RomScreen drawKey={JSON.stringify([mons, cursor, action, move, notice, doubles, use, sendOut, menuFrame])} base={base} sprites={sprites} top={top} hits={hits} />
}
