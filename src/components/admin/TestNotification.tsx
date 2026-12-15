'use client'
/**
 * Bouton admin « M'envoyer une notification de test » : vérifie de bout en
 * bout l'envoi push (clés VAPID, VAPID_SUBJECT, service push) vers les
 * appareils de l'admin connecté seulement.
 */
import { useState } from 'react'
import { authedFetch } from '@/lib/swr-fetchers'

export default function TestNotification() {
  const [envoi, setEnvoi] = useState(false)
  const [message, setMessage] = useState('')

  const tester = async () => {
    setEnvoi(true)
    setMessage('')
    try {
      const r = await authedFetch('/api/admin/push-test', { method: 'POST' })
      if (!r.ok) { setMessage(`Échec (HTTP ${r.status}).`); return }
      const { appareils, acceptes, configure } = await r.json() as { appareils: number; acceptes: number; configure: boolean }
      if (!configure) setMessage('Clés VAPID absentes : rien envoyé.')
      else if (appareils === 0) setMessage('Aucun appareil abonné sur ton compte : active d’abord les notifications.')
      else setMessage(`${acceptes} appareil(s) sur ${appareils} ont accepté la notification.`)
    } catch {
      setMessage('Échec de l’envoi.')
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <div className="bg-white rounded-2xl p-4 shadow-sm">
      <p className="font-bold text-[#2C1810] text-sm mb-1">🔔 Notification de test</p>
      <p className="text-xs text-gray-500 mb-3">
        Envoie une notification à tes appareils seulement, pour vérifier que l&apos;envoi fonctionne.
      </p>
      <button
        onClick={tester}
        disabled={envoi}
        className="text-sm font-bold px-4 py-2 rounded-full bg-[#C4622D] text-white disabled:opacity-60"
      >
        {envoi ? 'Envoi…' : 'M’envoyer une notification de test'}
      </button>
      {message && <p className="text-xs text-[#2C1810] mt-2">{message}</p>}
    </div>
  )
}
