'use client'
import { useEffect, type RefObject } from 'react'

/**
 * LES TITRES DE SECTION S'ALLUMENT QUAND LEUR SECTION PASSE AU MILIEU.
 *
 * Sur téléphone, un titre de rubrique (« Au cinéma », « Nos rubriques »…) est
 * dans la police du grand titre « Aujourd'hui / près de chez vous » —
 * sans-serif très gras —, en noir. La section qui occupe le milieu de
 * l'écran se colore comme lui (début vert, dernier mot orange) et grossit de
 * 15 %. La page met ainsi l'accent sur ce qu'on regarde.
 *
 * UNE SEULE POLICE, UN SEUL TEXTE : on n'anime que la couleur et un
 * `transform: scale`. Un premier essai fondait un serif noir dans une
 * version sans-serif colorée : deux polices ne se fondent jamais proprement,
 * ça faisait une saute. Le grossissement est un transform : il ne pousse rien
 * autour. Styles : globals.css, `.lpv-titre` (téléphone seulement — sur
 * ordinateur, le titre garde son style d'origine).
 */
export default function TitreVivant({ texte, coupe }: {
  texte: string
  /** Nombre de mots en vert (« Que | faire ? ») ; sinon le dernier mot seul est orange. */
  coupe?: number
}) {
  const mots = texte.split(' ')
  const i = coupe && coupe < mots.length ? mots.slice(0, coupe).join(' ').length : texte.lastIndexOf(' ')
  const debut = i > 0 ? texte.slice(0, i) : ''
  const fin = i > 0 ? texte.slice(i + 1) : texte
  return (
    <span data-titre-vivant className="lpv-titre">
      {debut && <span className="lpv-titre-v1">{debut} </span>}
      <span className="lpv-titre-v2">{fin}</span>
    </span>
  )
}

/**
 * La ligne qui allume un titre, en fraction de la hauteur de l'écran depuis
 * le haut. Un peu SOUS le milieu : en descendant dans la page, le titre qui
 * monte s'allume avant d'atteindre le centre — à 50 % pile, il s'allumait
 * trop tard.
 */
const LIGNE_ACCENT = 0.65

/**
 * Désigne LE titre actif : celui de la section qui occupe le milieu de
 * l'écran — le dernier titre déjà passé au-dessus de la ligne LIGNE_ACCENT.
 * Tant qu'aucun ne l'a franchie (haut de page), aucun n'est actif : c'est le
 * grand titre du haut qui a l'accent.
 *
 * L'état s'écrit en attribut (`data-actif`) directement sur l'élément, au
 * défilement : aucun rendu React. Téléphone seulement, sauf `ordinateur` :
 * la page a aussi ses titres vivants sur ordinateur (styles : la classe
 * `lpv-titre-pc` sur un ancêtre, globals.css). Là, la règle de la maquette
 * PC : parmi les titres visibles (bas > 0, haut < 80 % de l'écran), celui
 * dont le haut est le plus proche de 38 % de la hauteur.
 */
export function useTitresVivants(ref: RefObject<HTMLElement>, { ordinateur = false }: { ordinateur?: boolean } = {}) {
  useEffect(() => {
    const racine = ref.current
    if (!racine) return
    const pc = window.matchMedia('(min-width: 1024px)').matches
    if (pc && !ordinateur) return
    const defileur = racine.closest('.pcv-panel') as HTMLElement | null
    const cible: HTMLElement | Window = defileur ?? window

    let raf = 0
    let actif: Element | null = null
    const maj = () => {
      raf = 0
      const cadre = defileur ? defileur.getBoundingClientRect() : { top: 0, height: window.innerHeight }
      const titres = Array.from(racine.querySelectorAll('[data-titre-vivant]'))
      let choisi: Element | null = null
      if (pc) {
        const vise = cadre.top + cadre.height * 0.38
        let ecart = Infinity
        for (const t of titres) {
          const r = t.getBoundingClientRect()
          if (r.bottom <= cadre.top || r.top >= cadre.top + cadre.height * 0.8) continue
          const d = Math.abs(r.top - vise)
          if (d < ecart) { ecart = d; choisi = t }
        }
      } else {
        const milieu = cadre.top + cadre.height * LIGNE_ACCENT
        for (const t of titres) {
          if (t.getBoundingClientRect().top < milieu) choisi = t
        }
      }
      if (choisi !== actif) {
        actif?.removeAttribute('data-actif')
        choisi?.setAttribute('data-actif', '')
        actif = choisi
      }
    }
    const surDefile = () => { if (!raf) raf = requestAnimationFrame(maj) }

    cible.addEventListener('scroll', surDefile, { passive: true })
    window.addEventListener('resize', surDefile)
    // Le contenu arrive par morceaux (cinéma, théâtre, fil) et pousse les
    // titres vers le bas SANS défilement : sans cette écoute, un titre jugé
    // au-dessus du milieu au premier calcul restait allumé en haut de page.
    const ro = new ResizeObserver(surDefile)
    ro.observe(racine)
    maj()
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      cible.removeEventListener('scroll', surDefile)
      window.removeEventListener('resize', surDefile)
      actif?.removeAttribute('data-actif')
    }
  }, [ref, ordinateur])
}
