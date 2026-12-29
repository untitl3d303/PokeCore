// Message quand la ROM d'Ultra-Soleil n'est pas là (ou illisible).
import { tr } from '@shared/lang/tr'

export default function RomMissing({ error, expected }: { error: string; expected?: string }): React.JSX.Element {
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm">
      <div>{error}</div>
      {expected && (
        <>
          <div className="text-slate-300">{tr('Place ta copie déchiffrée ici (ou dans le dossier de ROM choisi dans l’appli) :', 'Put your decrypted copy here (or in the ROM folder chosen in the app):')}</div>
          <code className="select-text break-all text-slate-100">{expected}</code>
        </>
      )}
    </div>
  )
}
