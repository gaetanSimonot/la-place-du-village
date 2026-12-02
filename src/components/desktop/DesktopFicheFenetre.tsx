'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import EvenementPageClient from '@/app/evenement/[id]/client'
import { idEvenementDe } from '@/lib/lienEvenement'
import { ecranBureau } from '@/lib/bureau'

/**
 * FICHE ÉVÉNEMENT EN FENÊTRE — version ordinateur (maquette
 * « fiches-et-recherche-pc », §2).
 *
 * Un événement ouvert depuis une liste, l'accueil, un rail… s'ouvre dans une
 * fenêtre de 1120 × 780 sur la page, sur 2 colonnes, au lieu de quitter la
 * page. L'adresse devient celle de la fiche (pour partager, rouvrir) ;
 * fermer — croix, Échap, clic sur le fond — revient en arrière.
 *
 * Mécanisme : un écouteur de clics, à la capture, sur les liens
 * `/evenement/…`, ordinateur seulement. Il passe avant le `<Link>` de Next,
 * qui voit le clic déjà annulé et ne navigue pas. Sur la carte (liste, fiche
 * en colonne), rien n'est intercepté : la carte ouvre ses fiches à gauche.
 * Le téléphone n'est pas concerné : il change de page comme avant.
 */

const DANS_LA_CARTE = '.pcv-sheetCol, .pcv-mapWrap, .pcv-ficheCol, .pcv-ficheFen'

export default function DesktopFicheFenetre() {
  const [fiche, setFiche] = useState<{ id: string; href: string } | null>(null)
  const poussee = useRef(false)
  const retourFocus = useRef<HTMLElement | null>(null)
  const boite = useRef<HTMLDivElement>(null)

  // Intercepter les liens vers une fiche événement.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      if (!ecranBureau()) return
      const a = e.target instanceof Element ? e.target.closest('a[href]') as HTMLAnchorElement | null : null
      if (!a || a.target === '_blank' || a.hasAttribute('download')) return
      if (a.closest(DANS_LA_CARTE)) return
      const url = new URL(a.href, window.location.href)
      if (url.origin !== window.location.origin) return
      const m = url.pathname.match(/^\/evenement\/([^/]+)\/?$/)
      if (!m) return
      e.preventDefault()
      e.stopPropagation()
      retourFocus.current = document.activeElement as HTMLElement | null
      const href = url.pathname + url.search
      window.history.pushState({ ...(window.history.state ?? {}), pdvFiche: href }, '', href)
      poussee.current = true
      setFiche({ id: idEvenementDe(m[1]), href })
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [])

  // Retour du navigateur : la fenêtre se referme.
  useEffect(() => {
    const onPop = () => { poussee.current = false; setFiche(null) }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const fermer = useCallback(() => {
    if (poussee.current) { poussee.current = false; window.history.back() }
    setFiche(null)
    retourFocus.current?.focus?.()
  }, [])

  // Échap ferme ; Tab reste dans la fenêtre ; la page ne défile pas derrière.
  useEffect(() => {
    if (!fiche) return
    const avant = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    boite.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { fermer(); return }
      if (e.key !== 'Tab' || !boite.current) return
      const f = Array.from(boite.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input, textarea, select, [tabindex]:not([tabindex="-1"])'))
        .filter(el => el.offsetParent !== null)
      if (!f.length) return
      const premier = f[0], dernier = f[f.length - 1]
      if (e.shiftKey && document.activeElement === premier) { e.preventDefault(); dernier.focus() }
      else if (!e.shiftKey && document.activeElement === dernier) { e.preventDefault(); premier.focus() }
    }
    window.addEventListener('keydown', onKey)
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = avant }
  }, [fiche, fermer])

  if (!fiche) return null

  const partager = () => {
    const url = window.location.origin + fiche.href
    if (navigator.share) navigator.share({ url }).catch(() => {})
    else navigator.clipboard.writeText(url).catch(() => {})
  }

  return (
    <div className="pcv-only pcv-ficheFenFond" onClick={fermer} role="presentation">
      <div ref={boite} tabIndex={-1} className="pcv-ficheFen" role="dialog" aria-modal="true" aria-label="Fiche de l’événement"
           onClick={e => e.stopPropagation()}>
        <div className="pcv-ficheFenBarre">
          <a href={fiche.href} target="_blank" rel="noopener noreferrer" className="pcv-evModalLien">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /><polyline points="15 3 21 3 21 9" /><line x1="10" y1="14" x2="21" y2="3" />
            </svg>
            Ouvrir dans un nouvel onglet
          </a>
          <span className="pcv-ficheFenR">
            <button type="button" className="pcv-ficheFenRond" onClick={partager} aria-label="Partager">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" /><polyline points="16 6 12 2 8 6" /><line x1="12" y1="2" x2="12" y2="15" />
              </svg>
            </button>
            <button type="button" className="pcv-ficheFenRond" onClick={fermer} aria-label="Fermer">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
                <line x1="6" y1="6" x2="18" y2="18" /><line x1="18" y1="6" x2="6" y2="18" />
              </svg>
            </button>
          </span>
        </div>
        <div className="pcv-ficheFenCorps">
          <EvenementPageClient key={fiche.id} id={fiche.id} />
        </div>
      </div>
    </div>
  )
}
