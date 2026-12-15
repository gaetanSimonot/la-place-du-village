'use client'
/**
 * « LA PLACE DÉMÉNAGE » — affiché UNIQUEMENT sur l'ancien domaine
 * (laplaceduvillage.app), le temps que tout le monde passe sur
 * laplacelocale.app. Sur le nouveau domaine, il ne rend rien.
 *
 * Le bouton emmène à la même page sur la nouvelle adresse. Sur iPhone,
 * l'app ajoutée à l'écran d'accueil reste liée à l'ancienne adresse :
 * il faut la réinstaller, d'où les étapes Safari.
 *
 * Fermable pour la session seulement : il revient à la prochaine ouverture.
 */
import { useEffect, useState } from 'react'
import { ANCIENS_DOMAINES, DOMAINE, SITE } from '@/lib/site'
import { COOKIE_APP_ANDROID, ECRAN_ANDROID_ACTIF, REFERER_APP_ANDROID } from '@/lib/bascule'

const CLE_FERME = 'pdv-demenagement-ferme'
const CREME = '#FBF1DD', TERRA = '#C14A2B', ENCRE = '#2E211A', VERT = '#3E7A52'

export default function BandeauDemenagement() {
  const [visible, setVisible] = useState(false)
  const [iphone, setIphone] = useState(false)
  const [cible, setCible] = useState(SITE)
  const [navigateur, setNavigateur] = useState(SITE)

  useEffect(() => {
    if (!ANCIENS_DOMAINES.includes(window.location.hostname)) return
    if (sessionStorage.getItem(CLE_FERME)) return
    // Dans l'app Android v10 (certifiée pour l'ancien domaine seulement), le
    // lien vers laplacelocale.app s'ouvre avec une barre d'adresse et sans la
    // session : on se tait tant que la v11 n'est pas publiée. Ensuite, c'est
    // l'écran « Mettez à jour l'app » (ECRAN_ANDROID_ACTIF) qui prend le relais.
    const appAndroid = document.referrer.startsWith(REFERER_APP_ANDROID)
      || document.cookie.split('; ').includes(`${COOKIE_APP_ANDROID}=1`)
    if (appAndroid && !ECRAN_ANDROID_ACTIF) return
    const appleVendor = (navigator as { vendor?: string }).vendor === 'Apple Computer, Inc.'
    setIphone(/iphone|ipad|ipod/i.test(navigator.userAgent) || (appleVendor && navigator.maxTouchPoints > 1))
    const chemin = window.location.pathname + window.location.search
    setCible(SITE + chemin)
    // Sur Android, l'ancienne app (téléphones qui ne peuvent pas passer à la
    // v11) garde un lien normal à l'intérieur d'elle-même : l'intent le
    // fait ouvrir dans le navigateur du téléphone.
    setNavigateur(/android/i.test(navigator.userAgent)
      ? `intent://${DOMAINE}${chemin}#Intent;scheme=https;action=android.intent.action.VIEW;S.browser_fallback_url=${encodeURIComponent(SITE + chemin)};end`
      : SITE + chemin)
    setVisible(true)
  }, [])

  if (!visible) return null

  const fermer = () => { sessionStorage.setItem(CLE_FERME, '1'); setVisible(false) }

  return (
    <div
      role="dialog"
      aria-labelledby="demenagement-titre"
      style={{
        position: 'fixed', left: 12, right: 12, bottom: 'calc(12px + env(safe-area-inset-bottom))',
        zIndex: 2147483000, maxWidth: 460, margin: '0 auto',
        background: CREME, color: ENCRE, borderRadius: 18, padding: '18px 18px 16px',
        boxShadow: '0 10px 32px rgba(46,33,26,.28)', border: `2px solid ${TERRA}`,
        fontFamily: 'inherit',
      }}
    >
      <button
        onClick={fermer}
        aria-label="Fermer"
        style={{ position: 'absolute', top: 8, right: 10, background: 'none', border: 0, fontSize: 22, lineHeight: 1, color: ENCRE, cursor: 'pointer', padding: 6 }}
      >×</button>

      <p id="demenagement-titre" style={{ margin: '0 28px 6px 0', fontSize: 18, fontWeight: 800, color: TERRA }}>
        La Place déménage !
      </p>
      <p style={{ margin: '0 0 12px', fontSize: 14.5, lineHeight: 1.45 }}>
        Notre nouvelle adresse : <strong>{DOMAINE}</strong>. L&apos;ancienne va bientôt s&apos;arrêter.
        Vous devrez vous reconnecter une fois sur la nouvelle.
      </p>

      <a
        href={cible}
        style={{ display: 'block', textAlign: 'center', background: VERT, color: '#fff', fontWeight: 700, fontSize: 15, padding: '11px 14px', borderRadius: 999, textDecoration: 'none' }}
      >
        Aller sur {DOMAINE}
      </a>

      <p style={{ margin: '8px 0 0', textAlign: 'center', fontSize: 13.5 }}>
        <a href={navigateur} target="_blank" rel="noopener" style={{ color: ENCRE }}>
          ou ouvrez <strong>{DOMAINE}</strong> dans votre navigateur
        </a>
      </p>

      {iphone && (
        <div style={{ marginTop: 14, fontSize: 14, lineHeight: 1.45 }}>
          <p style={{ margin: '0 0 6px', fontWeight: 700 }}>Vous avez l&apos;app sur votre iPhone ? Réinstallez-la :</p>
          <ol style={{ listStyle: 'decimal', margin: 0, paddingLeft: 20 }}>
            <li>Ouvrez <strong>{DOMAINE}</strong> dans <strong>Safari</strong></li>
            <li>Touchez le bouton <strong>Partager</strong></li>
            <li>Choisissez <strong>« Sur l&apos;écran d&apos;accueil »</strong></li>
            <li>Supprimez l&apos;ancienne icône</li>
          </ol>
        </div>
      )}
    </div>
  )
}
