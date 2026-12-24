// Fenêtre « Poudre » du marchand de Poudre Baies (haut gauche, comme le jeu) : le total suit chaque échange.
export default function PowderWindow({ label, amount }: { label: string; amount: number }): React.JSX.Element {
  return (
    <div className="pointer-events-none absolute left-2 top-2 z-30 min-w-[9rem] rounded border-4 border-slate-600 bg-white px-3 py-1 font-semibold text-slate-900">
      <div>{label}</div>
      <div className="text-right">{amount}</div>
    </div>
  )
}
