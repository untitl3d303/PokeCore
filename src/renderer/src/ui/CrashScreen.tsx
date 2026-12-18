// Filet anti-plantage : une erreur d'affichage React vidait toute la fenêtre (écran bleu sans rien).
// À la place : l'erreur et où elle s'est produite, à copier pour la signaler, et un bouton pour relancer l'affichage.
// Ne voit que les erreurs pendant l'affichage (pas celles d'un clic ou d'une attente réseau, qui ne vident pas l'écran).
import { Component, type ErrorInfo, type ReactNode } from 'react'
import { tr } from '@shared/lang/tr'

interface State {
  error: Error | null
  where: string
  copied: boolean
}

export default class CrashScreen extends Component<{ children: ReactNode }, State> {
  state: State = { error: null, where: '', copied: false }

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return { error: error instanceof Error ? error : new Error(String(error)) }
  }

  componentDidCatch(error: unknown, info: ErrorInfo): void {
    console.error('plantage de l affichage :', error, info.componentStack)
    this.setState({ where: info.componentStack ?? '' })
  }

  private text(): string {
    const e = this.state.error
    return [`${e?.name ?? 'Error'}: ${e?.message ?? ''}`, e?.stack ?? '', this.state.where.trim()].filter(Boolean).join('\n\n')
  }

  private copy = (): void => {
    void navigator.clipboard.writeText(this.text()).then(() => this.setState({ copied: true }), () => undefined)
  }

  render(): ReactNode {
    if (!this.state.error) return this.props.children
    const btn = 'rounded-xl px-4 py-1.5 text-sm font-semibold'
    return (
      <div className="fixed inset-0 z-[2000] flex items-center justify-center bg-slate-950 p-6 text-slate-100">
        <div className="flex max-h-full w-full max-w-3xl flex-col gap-3 rounded-2xl border border-rose-500/50 bg-slate-900 p-5">
          <div className="text-lg font-bold text-rose-300">{tr('Le jeu a planté', 'The game crashed')}</div>
          <div className="text-sm text-slate-300">
            {tr(
              'Copie l’erreur ci-dessous et envoie-la pour qu’elle soit corrigée, puis relance. Une partie en cours reprend à sa dernière sauvegarde.',
              'Copy the error below and send it so it can be fixed, then restart. A game in progress resumes from its last save.'
            )}
          </div>
          <pre className="min-h-0 flex-1 select-text overflow-auto whitespace-pre-wrap rounded-lg bg-black/60 p-3 text-xs text-rose-100">{this.text()}</pre>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={this.copy} className={`${btn} bg-slate-700 hover:bg-slate-600`}>
              {this.state.copied ? tr('Copiée ✓', 'Copied ✓') : tr('Copier l’erreur', 'Copy the error')}
            </button>
            <button type="button" onClick={() => void window.api.arenaForceDs(false).finally(() => location.reload())} className={`${btn} bg-[var(--accent)] text-slate-950`}>
              {tr('Relancer', 'Restart')}
            </button>
          </div>
        </div>
      </div>
    )
  }
}
