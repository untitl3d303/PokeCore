// Icônes en traits fins, angles vifs (style « HUD », step 392) : remplacent les emojis de la barre du haut.
// Couleur = currentColor ; en style HUD, la classe hud-ico les teinte avec la couleur du thème (assets/hud.css).

const PATHS = {
  back: 'M7 3 L2 8 L7 13 M2 8 H14',
  save: 'M2 2 H11 L14 5 V14 H2 Z M5 2 V6 H10 V2 M5 14 V10 H11 V14',
  settings: 'M8 1.5 L13.6 4.75 V11.25 L8 14.5 L2.4 11.25 V4.75 Z M8 5.5 L10.2 6.75 V9.25 L8 10.5 L5.8 9.25 V6.75 Z',
  invite: 'M4 3 H8 V7 H4 Z M1.5 14 V11.5 L3.5 9.5 H8.5 L10.5 11.5 V14 M13 3.5 V8.5 M10.5 6 H15.5',
  team: 'M8 2 A6 6 0 1 0 8 14 A6 6 0 1 0 8 2 Z M2 8 H6 M10 8 H14 M8 6 A2 2 0 1 0 8 10 A2 2 0 1 0 8 6 Z',
  bag: 'M3 6 H13 L14 14 H2 Z M5.5 6 V4 L7 2.5 H9 L10.5 4 V6 M5.5 10 H10.5',
  badges: 'M5 1.5 L8 5.5 L11 1.5 M8 5.5 L11.5 7.5 V11.5 L8 13.5 L4.5 11.5 V7.5 Z',
  star: 'M8 1.5 L9.9 5.9 L14.5 6.2 L11 9.2 L12.1 13.8 L8 11.3 L3.9 13.8 L5 9.2 L1.5 6.2 L6.1 5.9 Z',
  dex: 'M3 1.5 H13 V14.5 H3 Z M3 5 H13 M5 3.25 H6 M5.5 7.5 H10.5 V11.5 H5.5 Z',
  map: 'M1.5 3.5 L5.5 2 L10.5 3.5 L14.5 2 V12.5 L10.5 14 L5.5 12.5 L1.5 14 Z M5.5 2 V12.5 M10.5 3.5 V14',
  repel: 'M8 2 A6 6 0 1 0 8 14 A6 6 0 1 0 8 2 Z M3.8 3.8 L12.2 12.2',
  stow: 'M3 8 H13',
  unfold: 'M3 3 H13 V13 H3 Z',
  check: 'M2.5 8.5 L6.5 12.5 L13.5 3.5',
} as const

export type HudIconName = keyof typeof PATHS

/** plain : garde la couleur du texte (boutons pleins couleur accent). */
export default function HudIcon({ name, plain = false }: { name: HudIconName; plain?: boolean }) {
  return (
    <svg
      viewBox="0 0 16 16"
      width="1.05em"
      height="1.05em"
      className={`inline-block shrink-0 ${plain ? '' : 'hud-ico'}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="miter"
      strokeLinecap="square"
      aria-hidden
    >
      <path d={PATHS[name]} />
    </svg>
  )
}
