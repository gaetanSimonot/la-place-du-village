'use client'
import { useEffect, useState, type CSSProperties } from 'react'
import { lireConfigsClient } from '@/lib/configClient'

/**
 * LE LOGO DU SITE — celui des barres du haut (accueil, Village, bons plans,
 * agenda public, version ordinateur). Réglé dans /admin/hub-carousel, clé
 * globale `logo_site` (une URL d'image ; vide = logo par défaut).
 *
 * Même mécanique que le thème saisonnier : une lecture de la base par
 * lancement, le dernier logo connu gardé sur le téléphone pour ne pas
 * afficher l'ancien à chaque ouverture, et un événement pour que l'admin
 * voie son changement tout de suite.
 */
export const CLE_LOGO = 'logo_site'
export const LOGO_DEFAUT = '/logo-la-place-v3.png'

const CLE_CACHE = 'pdv-logo-site'
const EVT = 'lpv:logo-site'

function propre(v: string | null | undefined): string {
  const s = (v ?? '').trim()
  return s.startsWith('https://') || s.startsWith('/') ? s : LOGO_DEFAUT
}

function lireCache(): string {
  try { return propre(localStorage.getItem(CLE_CACHE)) } catch { return LOGO_DEFAUT }
}

function garderCache(url: string): void {
  try { localStorage.setItem(CLE_CACHE, url) } catch { /* stockage indisponible */ }
}

let lecture: Promise<string> | null = null
function lireLogo(): Promise<string> {
  if (!lecture) {
    lecture = lireConfigsClient([CLE_LOGO], null, true)
      .then(c => propre(c[CLE_LOGO]))
      .catch(() => lireCache())
  }
  return lecture
}

/** L'admin vient de changer le logo (ou de revenir au défaut avec ''). */
export function appliquerLogo(url: string): void {
  const u = propre(url)
  garderCache(u)
  lecture = Promise.resolve(u)
  window.dispatchEvent(new CustomEvent<string>(EVT, { detail: u }))
}

/** L'URL du logo : le défaut au premier rendu, puis le cache, puis la base. */
export function useLogoSite(): string {
  const [url, setUrl] = useState(LOGO_DEFAUT)
  useEffect(() => {
    let vivant = true
    setUrl(lireCache())
    lireLogo().then(u => { garderCache(u); if (vivant) setUrl(u) })
    const surChangement = (e: Event) => setUrl((e as CustomEvent<string>).detail)
    window.addEventListener(EVT, surChangement)
    return () => { vivant = false; window.removeEventListener(EVT, surChangement) }
  }, [])
  return url
}

export default function LogoSite({ style, className }: { style?: CSSProperties; className?: string }) {
  const src = useLogoSite()
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="La Place" className={className} style={style} />
}
