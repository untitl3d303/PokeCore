import { dismissInvite, STATUS_TEXT, useNet } from './net/session'
import LauncherFriends from './LauncherFriends'
import { tr } from '@shared/lang/tr'

// Fenêtre « En ligne » : mon nom et mon état, les invitations reçues, puis les amis.
export default function LauncherOnline({ onRoomWith, onJoin }: { onRoomWith: (friend: string) => void; onJoin: (host: string) => void }) {
  const net = useNet()
  const on = net.status === 'online'
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2 rounded-xl bg-slate-800/60 px-4 py-2 text-sm">
        <span className={`inline-block h-3 w-3 rounded-full ${on ? 'bg-emerald-400' : 'bg-rose-500'}`} />
        <strong>{net.username || '—'}</strong>
        <span className="text-slate-400">{STATUS_TEXT[net.status]}</span>
      </div>
      {net.invites.map((h) => (
        <div key={h} className="flex items-center justify-between rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2">
          <span className="text-sm">
            <strong>{h}</strong> {tr('t’invite à son salon', 'invites you to their lobby')}
          </span>
          <span className="flex gap-2">
            <button type="button" tabIndex={-1} onClick={() => { dismissInvite(h); onJoin(h) }} className="rounded-xl bg-[var(--accent)] px-4 py-1 text-sm font-semibold text-slate-950">
              {tr('Rejoindre', 'Join')}
            </button>
            <button type="button" tabIndex={-1} onClick={() => dismissInvite(h)} className="rounded-xl bg-slate-800 px-3 py-1 text-sm hover:bg-slate-700">
              {tr('Ignorer', 'Ignore')}
            </button>
          </span>
        </div>
      ))}
      <LauncherFriends onRoomWith={onRoomWith} />
    </div>
  )
}
