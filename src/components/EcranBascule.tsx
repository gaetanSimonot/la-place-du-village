'use client'
/**
 * Les deux écrans de la bascule de domaine (règles : src/lib/bascule.ts).
 *  - « android » (interrupteur ECRAN_ANDROID) : app Android v10 sur l'ancien
 *    domaine. Plein écran, sans fermeture : l'ancienne adresse est finie pour elle.
 *  - « iphone » (interrupteur REDIRECTION) : app iPhone arrivée par la 301
 *    (?demenage=1). Fermable.
 * Aperçu, interrupteurs éteints : ?apercu-bascule=android | iphone
 */
import { useEffect, useState } from 'react'
import { ANCIENS_DOMAINES, DOMAINE, SITE } from '@/lib/site'
import { COOKIE_APP_ANDROID, ECRAN_ANDROID_ACTIF, REDIRECTION_ACTIVE, PAQUET_ANDROID, PARAM_DEMENAGE, REFERER_APP_ANDROID } from '@/lib/bascule'

type Ecran = 'android' | 'iphone' | null
const CREME = '#FBF1DD', TERRA = '#C14A2B', ENCRE = '#2E211A', VERT = '#3E7A52'

function detecter(): Ecran {
  const params = new URLSearchParams(window.location.search)
  const apercu = params.get('apercu-bascule')
  if (apercu === 'android' || apercu === 'iphone') return apercu
  const ua = navigator.userAgent
  if (ANCIENS_DOMAINES.includes(window.location.hostname)) {
    if (!ECRAN_ANDROID_ACTIF) return null
    // Le Referer de l'app n'existe qu'à son ouverture : on le mémorise (même
    // cookie que le middleware), pour les rechargements suivants.
    if (document.referrer.startsWith(REFERER_APP_ANDROID)) {
      document.cookie = `${COOKIE_APP_ANDROID}=1; path=/; max-age=31536000; samesite=lax; secure`
    }
    const app = document.cookie.includes(`${COOKIE_APP_ANDROID}=1`)
    return app && /android/i.test(ua) ? 'android' : null
  }
  if (REDIRECTION_ACTIVE && window.location.hostname === DOMAINE && params.get(PARAM_DEMENAGE) === '1') {
    const apple = (navigator as { vendor?: string }).vendor === 'Apple Computer, Inc.'
    const ios = /iphone|ipad|ipod/i.test(ua) || (apple && navigator.maxTouchPoints > 1)
    const installee = (navigator as { standalone?: boolean }).standalone === true
      || window.matchMedia('(display-mode: standalone)').matches
    // Le paramètre a servi : on le retire pour qu'un rechargement ne rouvre pas l'écran.
    params.delete(PARAM_DEMENAGE)
    const reste = params.toString()
    window.history.replaceState(window.history.state, '', window.location.pathname + (reste ? `?${reste}` : '') + window.location.hash)
    return ios && installee ? 'iphone' : null
  }
  return null
}

export default function EcranBascule() {
  const [ecran, setEcran] = useState<Ecran>(null)
  const [chemin, setChemin] = useState('/')

  useEffect(() => {
    setChemin(window.location.pathname)
    setEcran(detecter())
  }, [])

  if (!ecran) return null

  const cible = SITE + chemin
  const versNavigateur = `intent://${DOMAINE}${chemin}#Intent;scheme=https;action=android.intent.action.VIEW;S.browser_fallback_url=${encodeURIComponent(cible)};end`
  const versPlay = `https://play.google.com/store/apps/details?id=${PAQUET_ANDROID}`

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="bascule-titre"
      style={{
        position: 'fixed', inset: 0, zIndex: 2147483600, background: CREME, color: ENCRE,
        display: 'flex', alignItems: 'center', justifyContent: 'center', overflowY: 'auto',
        padding: 'max(24px, env(safe-area-inset-top)) 22px max(24px, env(safe-area-inset-bottom))',
        fontFamily: 'inherit',
      }}
    >
      <div style={{ width: '100%', maxWidth: 420, textAlign: 'center' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/icon-192.png" alt="" width={72} height={72} style={{ borderRadius: 18 }} />

        {ecran === 'android' ? (
          <>
            <h1 id="bascule-titre" style={{ margin: '18px 0 8px', fontSize: 24, fontWeight: 800, color: TERRA }}>
              Mettez à jour l&apos;app
            </h1>
            <p style={{ margin: '0 0 22px', fontSize: 15.5, lineHeight: 1.5 }}>
              La Place a une nouvelle adresse : <strong>{DOMAINE}</strong>. Cette version de l&apos;app ne fonctionne plus.
              Installez la mise à jour, puis reconnectez-vous une fois.
            </p>
            <a href={versPlay} style={bouton}>Mettre à jour sur Google Play</a>
            <p style={{ margin: '14px 0 0', fontSize: 14 }}>
              <a href={versNavigateur} target="_blank" rel="noopener" style={{ color: ENCRE }}>
                ou ouvrez <strong>{DOMAINE}</strong> dans votre navigateur
              </a>
            </p>
          </>
        ) : (
          <>
            <h1 id="bascule-titre" style={{ margin: '18px 0 8px', fontSize: 24, fontWeight: 800, color: TERRA }}>
              Réinstallez La Place
            </h1>
            <p style={{ margin: '0 0 16px', fontSize: 15.5, lineHeight: 1.5 }}>
              La Place a une nouvelle adresse : <strong>{DOMAINE}</strong>. L&apos;icône de votre écran d&apos;accueil
              pointe vers l&apos;ancienne. Remplacez-la en quatre gestes :
            </p>
            <ol style={{ listStyle: 'decimal', textAlign: 'left', margin: '0 0 22px', paddingLeft: 22, fontSize: 15, lineHeight: 1.6 }}>
              <li>Ouvrez <strong>{DOMAINE}</strong> dans <strong>Safari</strong></li>
              <li>Touchez le bouton <strong>Partager</strong></li>
              <li>Choisissez <strong>« Sur l&apos;écran d&apos;accueil »</strong></li>
              <li>Supprimez l&apos;ancienne icône</li>
            </ol>
            <button onClick={() => setEcran(null)} style={{ ...bouton, border: 0, width: '100%', cursor: 'pointer' }}>
              J&apos;ai compris
            </button>
          </>
        )}
      </div>
    </div>
  )
}

const bouton: React.CSSProperties = {
  display: 'block', textAlign: 'center', background: VERT, color: '#fff', fontWeight: 700, fontSize: 16,
  padding: '13px 16px', borderRadius: 999, textDecoration: 'none', fontFamily: 'inherit',
}
