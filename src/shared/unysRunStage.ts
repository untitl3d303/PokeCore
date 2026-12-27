// Scripts d'Unys, mise en scène : personnages, caméra, portes, changement de carte, partenaire (instructions « u_ »).
// Les cases des scripts sont absolues (matrice) : l'état garde l'origine de la carte où l'on est.
import { decodeMovements, type Dir, type MoveAct } from './movement'
import { VOBJ_BASE } from './scriptVm'
import { sinnohMapId } from './sinnoh'
import { FOLLOW_MOVEMENT } from './sinnohLooks'
import type { SinnohOp } from './sinnohRun/types'
import { UNYS_REMAP } from './unysAsk'
import { UNYS_MATRIX, UNYS_PAIR, UNYS_PAIRED, UNYS_PARTNER, unysFlagBack } from './unysFlags'
import { commitUnys, unysPairHere, unysState } from './unysState'

const PLAYER = 255
const SELF = 0xf1
const FOLLOWER = 0xf2
const TALKED = 0x800f
const DIRS: Dir[] = ['up', 'down', 'left', 'right']
const ON_CELL = 255 // sortie vers une case, pas vers une porte
const JUMP_FRAMES = 32 // durée d'un saut
const GLIDE = 6 // chemin sans aucun obstacle

const steps = (d: Dir, n: number, frames: number): MoveAct[] => Array.from({ length: n }, () => ({ k: 'walk', d, frames }))

/** Glissade de la caméra de (dx, dy) cases en `frames` images : les deux axes avancent ensemble. */
export function unysGlide(dx: number, dy: number, frames: number): MoveAct[] {
  const [nx, ny] = [Math.abs(dx), Math.abs(dy)]
  const total = nx + ny
  if (!total) return []
  const each = Math.max(1, Math.round(frames / total))
  const out: MoveAct[] = []
  let [x, y] = [0, 0]
  while (x < nx || y < ny) {
    if (y >= ny || (x < nx && x * ny <= y * nx)) (x++, out.push(...steps(dx < 0 ? 'left' : 'right', 1, each)))
    else (y++, out.push(...steps(dy < 0 ? 'up' : 'down', 1, each)))
  }
  return out
}

const addressOf = (script: number, table: number[]): number => {
  for (let i = 0; i + 1 < table.length; i += 2) if (table[i] === script) return table[i + 1]
  return 0
}

export const unysStageOp: SinnohOp = async (op, a, c) => {
  const { vars, host, flags } = c
  const s = unysState(c)
  const value = (v: number): number => (v >= 0x4000 ? vars[v] ?? 0 : v)
  /** Case de la carte : celles des scripts sont comptées dans la matrice. */
  const cell = (x: number, y: number): [number, number] => [value(x) - s.origin[0], value(y) - s.origin[1]]
  /** Numéro de la scène : joueur, personnage créé par ce script, partenaire, ou celui de la carte. */
  const real = (v: number): number => {
    const id = value(v)
    if (id === PLAYER) return PLAYER
    if (id === SELF) return vars[TALKED] ?? 0
    if (s.made.has(id)) return VOBJ_BASE + id
    return id === FOLLOWER ? UNYS_PARTNER : id
  }
  const show = (id: number, on: boolean): void => {
    if (!s.shown.has(id)) s.shown.set(id, !on)
    host.showObject?.(id, on)
  }
  switch (op) {
    case 'u_move': host.moveObject?.(real(a[0]), decodeMovements(a.slice(1))); return true
    case 'u_moved': await host.waitMovement?.(0); return true
    case 'u_walk': { // acteur, x, y, drapeaux, images par case (60/s), axe
      const [x, y] = cell(a[1], a[2])
      const id = real(a[0])
      if (host.ds) await host.ds('walk', id, x, y, value(a[3]), value(a[4]), value(a[5]))
      else host.setObjectPos?.(id, x, y)
      return true
    }
    case 'u_slide': { // acteur, x, y, images en tout
      const id = real(a[0])
      const [x, y] = cell(a[1], a[2])
      if (host.ds) await host.ds('walk', id, x, y, GLIDE, -value(a[3]), 0)
      else host.setObjectPos?.(id, x, y)
      await host.waitMovement?.(0)
      return true
    }
    case 'u_jump': { // acteur, x, y : un saut droit vers la case, sinon une glissade
      const id = real(a[0])
      const [x, y] = cell(a[1], a[2])
      const at: number[] = []
      if (id === PLAYER) at.push(host.playerPos?.()?.x ?? x, host.playerPos?.()?.y ?? y)
      else await host.ds?.('actorpos', id, at)
      const [dx, dy] = [x - (at[0] ?? x), y - (at[1] ?? y)]
      if (!dx && !dy) return true
      const d: Dir = dx ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down'
      if (dx && dy) await host.ds?.('walk', id, x, y, GLIDE, -JUMP_FRAMES, 0)
      else host.moveObject?.(id, [{ k: 'jump', d, tiles: Math.abs(dx + dy) }])
      return true
    }
    case 'u_put': { // acteur, x, y, sens
      const id = real(a[0])
      const [x, y] = cell(a[1], a[2])
      if (id !== PLAYER) host.setObjectPos?.(id, x, y)
      else await host.ds?.('put', x, y)
      host.turnObject?.(id, DIRS[value(a[3])] ?? 'down')
      return true
    }
    case 'u_new': { // numéro, apparence, x, y, sens
      const id = value(a[0])
      s.made.add(id)
      host.vobject?.('create', id, a[1], ...cell(a[2], a[3]), DIRS[value(a[4])] ?? 'down')
      return true
    }
    case 'u_show': { // n'apparaît que si son drapeau est éteint
      const id = real(a[0])
      const f = host.objectFlag?.(id) ?? 0
      if (!f || !flags.has(f)) show(id, true)
      return true
    }
    case 'u_hide': {
      const id = real(a[0])
      if (id === VOBJ_BASE + value(a[0])) s.made.delete(value(a[0]))
      show(id, false)
      return true
    }
    case 'u_ownflag': vars[a[1]] = unysFlagBack(host.objectFlag?.(real(a[0])) ?? 0); return true
    case 'u_actorpos': { // acteur, variable x, variable y
      const id = real(a[0])
      const at: number[] = []
      if (id === PLAYER) {
        const p = host.playerPos?.()
        if (p) at.push(p.x, p.y)
      } else await host.ds?.('actorpos', id, at)
      if (at.length === 2) [vars[a[1]], vars[a[2]]] = [at[0] + s.origin[0], at[1] + s.origin[1]]
      return true
    }
    case 'u_railpos': { // acteur, trois variables, puis [x, y, morceau, avancée, côté]... : la case la plus proche
      const id = real(a[0])
      const at: number[] = []
      const p = host.playerPos?.()
      if (id !== PLAYER) await host.ds?.('actorpos', id, at)
      else if (p) at.push(p.x, p.y)
      let best = Infinity
      for (let i = 4; i + 4 < a.length && at.length === 2; i += 5) {
        const far = Math.abs(a[i] - at[0]) + Math.abs(a[i + 1] - at[1])
        if (far < best) [best, vars[a[1]], vars[a[2]], vars[a[3]]] = [far, a[i + 2], a[i + 3], a[i + 4]]
      }
      return true
    }
    case 'u_railput': { // ligne, avancée, côté, puis les cases des rails : le joueur y est posé
      for (let i = 3; i + 4 < a.length; i += 5) if (a[i + 2] === value(a[0]) && a[i + 3] === value(a[1]) && a[i + 4] === value(a[2])) { await host.ds?.('put', a[i], a[i + 1]); break }
      return true
    }
    case 'u_behave': host.setObjectMovement?.(real(a[0]), a[1]); return true
    case 'u_home': host.setObjectHome?.(a[0], { x: cell(a[1], a[2])[0], y: cell(a[1], a[2])[1], dir: DIRS[value(a[3])] ?? 'down' }); return true
    // caméra
    case 'u_camon': host.camera?.spawn(); s.camera = true; s.pan = [0, 0]; await host.ds?.('cam3d', 0); return true
    case 'u_ride': { // trajet montré par la vue en 3D : genre (1 cocon, 2 wagonnet), garde le fondu, puis ses réglages
      const ms = (await host.ds?.('mech3d', ...(a[0] === 1 ? ['cocoon', a[2]] : ['coaster', 'ride', ...a.slice(2)]))) ?? 0
      s.rode = ms > 0 && !a[1]
      return true
    }
    case 'u_ridedone': await host.ds?.('mech3d', 'done'); return true
    case 'u_lift': await host.ds?.('mech3d', 'lift', ['bottom', 'gym', 'under'][a[0]], ...a.slice(1)); return true // vue en 3D seule
    case 'u_web': await host.ds?.('mech3d', 'web', 'pop', a[0]); return true // vue en 3D seule
    case 'u_sunk': void host.ds?.('mech3d', 'sunk', ...a); return true // vue en 3D seule
    case 'u_camx': await host.ds?.('cam3d', ...a); return true // vue en 3D seule
    case 'u_cam': { // case visée, images : la vue part du joueur ; puis les valeurs de la ROM pour la vue en 3D
      if (a.length > 3) await host.ds?.('cam3d', 1, ...a.slice(3), a[2] / 2)
      const p = host.playerPos?.()
      if (!p) return true
      const [dx, dy] = [a[0] - s.origin[0] - p.x, a[1] - s.origin[1] - p.y]
      host.camera?.move(unysGlide(dx - s.pan[0], dy - s.pan[1], a[2]))
      s.pan = [dx, dy]
      return true
    }
    case 'u_shake': { // images (0 : à compter), puis les réglages de la ROM, variables comprises
      const set = a.slice(1).map(value)
      await host.ds?.('shake', a[0] || Math.max(1, (set[2] ?? 0) * (set[3] ?? 0) * 2), ...set)
      return true
    }
    case 'u_actorat': { // variable numéro, variable trouvé, x, y
      const id = (await host.ds?.('actorat', ...cell(a[2], a[3]))) ?? -1
      vars[a[1]] = id >= 0 ? 1 : 0
      if (id >= 0) vars[a[0]] = id
      return true
    }
    case 'u_front': { // variable numéro, variable trouvé : la case devant le joueur
      const p = host.playerPos?.()
      const [dx, dy] = [[0, 1], [0, 1], [0, -1], [-1, 0], [1, 0]][host.facing?.() ?? 1]
      const id = p ? (await host.ds?.('actorat', p.x + dx, p.y + dy)) ?? -1 : -1
      vars[a[1]] = id >= 0 ? 1 : 0
      if (id >= 0) vars[a[0]] = id
      return true
    }
    case 'u_exstate': vars[a[0]] = (await host.ds?.('exstate')) ?? 0; return true // 0 à pied, 1 vélo, 2 sur l'eau
    case 'u_warpat': host.setWarpPos?.(value(a[0]), ...cell(a[1], a[2])); return true
    case 'u_box': await host.ds?.('unysbox', a[0] as number, ...(a[1] === undefined ? [] : [value(a[1] as number)])); return true
    case 'u_call': await host.ds?.('unyscall', a[0] as number); return true // écran du Vokit : ouvert (numéro) ou fermé (0)
    case 'u_face': await host.ds?.('unysface', a[0] as number, a[1] as number); return true
    case 'u_signboard': await host.ds?.('unyssign', value(a[0]), ...(a[1] ? [1] : [])); return true
    case 'u_signat': host.setSignPos?.(value(a[0]), ...cell(a[1], a[2])); return true
    case 'u_camback': await host.ds?.('cam3d', 2, a[0] / 2, a[1] ?? 0); host.camera?.move(unysGlide(-s.pan[0], -s.pan[1], a[0])); s.pan = [0, 0]; return true
    case 'u_camwait': await host.camera?.wait(); await host.ds?.('cam3d', 4); return true
    case 'u_camoff': await host.camera?.wait(); await host.ds?.('cam3d', 4); await host.ds?.('cam3d', 5); host.camera?.remove(); s.camera = false; s.pan = [0, 0]; return true
    // portes du décor : la poignée retient la case
    case 'u_handle': { // variable, x, y
      s.handles.push(cell(a[1], a[2]))
      vars[a[0]] = s.handles.length
      return true
    }
    case 'u_prop': { // poignée, animation (0 : ouvrir)
      const at = s.handles[value(a[0]) - 1]
      if (at) await host.door?.(value(a[1]) === 0, at[0], at[1])
      return true
    }
    // changement de carte : les variables du script sont gardées de côté, la nouvelle carte joue ses propres scripts
    case 'u_leave': await commitUnys(c); s.kept = Object.fromEntries(Object.entries(vars).filter(([k]) => Number(k) >= 0x8000)); s.zone = a[0]; s.origin = [a[1], a[2]]; return true
    case 'u_arrived': Object.assign(vars, s.kept); s.made.clear(); s.handles = []; s.pan = [0, 0]; await commitUnys(c); return true
    case 'u_remap': { // évènement, vrai : change un morceau de carte dès la prochaine arrivée
      const bit = 1 << value(a[0])
      vars[UNYS_MATRIX] = value(a[1]) ? (vars[UNYS_MATRIX] ?? 0) | bit : (vars[UNYS_MATRIX] ?? 0) & ~bit
      await host.story?.(UNYS_REMAP, [vars[UNYS_MATRIX]])
      return true
    }
    case 'u_exit': { // groupe, carte, x, y ; rien : la case où l'on est
      const p = host.playerPos?.()
      const here = sinnohMapId(s.zone ?? 0)
      if (a.length) host.setDynamicWarp?.({ group: a[0], map: a[1], warpId: ON_CELL, x: a[2], y: a[3] })
      else if (p) host.setDynamicWarp?.({ group: here.group, map: here.index, warpId: ON_CELL, ...p })
      return true
    }
    // partenaire
    case 'u_pair': { // acteur, dresseur, numéro du script, garde son numéro, puis [numéro, adresse]... : l'habitant devient le 254
      const id = real(a[0])
      Object.assign(vars, { [UNYS_PAIR.zone]: (s.zone ?? 0) + 1, [UNYS_PAIR.actor]: id, [UNYS_PAIR.trainer]: value(a[1]), [UNYS_PAIR.script]: value(a[2]), [UNYS_PAIR.keep]: value(a[3]) })
      flags.add(UNYS_PAIRED)
      show(UNYS_PARTNER, true)
      await host.ds?.('pair', UNYS_PARTNER, true, addressOf(value(a[2]), a.slice(4)), id)
      show(id, false)
      return true
    }
    case 'u_unpair': { // numéro du script qu'il reprend, puis [numéro, adresse]...
      if (!vars[UNYS_PAIR.zone]) return true
      // il reste le 254 jusqu'au départ, ou redevient l'habitant qu'il était
      const [home, script] = [vars[UNYS_PAIR.actor], addressOf(value(a[0]), a.slice(1))]
      const back = !vars[UNYS_PAIR.keep] && unysPairHere(vars, s.zone)
      if (back) show(home, true)
      await host.ds?.('pair', back ? home : UNYS_PARTNER, false, script, UNYS_PARTNER)
      if (back) show(UNYS_PARTNER, false)
      for (const k of Object.values(UNYS_PAIR)) delete vars[k]
      flags.delete(UNYS_PAIRED)
      return true
    }
    case 'u_follow': { // à l'arrivée sur une carte : le partenaire se place sur la case du joueur, et répond par ce script
      const id = UNYS_PARTNER
      if (!vars[UNYS_PAIR.zone]) return (host.showObject?.(id, false), true) // il attend, caché, qu'un habitant devienne partenaire
      const p = host.playerPos?.()
      if (p) host.setObjectPos?.(id, p.x, p.y)
      host.showObject?.(id, true)
      host.setObjectMovement?.(id, FOLLOW_MOVEMENT)
      await host.ds?.('pair', id, true, a[0])
      return true
    }
  }
  return null
}
