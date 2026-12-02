'use client'
import type { RefObject } from 'react'

/**
 * Les flèches ‹ › d'une rangée, à droite de son titre (version ordinateur).
 * Chacune fait défiler le rail d'une largeur. Masquées sous 1024 px
 * (`pcv-only`) : sur téléphone, les rangées se poussent au doigt.
 */
export default function FlechesRail({ rail }: { rail: RefObject<HTMLElement> }) {
  const defiler = (sens: number) => {
    const el = rail.current
    if (el) el.scrollBy({ left: sens * el.clientWidth, behavior: 'smooth' })
  }
  return (
    <span className="pcv-only pcv-fleches">
      <button type="button" className="pcv-fl" aria-label="Précédents" onClick={() => defiler(-1)}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><polyline points="15 18 9 12 15 6" /></svg>
      </button>
      <button type="button" className="pcv-fl" aria-label="Suivants" onClick={() => defiler(1)}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><polyline points="9 18 15 12 9 6" /></svg>
      </button>
    </span>
  )
}
