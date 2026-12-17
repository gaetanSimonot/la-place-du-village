'use client'
/**
 * Les deux écrans de la bascule de domaine (règles : src/lib/bascule.ts).
 *  - « android » (interrupteur ECRAN_ANDROID) : app Android v10 sur l'ancien
 *    domaine. Plein écran, sans fermeture : l'ancienne adresse est finie pour elle.
 *    Après « Mettre à jour », il passe à « rouvrir » : Android garde ouverte
 *    l'ancienne page après la mise à jour, il faut fermer l'app et la rouvrir
 *    (une page ne peut pas fermer l'app elle-même : testé, Chrome refuse).
 *  - « iphone » (interrupteur REDIRECTION) : app iPhone arrivée par la 301
 *    (?demenage=1). Fermable.
 * Aperçu, interrupteurs éteints : ?apercu-bascule=android | rouvrir | iphone
 */
import { useEffect, useState } from 'react'
import { ANCIENS_DOMAINES, DOMAINE, SITE } from '@/lib/site'
import { COOKIE_APP_ANDROID, ECRAN_ANDROID_ACTIF, REDIRECTION_ACTIVE, PAQUET_ANDROID, PARAM_DEMENAGE, REFERER_APP_ANDROID } from '@/lib/bascule'

type Ecran = 'android' | 'rouvrir' | 'iphone' | null
const CLE_MAJ_LANCEE = 'lp-bascule-maj-lancee'
// Couleurs de l'app (globals.css : --orange, --vert, --texte) + jaune des fanions.
const ORANGE = '#C84B2F', VERT = '#2D5A3D', JAUNE = '#E9B23A', ENCRE = '#1A1209', DOUX = '#7A6A5A'
const VERT_BOUTON = '#3A7955'

function detecter(): Ecran {
  const params = new URLSearchParams(window.location.search)
  const apercu = params.get('apercu-bascule')
  if (apercu === 'android' || apercu === 'rouvrir' || apercu === 'iphone') return apercu
  const ua = navigator.userAgent
  if (ANCIENS_DOMAINES.includes(window.location.hostname)) {
    if (!ECRAN_ANDROID_ACTIF) return null
    // Le Referer de l'app n'existe qu'à son ouverture : on le mémorise (même
    // cookie que le middleware), pour les rechargements suivants.
    if (document.referrer.startsWith(REFERER_APP_ANDROID)) {
      document.cookie = `${COOKIE_APP_ANDROID}=1; path=/; max-age=31536000; samesite=lax; secure`
    }
    const app = document.cookie.includes(`${COOKIE_APP_ANDROID}=1`)
    if (!app || !/android/i.test(ua)) return null
    return sessionStorage.getItem(CLE_MAJ_LANCEE) ? 'rouvrir' : 'android'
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
  const domaine = <strong style={{ color: ENCRE }}>{DOMAINE}</strong>

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="bascule-titre"
      style={{
        position: 'fixed', inset: 0, zIndex: 2147483600, overflowY: 'auto', color: ENCRE,
        background: 'linear-gradient(180deg, #FDF7EC 0%, #F6E5C8 100%)', fontFamily: 'inherit',
      }}
    >
      <Guirlande />
      <div style={{
        minHeight: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center',
        padding: 'max(84px, calc(env(safe-area-inset-top) + 72px)) 28px max(28px, env(safe-area-inset-bottom))',
        boxSizing: 'border-box', textAlign: 'center',
      }}>
        <div style={{ width: '100%', maxWidth: 360 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/icon-512.png" alt="" width={112} height={112}
            style={{ display: 'block', margin: '0 auto', borderRadius: 26, boxShadow: '0 14px 32px rgba(200,75,47,0.22)' }} />
          <div style={{ marginTop: 14, fontFamily: 'var(--font-display), inherit', fontWeight: 800, fontSize: 22, color: ORANGE, lineHeight: 1.1 }}>
            La Place
          </div>
          <div style={{ marginTop: 4, fontFamily: 'var(--font-hand), Caveat, cursive', fontWeight: 500, fontSize: 19, color: VERT, lineHeight: 1.1 }}>
            Bienvenue chez vous.
          </div>
          <div style={{ width: 34, height: 3, borderRadius: 999, background: ORANGE, margin: '18px auto 0' }} />

          <h1 id="bascule-titre" style={{
            margin: '20px 0 10px', fontFamily: 'var(--font-display), inherit', fontWeight: 800,
            fontSize: 26, letterSpacing: '-0.02em', lineHeight: 1.15, color: ENCRE,
          }}>
            La Place fait peau neuve
          </h1>

          {ecran === 'android' ? (
            <>
              <p style={texte}>
                Nouveau nom, nouveau logo, nouvelle adresse&nbsp;: {domaine}. Pour continuer, installez la mise à jour.
              </p>
              <Etapes etapes={[
                <>Mettez à jour l&apos;app sur <strong>Google Play</strong></>,
                <>Reconnectez-vous <strong>une seule fois</strong></>,
              ]} />
              <a href={versPlay} style={bouton} onClick={() => {
                try { sessionStorage.setItem(CLE_MAJ_LANCEE, '1') } catch { /* navigation privée */ }
                // Le Play Store s'ouvre par-dessus ; l'écran change derrière lui.
                setTimeout(() => setEcran('rouvrir'), 400)
              }}>Mettre à jour sur Google Play</a>
              <p style={{ margin: '14px 0 0', fontSize: 13, lineHeight: 1.3, color: DOUX }}>
                ou ouvrez{' '}
                <a href={versNavigateur} target="_blank" rel="noopener" style={{ color: VERT_BOUTON, fontWeight: 700, textDecoration: 'underline', textUnderlineOffset: 2 }}>{DOMAINE}</a>
                {' '}dans votre navigateur
              </p>
            </>
          ) : ecran === 'rouvrir' ? (
            <>
              <p style={texte}>
                Mise à jour installée&nbsp;? Il reste à relancer l&apos;app.
              </p>
              <Etapes etapes={[
                <>Fermez l&apos;app&nbsp;: <strong>balayez-la</strong> dans les applis récentes</>,
                <>Rouvrez <strong>La Place</strong></>,
              ]} />
              <p style={{ margin: 0, fontSize: 13, lineHeight: 1.4, color: DOUX }}>
                Pas encore mis à jour&nbsp;?{' '}
                <a href={versPlay} style={{ color: VERT_BOUTON, fontWeight: 700, textDecoration: 'underline', textUnderlineOffset: 2 }}>Ouvrir Google Play</a>
              </p>
            </>
          ) : (
            <>
              <p style={texte}>
                Nouvelle adresse&nbsp;: {domaine}. Votre icône pointe encore vers l&apos;ancienne&nbsp;: remplacez-la en 4 gestes.
              </p>
              <Etapes etapes={[
                <>Ouvrez <strong>{DOMAINE}</strong> dans Safari</>,
                <>Touchez le bouton <strong>Partager</strong></>,
                <>Choisissez <strong>« Sur l&apos;écran d&apos;accueil »</strong></>,
                <>Supprimez l&apos;ancienne icône</>,
              ]} />
              <button onClick={() => setEcran(null)} style={{ ...bouton, border: 0, width: '100%', cursor: 'pointer' }}>
                J&apos;ai compris
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function Etapes({ etapes }: { etapes: React.ReactNode[] }) {
  return (
    <ol style={{ listStyle: 'none', margin: '24px 0', padding: 0, display: 'flex', flexDirection: 'column', gap: 10, textAlign: 'left' }}>
      {etapes.map((contenu, i) => (
        <li key={i} style={{
          display: 'flex', alignItems: 'center', gap: 11, background: '#fff', borderRadius: 16,
          padding: '12px 13px', minHeight: 52, boxSizing: 'border-box',
          boxShadow: '0 2px 10px rgba(120,90,50,0.06)', fontSize: 14.5, lineHeight: 1.3, color: ENCRE,
        }}>
          <span aria-hidden="true" style={{
            flex: '0 0 28px', width: 28, height: 28, borderRadius: '50%', background: '#E8F2EB', color: VERT,
            display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 14,
          }}>{i + 1}</span>
          <span>{contenu}</span>
        </li>
      ))}
    </ol>
  )
}

/** Fanions orange, vert, jaune sur une ficelle courbe (Bézier quadratique). */
function Guirlande() {
  // Dessinée à la largeur réelle de l'écran : fanions de taille fixe, leur
  // nombre suit la largeur (11 sur un téléphone de 375 px).
  const [L, setL] = useState(375)
  useEffect(() => {
    const mesurer = () => setL(window.innerWidth)
    mesurer()
    window.addEventListener('resize', mesurer)
    return () => window.removeEventListener('resize', mesurer)
  }, [])
  const y0 = 28, yC = 78, larg = 19, haut = 17, n = Math.max(5, Math.round(L / 34))
  const fanions = Array.from({ length: n }, (_, i) => {
    const t = (i + 0.5) / n
    const x = 2 * (1 - t) * t * (L / 2) + t * t * L
    const y = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * yC + t * t * y0
    const angle = Math.atan2(2 * (1 - t) * (yC - y0) + 2 * t * (y0 - yC), L) * 180 / Math.PI
    return { x, y, angle, couleur: [ORANGE, VERT_BOUTON, JAUNE][i % 3] }
  })
  return (
    <svg viewBox={`0 0 ${L} 70`} width={L} height={70} aria-hidden="true"
      style={{ position: 'absolute', top: 'env(safe-area-inset-top)', left: 0, display: 'block', pointerEvents: 'none' }}>
      <path d={`M0 ${y0} Q${L / 2} ${yC} ${L} ${y0}`} fill="none" stroke="#D8C3A0" strokeWidth={1.5} />
      {fanions.map((f, i) => (
        <polygon key={i} points={`${-larg / 2},0 ${larg / 2},0 0,${haut}`} fill={f.couleur}
          transform={`translate(${f.x.toFixed(1)} ${f.y.toFixed(1)}) rotate(${f.angle.toFixed(1)})`} />
      ))}
    </svg>
  )
}

const texte: React.CSSProperties = { margin: 0, fontSize: 15, lineHeight: 1.55, color: '#4A3F35' }

const bouton: React.CSSProperties = {
  display: 'block', textAlign: 'center', background: VERT_BOUTON, color: '#fff', fontWeight: 800, fontSize: 17,
  padding: '16px', borderRadius: 999, textDecoration: 'none', fontFamily: 'var(--font-display), inherit',
  boxShadow: '0 10px 22px rgba(58,121,85,0.25)', boxSizing: 'border-box',
}
