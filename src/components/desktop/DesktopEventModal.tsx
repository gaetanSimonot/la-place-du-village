'use client'

import { useEffect } from 'react'
import EvenementPageClient from '@/app/evenement/[id]/client'

/**
 * FICHE ÉVÉNEMENT SUR LA CARTE — version ordinateur.
 *
 * Sur mobile, ouvrir un événement change de page. Sur la carte de bureau,
 * quitter la carte ferait perdre le cadrage, les filtres et la position dans
 * la liste : la fiche s'ouvre donc SANS navigation, DANS LA COLONNE DE GAUCHE
 * (maquette « carte-pc ») — la carte reste visible à droite, le lieu y est
 * mis en évidence. « ← N événements » revient à la liste, intacte.
 *
 * C'est la MÊME fiche que la page complète (EvenementPageClient). Le lien
 * « nouvel onglet » mène à la vraie page, partageable.
 */

export default function DesktopEventModal({ id, onClose, href, retour }: {
  id: string
  onClose: () => void
  /** L'adresse de la fiche (avec le nom) ; `/evenement/<id>` sinon. */
  href?: string
  /** Le libellé du retour : « 415 événements ». */
  retour?: string
}) {
  // Échap ferme la fiche.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <aside className="pcv-only pcv-ficheCol" role="dialog" aria-label="Fiche de l’événement">
      <div className="pcv-ficheColBarre">
        <button type="button" onClick={onClose} className="pcv-ficheColRetour">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <line x1="19" y1="12" x2="5" y2="12" /><polyline points="12 19 5 12 12 5" />
          </svg>
          {retour ?? 'Retour à la liste'}
        </button>
        <a href={href ?? `/evenement/${id}`} target="_blank" rel="noopener noreferrer" className="pcv-evModalLien">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
            <polyline points="15 3 21 3 21 9" /><line x1="10" y1="14" x2="21" y2="3" />
          </svg>
          Ouvrir dans un nouvel onglet
        </a>
      </div>
      <div className="pcv-evModalCorps pcv-scroll">
        <EvenementPageClient id={id} />
      </div>
    </aside>
  )
}
