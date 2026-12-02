'use client'
import { useCallback, useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { useSmartBack } from '@/hooks/useSmartBack'
import { InterceptModalProvider } from '@/contexts/InterceptModalContext'

/**
 * Shell pour les modales d'intercepting routes (fiche producteur / établissement
 * ouverte par-dessus la home en soft-nav).
 *
 * - Rendu en position absolute par-dessus children du layout (la home + carte
 *   restent montées dessous → la carte ne recharge pas).
 * - close via useSmartBack('/') : back() si historique interne, push('/') sinon
 *   → la modale se ferme proprement et l'app ne peut JAMAIS sortir, même sur
 *   un cas d'historique tordu.
 * - Escape key → close.
 * - Click sur le shell (pas le contenu) → close.
 * - GARDE pathname : Next garde le slot @modal "sticky" après un router.push
 *   ou router.replace (le rendu intercepté n'est pas démonté). On masque
 *   nous-mêmes le shell dès que le pathname ne matche plus le préfixe
 *   d'origine de la fiche → render null = enfants démontés = fiche disparaît
 *   au 1er clic. La BottomNavBar interne utilise router.replace pour
 *   échanger l'entrée fiche contre la destination, sans pile [..., fiche,
 *   destination] parasite.
 *
 * NB : ce composant n'est utilisé QUE par les intercepting routes du slot
 * @modal. La vraie route /producteur/[id] (refresh / lien direct) reste
 * plein écran via son layout normal et ne reçoit PAS le contexte.
 */
export default function InterceptModalShell({
  match,
  children,
}: {
  /** Préfixe du pathname intercepté (ex: "/producteur/"). Tant qu'il matche,
   *  le shell s'affiche ; dès qu'il ne matche plus, on render null. */
  match: string
  children: React.ReactNode
}) {
  const pathname = usePathname()
  const goBack = useSmartBack('/')

  const close = useCallback(() => {
    goBack()
  }, [goBack])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [close])

  // Garde : si l'URL n'est plus la fiche interceptée, le slot @modal est
  // resté sticky côté Next — on masque tout. Plus besoin de router.back()
  // pour cacher la modale après une nav.
  if (!pathname || !pathname.startsWith(match)) return null

  /* Ordinateur, fiches commerce et producteur (maquette « fiches-et-recherche-pc »
     §2) : une fenêtre de 1120 × 780 centrée sur la page assombrie, barre du haut
     (nouvel onglet · partager · fermer), fermeture au clic sur le fond. Les
     enveloppes `pcv-inter*` n'existent pas sur téléphone (display: contents) :
     le plein écran crème reste tel quel. La météo garde le plein écran. */
  const fenetre = match !== '/meteo'

  return (
    <div
      role="dialog"
      aria-modal="true"
      className={fenetre ? 'pcv-interFond' : undefined}
      onClick={e => { if (fenetre && e.target === e.currentTarget) close() }}
      style={{
        position: 'fixed',
        inset: 0,
        // z-index 400 = au-dessus de tous les overlays carte de page.tsx :
        //   1 carte · 19 ProBandeau · 25 vues plein écran · 200 boutons map
        //   (search/filtres/+) · 300/301 backdrop+menu publish · 50 nav bar
        // → 400 nous met devant tout, fiche complètement isolée.
        zIndex: 400,
        background: 'var(--creme, #FDFAF5)',
        overflowY: 'auto',
        // overscroll-behavior contain → swipe-back navigateur n'agit pas
        // sur la fiche elle-même, seulement sur l'historique
        overscrollBehavior: 'contain',
      }}
    >
      <div className={fenetre ? 'pcv-interBoite' : 'pcv-interRien'}>
        {fenetre && (
          <div className="pcv-only pcv-ficheFenBarre">
            <a href={pathname} target="_blank" rel="noopener noreferrer" className="pcv-evModalLien">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /><polyline points="15 3 21 3 21 9" /><line x1="10" y1="14" x2="21" y2="3" />
              </svg>
              Ouvrir dans un nouvel onglet
            </a>
            <span className="pcv-ficheFenR">
              <button type="button" className="pcv-ficheFenRond" aria-label="Partager"
                onClick={() => { const url = window.location.href; if (navigator.share) navigator.share({ url }).catch(() => {}); else navigator.clipboard.writeText(url).catch(() => {}) }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" /><polyline points="16 6 12 2 8 6" /><line x1="12" y1="2" x2="12" y2="15" />
                </svg>
              </button>
              <button type="button" className="pcv-ficheFenRond" onClick={close} aria-label="Fermer">
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
                  <line x1="6" y1="6" x2="18" y2="18" /><line x1="18" y1="6" x2="6" y2="18" />
                </svg>
              </button>
            </span>
          </div>
        )}
        <div className={fenetre ? 'pcv-interCorps' : 'pcv-interRien'}>
          <InterceptModalProvider close={close}>
            {children}
          </InterceptModalProvider>
        </div>
      </div>
    </div>
  )
}
