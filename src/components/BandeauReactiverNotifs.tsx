'use client'
/**
 * « RÉACTIVEZ VOS NOTIFICATIONS » — bascule de domaine de décembre 2026.
 *
 * Un abonnement push est lié au domaine : ceux pris sur laplaceduvillage.app
 * s'arrêteront à la coupure de l'ancien domaine. Ce bandeau ne s'affiche que :
 *  - sur le nouveau domaine ;
 *  - à un compte connecté qui recevait les notifications sur l'ancien et ne
 *    s'est pas réabonné sur le nouveau (/api/push/ancien-domaine) ;
 *  - si ce navigateur peut s'abonner maintenant (état 'off' : ni refusé, ni
 *    déjà abonné, ni iPhone non installé).
 *
 * Fermable pour la session seulement, comme « La Place déménage ».
 */
import { useEffect, useState } from 'react'
import { useAuth } from '@/hooks/useAuth'
import { usePushNotifications } from '@/hooks/usePushNotifications'
import { authedFetch } from '@/lib/swr-fetchers'
import { DOMAINE } from '@/lib/site'

const CLE_FERME = 'pdv-reactiver-notifs-ferme'
const CREME = '#FBF1DD', TERRA = '#C14A2B', ENCRE = '#2E211A', VERT = '#3E7A52'

export default function BandeauReactiverNotifs() {
  const { user } = useAuth()
  const userId = user?.id
  const { state, busy, enable } = usePushNotifications()
  const [aReactiver, setAReactiver] = useState(false)
  const [ferme, setFerme] = useState(true)

  useEffect(() => {
    if (!userId || window.location.hostname !== DOMAINE) return
    if (sessionStorage.getItem(CLE_FERME)) return
    setFerme(false)
    let annule = false
    authedFetch('/api/push/ancien-domaine')
      .then(r => (r.ok ? r.json() : { aReactiver: false }))
      .then((d: { aReactiver?: boolean }) => { if (!annule) setAReactiver(!!d.aReactiver) })
      .catch(() => {})
    return () => { annule = true }
  }, [userId])

  if (!userId || ferme || !aReactiver || state !== 'off') return null

  const fermer = () => { sessionStorage.setItem(CLE_FERME, '1'); setFerme(true) }
  const reactiver = async () => { if (await enable()) setAReactiver(false) }

  return (
    <div
      role="dialog"
      aria-labelledby="reactiver-notifs-titre"
      style={{
        position: 'fixed', left: 12, right: 12, top: 'calc(12px + env(safe-area-inset-top))',
        zIndex: 2147482000, maxWidth: 460, margin: '0 auto',
        background: CREME, color: ENCRE, borderRadius: 18, padding: '16px 18px 14px',
        boxShadow: '0 10px 32px rgba(46,33,26,.28)', border: `2px solid ${TERRA}`,
        fontFamily: 'inherit',
      }}
    >
      <button
        onClick={fermer}
        aria-label="Fermer"
        style={{ position: 'absolute', top: 8, right: 10, background: 'none', border: 0, fontSize: 22, lineHeight: 1, color: ENCRE, cursor: 'pointer', padding: 6 }}
      >×</button>

      <p id="reactiver-notifs-titre" style={{ margin: '0 28px 6px 0', fontSize: 17, fontWeight: 800, color: TERRA }}>
        Réactivez vos notifications
      </p>
      <p style={{ margin: '0 0 12px', fontSize: 14.5, lineHeight: 1.45 }}>
        Vous receviez les notifications sur notre ancienne adresse. Pour continuer
        à les recevoir sur <strong>{DOMAINE}</strong>, réactivez-les ici.
      </p>

      <button
        onClick={reactiver}
        disabled={busy}
        style={{
          display: 'block', width: '100%', textAlign: 'center', background: VERT, color: '#fff',
          fontWeight: 700, fontSize: 15, padding: '11px 14px', borderRadius: 999, border: 0,
          cursor: busy ? 'default' : 'pointer', opacity: busy ? 0.6 : 1,
        }}
      >
        {busy ? '…' : 'Réactiver les notifications'}
      </button>
    </div>
  )
}
