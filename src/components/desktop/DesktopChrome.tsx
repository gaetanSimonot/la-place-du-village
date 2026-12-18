'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useAuth } from '@/hooks/useAuth'
import { useAuthModal } from '@/contexts/AuthModalContext'
import HubSearchModal from '@/components/HubSearchModal'
import useSWR from 'swr'
import RadioPastille from '@/components/RadioPastille'
import DesktopRecherche from '@/components/desktop/DesktopRecherche'
import { useAdminSession } from '@/hooks/useAdminSession'
import { sectionVisible } from '@/lib/visibilite'
import type { PayloadRadio } from '@/lib/radio'
import { useTerritoire } from '@/components/TerritoireProvider'
import LogoSite from '@/components/LogoSite'

/**
 * CHÂSSIS BUREAU — en-tête + bandeau de contexte.
 *
 * Monté pour tout le monde, mais `.pcv-only` le masque en dessous de 1024 px
 * (voir desktop.css). Aucun rendu conditionnel en JavaScript : c'est la
 * requête média qui décide, donc pas d'écart entre le rendu serveur et le
 * rendu client, et pas de clignotement au chargement.
 *
 * Sur mobile, la navigation reste la barre du bas ; celle-ci est masquée au
 * même point de rupture. Les deux ne coexistent jamais.
 */

/** Onglets principaux. Chaque adresse existe déjà — rien n'est inventé. */
const ONGLETS: { label: string; href: string; vue?: string; actif: (p: string, vue: string) => boolean }[] = [
  // ?tab=village existe déjà côté accueil (page.tsx) : il pose l'onglet
  // puis nettoie l'URL. Rien à inventer.
  //
  // `vue` est l'onglet réellement ouvert dans la coquille d'accueil, publié
  // sur <html data-vue>. On ne peut pas le lire dans l'URL : la
  // synchronisation y écrit toujours ?mode=agenda, même sur Le village.
  { label: 'Le village',  href: '/?tab=village', vue: 'village', actif: (p, vue) => p === '/' && vue === 'village' },
  { label: 'Carte',       href: '/?mode=agenda', vue: 'carte',   actif: (p, vue) => p === '/' && vue === 'carte' },
  { label: 'Bons plans',  href: '/promotions',            actif: p => p.startsWith('/promotions') },
  { label: 'Annonces',    href: '/annonces',              actif: p => p.startsWith('/annonces') },
  // Les salles du territoire. L'entrée est en dur : contrairement au bloc du
  // Village, elle ne consulte pas le réglage de visibilité du module — une
  // barre de navigation qui apparaît et disparaît selon un réglage serait
  // pire que le mal. La page, elle, dit d'elle-même quand rien n'est joué.
  { label: 'Cinémas',     href: '/cinema',                actif: p => p.startsWith('/cinema') },
  // La radio, elle, suit le réglage de visibilité du module (masqué →
  // absente, admins → admins seulement) : filtrée dans le rendu, avec la
  // même lecture que la pastille (/api/radio, `villageVisibilite`).
  { label: 'Radio',       href: '/radio',                 actif: p => p.startsWith('/radio') },
  // Le transport n'a pas d'adresse à lui : c'est un calque posé sur la carte,
  // piloté par l'état de la coquille d'accueil. Le lien y ramène, et
  // `changerVue` fait le reste — comme pour Le village et Carte.
  { label: 'Transport',   href: '/?mode=agenda', vue: 'transport', actif: (p, vue) => p === '/' && vue === 'transport' },
]

/** Le reste du village, replié — le menu du haut ne doit pas déborder. */
const PLUS: { label: string; href: string; vue?: string }[] = [
  { label: 'Commerces',        href: '/?mode=annuaire', vue: 'annuaire' },
  { label: 'Producteurs',      href: '/?mode=annuaire&ann=producteurs', vue: 'producteurs' },
  { label: 'Forum',            href: '/forum' },
  { label: 'Le journal',       href: '/journal' },
  { label: 'Covoiturage',      href: '/covoiturage' },
  // Pas d'annuaire des membres (/people) ici : ce n'est pas une rubrique du
  // village, et personne ne sait ce que le menu promet en le lisant.
]

/**
 * Sous un trait, en plus discret : le contact et les pages légales. Sur
 * mobile ils sont derrière le « i » (AppInfoModal) ; sur ordinateur le pied
 * de page les porte, mais il est absent de l'écran d'accueil (la carte).
 */
const PLUS_INFOS: { label: string; href: string }[] = [
  { label: 'Nous écrire',              href: '/support' },
  { label: 'Mentions légales',         href: '/mentions-legales' },
  { label: 'Confidentialité',          href: '/politique-confidentialite' },
  { label: 'Conditions d’utilisation', href: '/cgu' },
]

function IconeChevron({ ouvert }: { ouvert: boolean }) {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor"
         strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
         style={{ transition: 'transform .15s', transform: ouvert ? 'rotate(180deg)' : 'none' }}>
      <polyline points="6 9 12 15 18 9" />
    </svg>
  )
}

/** Zone d'affichage choisie par la personne, sinon le réglage par défaut. */
function useZone(): { nom: string; rayon: number } {
  // 45 km = l'étendue réelle du village couvert. La valeur ne sert que
  // d'affichage par défaut : dès qu'une personne fixe sa propre zone, c'est
  // la sienne qui s'affiche.
  const { territoire } = useTerritoire()
  const [zone, setZone] = useState({ nom: 'Ganges', rayon: 45 })
  useEffect(() => {
    /*
     * La zone personnelle n'a cours QUE dans le territoire ou elle a ete
     * reglee. Sans ce controle, l'en-tete annoncait « ganges et 200 km
     * autour » alors qu'on regardait Pau : le bandeau disait une ville, la
     * carte en montrait une autre.
     */
    try {
      const brut = localStorage.getItem('pdv-zone-user')
      const z = brut ? (JSON.parse(brut) as { nom?: string; rayon?: number; territoire?: string }) : null
      const sienne = z && (z.territoire ? z.territoire === territoire?.slug : !!territoire?.par_defaut)
      if (z && sienne) { setZone({ nom: z.nom?.trim() || 'Ganges', rayon: z.rayon ?? 45 }); return }
    } catch { /* zone par defaut */ }
    // Hors de son territoire : on annonce celui qu'on regarde.
    if (territoire) setZone({ nom: territoire.nom, rayon: 0 })
  }, [territoire])
  return zone
}

/** Onglet ouvert dans la coquille d'accueil, publié sur <html data-vue>. */
function useVue(): string {
  const [vue, setVue] = useState('')
  useEffect(() => {
    const lire = () => setVue(document.documentElement.dataset.vue ?? '')
    lire()
    const obs = new MutationObserver(lire)
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-vue'] })
    return () => obs.disconnect()
  }, [])
  return vue
}

/**
 * Le lien Radio se montre-t-il ? Même source que la pastille (RadioPastille) :
 * `/api/radio` — même clé SWR, donc une seule lecture — et la même règle
 * (`sectionVisible`). Tant que la réponse n'est pas là : masqué, comme la
 * pastille ; le défaut d'un module est `admin`, jamais `tous`.
 */
function useRadioVisible(): boolean {
  const { territoire, pret } = useTerritoire()
  const q = territoire?.slug ? `?territoire=${encodeURIComponent(territoire.slug)}` : ''
  const isAdmin = useAdminSession()
  const { data } = useSWR<PayloadRadio>(pret ? `/api/radio${q}` : null, (u: string) => fetch(u).then(r => r.json()), { revalidateOnFocus: false })
  return !!data && sectionVisible(data.villageVisibilite, isAdmin)
}

export default function DesktopChrome() {
  const pathname = usePathname() ?? '/'
  const searchParams = useSearchParams()
  const router = useRouter()
  const { user, profile } = useAuth()
  const { openAuthModal } = useAuthModal()
  const zone = useZone()
  const vue = useVue()
  const radioVisible = useRadioVisible()

  const [plusOuvert, setPlusOuvert] = useState(false)
  const [rechercheOuverte, setRechercheOuverte] = useState(false)
  const [requeteToutVoir, setRequeteToutVoir] = useState('')
  const plusRef = useRef<HTMLDivElement | null>(null)

  // Le menu se referme au clic ailleurs et sur Échap.
  useEffect(() => {
    if (!plusOuvert) return
    const clic = (e: MouseEvent) => {
      if (plusRef.current && !plusRef.current.contains(e.target as Node)) setPlusOuvert(false)
    }
    const touche = (e: KeyboardEvent) => { if (e.key === 'Escape') setPlusOuvert(false) }
    document.addEventListener('mousedown', clic)
    window.addEventListener('keydown', touche)
    return () => { document.removeEventListener('mousedown', clic); window.removeEventListener('keydown', touche) }
  }, [plusOuvert])

  // Toute navigation referme le menu.
  useEffect(() => { setPlusOuvert(false) }, [pathname, searchParams])

  const initiale = (profile?.display_name || user?.email || '·').trim().charAt(0).toUpperCase()

  /** Prévient la coquille d'accueil, restée montée derrière la navigation. */
  const changerVue = (v?: string) => {
    if (!v) return
    window.dispatchEvent(new CustomEvent('pdv-vue', { detail: v }))
  }

  const dateDuJour = new Date().toLocaleDateString('fr-FR', {
    weekday: 'long', day: 'numeric', month: 'long',
  })

  return (
    <>
      <header className="pcv-only pcv-hd">
        <div className="pcv-hdIn">
          <Link href="/" aria-label="La Place">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <LogoSite className="pcv-logo" />
          </Link>

          {/* La radio, a gauche de la navigation : sur ordinateur cette barre
              est la seule, elle couvre donc toutes les pages d'un coup. */}
          <div className="pcv-radioTop"><RadioPastille /></div>

          <nav className="pcv-nav">
            {ONGLETS.filter(o => o.href !== '/radio' || radioVisible).map(o => (
              <Link
                key={o.label}
                href={o.href}
                className={o.actif(pathname, vue) ? 'pcv-on' : undefined}
                onClick={() => changerVue(o.vue)}
              >
                {o.label}
              </Link>
            ))}

            <div className="pcv-plus" ref={plusRef} data-open={plusOuvert ? '1' : '0'}>
              <button
                type="button"
                className="pcv-plusB"
                aria-expanded={plusOuvert}
                aria-haspopup="menu"
                onClick={() => setPlusOuvert(o => !o)}
              >
                Plus <IconeChevron ouvert={plusOuvert} />
              </button>
              {plusOuvert && (
                <div className="pcv-plusM" role="menu">
                  {PLUS.map(l => (
                    <Link key={l.href} href={l.href} role="menuitem" onClick={() => changerVue(l.vue)}>{l.label}</Link>
                  ))}
                  <div className="pcv-plusSep" role="separator" />
                  {PLUS_INFOS.map(l => (
                    <Link key={l.href} href={l.href} role="menuitem" className="pcv-plusInfo">{l.label}</Link>
                  ))}
                </div>
              )}
            </div>
          </nav>

          <div className="pcv-hdR">
            {/* La recherche s'ouvre sous le champ, sans quitter la page ;
                « Voir tous les résultats » ouvre la page de résultats. */}
            <DesktopRecherche onToutVoir={q => { setRequeteToutVoir(q); setRechercheOuverte(true) }} />

            <Link href="/ajouter" className="pcv-btnP">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                   strokeWidth="2.6" strokeLinecap="round">
                <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
              </svg>
              <span>Publier</span>
            </Link>

            {user ? (
              <Link href="/profil" className="pcv-av" aria-label="Mon profil">
                {profile?.avatar_url
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={profile.avatar_url} alt="" />
                  : initiale}
              </Link>
            ) : (
              <button type="button" className="pcv-av" onClick={() => openAuthModal()} aria-label="Se connecter">
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                     strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" />
                </svg>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Bandeau de contexte — remplace l'en-tête de l'app mobile. */}
      <div className="pcv-only pcv-ctx">
        <div className="pcv-ctxIn">
          <span className="pcv-ctxLieu">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 22s-7-7.5-7-12a7 7 0 0 1 14 0c0 4.5-7 12-7 12z" /><circle cx="12" cy="10" r="2.5" />
            </svg>
            <b>{zone.nom}</b>{zone.rayon > 0 ? ` et ${zone.rayon} km autour` : ' et ses environs'}
          </span>
          <span style={{ textTransform: 'capitalize' }}>{dateDuJour}</span>
        </div>
      </div>

      {/* Recherche globale — le même écran que la loupe du mobile. */}
      <HubSearchModal
        open={rechercheOuverte}
        onClose={() => setRechercheOuverte(false)}
        requeteInitiale={requeteToutVoir}
        onViewAll={(kind, query) => {
          setRechercheOuverte(false)
          const q = encodeURIComponent(query)
          // Le texte cherché suit aussi vers l'agenda (il se perdait).
          if (kind === 'evenement')          router.push(`/?mode=agenda&q=${q}`)
          else if (kind === 'etablissement') router.push(`/?mode=annuaire&q=${q}`)
          else                               router.push(`/?mode=annuaire&ann=producteurs&q=${q}`)
        }}
      />
    </>
  )
}
