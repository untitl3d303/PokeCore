// Mixeur à baies : fenêtres de texte posées sur l'image (noms, classement, résultats, messages). Positions et contenus du jeu ;
// les phrases viennent de la ROM.
import type { BlenderGame } from '@shared/blender'
import { blenderMaxRpmText } from '@shared/blender'
import { blenderBerryLine, type BlenderBerryInfo, type BlenderTexts } from '@shared/blenderTypes'
import { blockFeel, blockLevel } from '@shared/pokeblock'
import { SCREEN_H, SCREEN_W } from './blenderDraw'

const pct = (v: number, of: number): string => `${(v / of) * 100}%`
const box = 'absolute rounded border-4 border-slate-600 bg-white font-semibold text-slate-900 whitespace-pre-line'
const FONT = 'clamp(9px, 2.1vw, 22px)'
const NAME_POS = [[8, 48], [176, 48], [8, 96], [176, 96]]
export const placeStyle = (x: number, y: number, w: number, h: number): React.CSSProperties => ({ left: pct(x, SCREEN_W), top: pct(y, SCREEN_H), width: pct(w, SCREEN_W), height: pct(h, SCREEN_H), fontSize: FONT })

// Fenêtres de noms des joueurs (visibles de la fin de la chute au classement)
export function PlayerNames({ g }: { g: BlenderGame }): React.JSX.Element | null {
  const rankShown = (g.phase === 'ranking' && g.t >= 48) || (g.phase === 'results' && g.t >= 1)
  if (['fadeIn', 'throw', 'fall'].includes(g.phase) || rankShown) return null
  return (
    <>
      {g.playerAt.map((p, slot) =>
        p === 255 ? null : (
          <div key={slot} className="absolute flex items-center justify-center rounded text-center font-semibold" style={{ ...placeStyle(NAME_POS[slot][0], NAME_POS[slot][1], 56, 16), color: p === 0 ? '#d02020' : '#202020' }}>
            {g.players[p].name}
          </div>
        )
      )}
    </>
  )
}

const Row = ({ x, y, w, children, right }: { x: number; y: number; w?: number; children: React.ReactNode; right?: boolean }): React.JSX.Element => (
  <div className="absolute" style={{ left: pct(x, 168), top: pct(y, 112), width: w ? pct(w, 168) : undefined, textAlign: right ? 'right' : 'left', fontSize: FONT, lineHeight: 1 }}>{children}</div>
)

// Classement puis résultats : une même fenêtre (5, 3) de 21 x 14 cases
export function ResultWindow({ g, texts, infos }: { g: BlenderGame; texts: BlenderTexts; infos: BlenderBerryInfo[] }): React.JSX.Element | null {
  const ranking = g.phase === 'ranking' && g.t >= 48
  const results = g.phase === 'results' && g.t >= 25
  if (!ranking && !results) return null
  const n = g.opponents + 1
  const style = placeStyle(40, 24, 168, 112)
  if (ranking)
    return (
      <div className={box} style={style}>
        <Row x={0} y={1} w={168}><div className="text-center">{texts.ranking}</div></Row>
        {g.places.map((p, i) => (
          <div key={p}>
            <Row x={0} y={41 + 16 * i}>{i + 1}. {g.players[p].name}</Row>
            {[0, 1, 2].map((k) => <Row key={k} x={78 + 32 * k} y={41 + 16 * i} w={24} right>{g.scores[p][k]}</Row>)}
          </div>
        ))}
      </div>
    )
  const y0 = n === 4 ? 17 : 21
  return (
    <div className={box} style={style}>
      <Row x={0} y={1} w={168}><div className="text-center">{texts.results}</div></Row>
      {g.places.map((p, i) => (
        <div key={p}>
          <Row x={8} y={y0 + 16 * i}>{i + 1}. {g.players[p].name}</Row>
          <Row x={0x54} y={y0 + 16 * i}>{blenderBerryLine(infos[g.players[p].item - 133]?.name ?? '', texts.spaceBerry)}</Row>
        </div>
      ))}
      <Row x={0} y={0x51}>{texts.maxSpeed}</Row>
      <Row x={0} y={0x51} w={168} right>{blenderMaxRpmText(g.maxRpm)}{texts.rpm}</Row>
      <Row x={0} y={0x61}>{texts.time}</Row>
      <Row x={0} y={0x61} w={168} right>
        {String(Math.floor(g.frames / 3600)).padStart(2, '0')}{texts.min}{String(Math.floor(g.frames / 60) % 60).padStart(2, '0')}{texts.sec}
      </Row>
    </div>
  )
}

// Phrase du bloc obtenu : « <couleur> est prêt ! Le niveau est de N et la douceur de M. »
export function madeText(g: BlenderGame, texts: BlenderTexts, colors: string[]): string {
  const b = g.block
  if (!b) return ''
  return `${blenderBerryLine(colors[Math.max(1, b.color) - 1] ?? '', texts.wasMade)}\n${texts.levelIs}${blockLevel(b)}${texts.feelIs}${blockFeel(b)}.`
}

export function MessageBox({ text }: { text: string }): React.JSX.Element {
  return (
    <div className={`${box} flex items-center px-[1.5%]`} style={placeStyle(16, 120, 216, 32)}>
      {text}
    </div>
  )
}

export function YesNo({ cursor, yes, no }: { cursor: number; yes: string; no: string }): React.JSX.Element {
  return (
    <div className={`${box} flex flex-col justify-center px-[1%]`} style={placeStyle(168, 72, 40, 32)}>
      {[yes, no].map((label, k) => (
        <div key={label}>{cursor === k ? '▶' : '\u00a0\u00a0'} {label}</div>
      ))}
    </div>
  )
}
