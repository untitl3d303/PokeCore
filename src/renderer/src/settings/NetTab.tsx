import { useEffect, useState } from 'react'
import type { BrokerConfig } from '@shared/coop/netProtocol'
import { tr } from '@shared/lang/tr'
import OnlineName from './OnlineName'
import { loadPrivacy, savePrivacy, type PrivacyPrefs } from './privacyStore'

// Réglages réseau : nom réservé, vie privée, serveur PeerJS personnalisé et relais TURN.
export default function NetTab() {
  const [b, setB] = useState<BrokerConfig | null>(null)
  const [port, setPort] = useState('443')
  const [saved, setSaved] = useState(false)
  const [priv, setPriv] = useState<PrivacyPrefs>(loadPrivacy)
  const setPrivacy = (patch: Partial<PrivacyPrefs>): void => {
    const next = { ...priv, ...patch }
    savePrivacy(next)
    setPriv(next)
  }

  function load(p: { broker: BrokerConfig }): void {
    setB(p.broker)
    setPort(String(p.broker.port))
  }
  useEffect(() => {
    void window.api.getProfile().then(load)
  }, [])

  function edit(patch: Partial<BrokerConfig>): void {
    setB((cur) => (cur ? { ...cur, ...patch } : cur))
    setSaved(false)
  }

  async function save(): Promise<void> {
    if (!b) return
    load(await window.api.setProfile({ broker: { ...b, port: Number(port) } }))
    setSaved(true)
  }

  if (!b) return null
  const input = 'rounded-lg border-2 border-slate-700 bg-slate-800 px-3 py-1 text-sm outline-none focus:border-[var(--accent)]'
  return (
    <div className="flex flex-col gap-2">
      <OnlineName ownServer={!b.host} />
      <h3 className="mt-3 font-semibold">{tr('Vie privée', 'Privacy')}</h3>
      <p className="text-xs text-slate-400">
        {tr(
          'Le jeu ne contacte Internet que pour ces deux choses. Coupe-les si tu préfères (effet au prochain lancement).',
          'The game only goes online for these two things. Turn them off if you prefer (applies on next launch).'
        )}
      </p>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={priv.updates} onChange={(e) => setPrivacy({ updates: e.target.checked })} />
        {tr('Chercher une nouvelle version au lancement (GitHub)', 'Check for a new version on launch (GitHub)')}
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={priv.autoNet} onChange={(e) => setPrivacy({ autoNet: e.target.checked })} />
        {tr('Se connecter tout seul au serveur de rencontre (jeu à plusieurs, amis)', 'Connect automatically to the matchmaking server (multiplayer, friends)')}
      </label>

      <h3 className="mt-3 font-semibold">{tr('Serveur réseau (optionnel)', 'Network server (optional)')}</h3>
      <p className="text-xs text-slate-400">
        {tr(
          'Laisse l’hôte vide pour utiliser le serveur de PokeCore : il retient ton nom, ta liste d’amis et le jour de ta dernière connexion, jamais ta ROM ni ta sauvegarde. Un autre hôte = un serveur PeerJS, sans nom réservé.',
          'Leave the host empty to use the PokeCore server: it stores your name, your friend list and the day you last connected, never your ROM or your save. Another host = a PeerJS server, without reserved names.'
        )}
      </p>
      <input className={input} placeholder={tr('Hôte (vide = serveur de PokeCore)', 'Host (empty = PokeCore server)')} value={b.host} onChange={(e) => edit({ host: e.target.value })} />
      <div className="flex gap-2">
        <input className={`${input} w-24`} placeholder="Port" value={port} onChange={(e) => { setPort(e.target.value); setSaved(false) }} />
        <input className={`${input} flex-1`} placeholder={tr('Chemin', 'Path')} value={b.path} onChange={(e) => edit({ path: e.target.value })} />
      </div>

      <h3 className="mt-3 font-semibold">{tr('Relais (si ton ami reste hors ligne)', 'Relay (if your friend stays offline)')}</h3>
      <p className="text-xs text-slate-400">
        {tr(
          'Certaines box refusent la connexion directe entre deux maisons. Un relais TURN fait alors passer les messages. Colle ici l’adresse et les identifiants donnés par ton fournisseur de relais (Metered, Cloudflare…). Les deux joueurs peuvent mettre le même. Plusieurs adresses : sépare-les par un espace.',
          'Some routers block the direct connection between two homes. A TURN relay then passes the messages along. Paste here the address and credentials given by your relay provider (Metered, Cloudflare…). Both players can use the same one. Several addresses: separate them with a space.'
        )}
      </p>
      <input className={input} placeholder="turn:exemple.com:3478 turns:exemple.com:443" value={b.turnUrl} onChange={(e) => edit({ turnUrl: e.target.value })} />
      <div className="flex gap-2">
        <input className={`${input} flex-1`} placeholder={tr('Utilisateur', 'Username')} value={b.turnUser} onChange={(e) => edit({ turnUser: e.target.value })} />
        <input className={`${input} flex-1`} type="password" placeholder={tr('Mot de passe du relais', 'Relay password')} value={b.turnPass} onChange={(e) => edit({ turnPass: e.target.value })} />
      </div>

      <div className="flex items-center gap-3">
        <button type="button" onClick={() => void save()} className="hud-btn rounded-lg bg-[var(--accent)] px-3 py-1 text-sm font-semibold text-slate-900 hover:brightness-110">
          {tr('Enregistrer', 'Save')}
        </button>
        {saved && <span className="text-xs text-emerald-300">{tr('✓ Enregistré — relance le jeu pour l’appliquer', '✓ Saved — restart the game to apply')}</span>}
      </div>
    </div>
  )
}
