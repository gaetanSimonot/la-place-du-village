'use client'

import { useMemo, useRef, useState } from 'react'
import useSWR from 'swr'
import { lienEvenement } from '@/lib/lienEvenement'
import Link from 'next/link'
import { ETAB_TYPE_LIST } from '@/lib/etablissement-types'
import { CATEGORIES } from '@/lib/categories'
import type { Categorie } from '@/lib/types'
import { imageEvenement } from '@/lib/imageEvenement'
import ImageVignette from '@/components/ImageVignette'
import { choisirTuilesDuJour } from '@/lib/hubTodayPicker'
import { useTerritoire } from '@/components/TerritoireProvider'
import { useZonePerso } from '@/hooks/useZonePerso'
import { useHerosVillage } from '@/hooks/useHerosVillage'
import { lienHeros } from '@/lib/villageHero'
import { texteBrut } from '@/components/TexteRiche'
import TitreVivant from '@/components/village/TitreVivant'
import FlechesRail from '@/components/desktop/FlechesRail'

/**
 * SECTIONS DE L'ACCUEIL — version ordinateur (maquette « accueil-pc-refonte »).
 *
 *   « Que faire ? »            les guides de sortie existants + par commune
 *   « À la une aujourd'hui »   3 événements + les bons plans en cours
 *   « L'agenda de la semaine » filtres, 3 événements + la tuile du total
 *   « Partenaires à la une »   un rail de 6, flèches ‹ ›
 *
 * Elles se rangent parmi les rubriques du Village (cinéma, théâtre,
 * annonces, fil) par `order` (desktop-village2.css, `.pcv-vq`) : leur
 * enveloppe n'existe pas pour la mise en page.
 *
 * Masquées en dessous de 1024 px : le mobile garde ses propres sections.
 */

interface Evenement {
  id: string
  titre: string
  date_debut?: string | null
  heure?: string | null
  categorie?: string | null
  /* Le repli par catégorie a besoin des DEUX : un « concert au marché » doit
     garder le traitement d'un concert. */
  categories?: string[] | null
  image_url?: string | null
  /* Le cadrage choisi à la main dans l'admin. */
  image_position?: string | null
  lieux?: { nom?: string | null; commune?: string | null } | null
}

interface Etablissement {
  id: string
  nom: string
  commune?: string | null
  type?: string | null
  photos?: string[] | null
  description_courte?: string | null
  is_featured?: boolean | null
  plan?: string | null
}

interface Promo {
  id: string
  title?: string | null
  display_image_url?: string | null
  image_url?: string | null
  etablissement?: { nom?: string | null } | null
}

interface HubPayload {
  todayEvents?: Evenement[]
  todayTotal?: number
  promos?: Promo[]
}

interface Guide {
  cle: 'week-end' | 'noel' | 'territoire'
  href: string
  titre: string
  n: number
  sousTitre: string
  image: string | null
  imagePosition: string | null
}

interface Compteurs {
  evenementsJour?: number
  promosActives?: number
  etablissements?: number
  journal?: number
}

const lire = (u: string) => fetch(u).then(r => (r.ok ? r.json() : null)).catch(() => null)
const SWR_OPTS = { revalidateOnFocus: false }

/**
 * /api/hub, avec la zone personnelle comme sur mobile (sinon les tuiles
 * « Aujourd'hui » montraient un événement que l'agenda refusait le même
 * jour) et le territoire regardé. Une seule lecture, partagée avec le héros.
 */
export function useHubAccueil(): HubPayload | null {
  const { territoire } = useTerritoire()
  const slug = territoire?.slug ?? null
  const { pret, zone } = useZonePerso()
  const p = new URLSearchParams()
  if (zone) { p.set('zlat', String(zone.lat)); p.set('zlng', String(zone.lng)); p.set('zr', String(zone.rayon)) }
  if (slug) p.set('territoire', slug)
  const q = p.toString()
  const { data } = useSWR<HubPayload | null>(pret ? `/api/hub${q ? `?${q}` : ''}` : null, lire, SWR_OPTS)
  return data ?? null
}

/** Les compteurs des portes — une seule lecture, partagée avec le héros. */
export function useCompteursVillage(): Compteurs {
  const { territoire, pret } = useTerritoire()
  const q = territoire?.slug ? `?territoire=${encodeURIComponent(territoire.slug)}` : ''
  const { data } = useSWR<Compteurs | null>(pret ? `/api/village/counts${q}` : null, lire, SWR_OPTS)
  return data ?? {}
}

const PinIcon = () => (
  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor"
       strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" style={{ flex: 'none' }} aria-hidden>
    <path d="M12 22s-7-7.5-7-12a7 7 0 0 1 14 0c0 4.5-7 12-7 12z" /><circle cx="12" cy="10" r="2.5" />
  </svg>
)

const Fleche = ({ taille = 13 }: { taille?: number }) => (
  <svg width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor"
       strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <line x1="5" y1="12" x2="19" y2="12" /><polyline points="13 6 19 12 13 18" />
  </svg>
)

/** La coquille d'accueil reste montée derrière une navigation douce : on la prévient. */
const changerVue = (v?: string) => { if (v) window.dispatchEvent(new CustomEvent('pdv-vue', { detail: v })) }

/** En-tête de section : titre vivant, sous-titre, lien et flèches à droite. */
function Entete({ titre, coupe, sous, lien, droite }: {
  titre: string
  coupe?: number
  sous?: string
  lien?: { href: string; label: string; vue?: string }
  droite?: React.ReactNode
}) {
  return (
    <div className="pcv-vqSh">
      <div>
        <h2><TitreVivant texte={titre} coupe={coupe} /></h2>
        {sous && <p>{sous}</p>}
      </div>
      {(lien || droite) && (
        <div className="pcv-vqShR">
          {lien && (
            <Link className="pcv-vqAll" href={lien.href} onClick={() => changerVue(lien.vue)}>
              {lien.label} <Fleche />
            </Link>
          )}
          {droite}
        </div>
      )}
    </div>
  )
}

/** Tuile d'événement — gabarit `.vq-ev` de la maquette. */
function TuileEvenement({ ev }: { ev: Evenement }) {
  const lieu = ev.lieux?.commune ?? ev.lieux?.nom ?? null
  const image = imageEvenement(ev)
  const cat = ev.categorie ? CATEGORIES[ev.categorie as Categorie] : null
  return (
    <Link href={lienEvenement(ev)} className="pcv-vqEv">
      <span className="im">
        {/* imageEvenement() : sans affiche, le motif de sa catégorie. */}
        {image && (
          <ImageVignette src={image} alt="" loading="lazy"
            style={{ objectPosition: ev.image_url ? (ev.image_position ?? '50% 50%') : '50% 50%' }} />
        )}
        {ev.heure && <span className="hb">{ev.heure.slice(0, 5)}</span>}
      </span>
      <span className="b">
        {ev.categorie && <span className="k" style={{ color: cat?.color }}>{cat?.label ?? ev.categorie}</span>}
        <b>{ev.titre}</b>
        {ev.lieux?.nom && <span className="ss">{ev.lieux.nom}</span>}
        <span className="lo"><PinIcon />{lieu ?? 'Autour de Ganges'}</span>
      </span>
    </Link>
  )
}

/* Les guides : leur étiquette et sa couleur. */
const ETIQUETTE: Record<Guide['cle'], { label: string; fond: string }> = {
  'week-end':  { label: 'Ce week-end', fond: '#2D5A3D' },
  noel:        { label: 'À Noël', fond: '#C4622D' },
  territoire:  { label: 'Toute la saison', fond: '#26328C' },
}

export default function DesktopVillageSections() {
  const { territoire } = useTerritoire()
  const slugTerr = territoire?.slug ?? null
  const qTerr = slugTerr ? `territoire=${encodeURIComponent(slugTerr)}` : ''
  const [catActive, setCatActive] = useState<string | null>(null)
  const railPartenaires = useRef<HTMLDivElement>(null)

  const hub = useHubAccueil()
  const compteurs = useCompteursVillage()
  const { data: agenda } = useSWR<{ evenements?: Evenement[] } | null>(`/api/agenda?quand=cette_semaine${qTerr ? `&${qTerr}` : ''}`, lire, SWR_OPTS)
  const { data: annuaire } = useSWR<{ etablissements?: Etablissement[] } | null>('/api/annuaire', lire, SWR_OPTS)
  const { data: guidesData } = useSWR<{ guides: Guide[]; communes: { href: string; label: string; n?: number }[] } | null>(
    slugTerr ? `/api/village/guides?${qTerr}` : null, lire, SWR_OPTS)
  const { heros } = useHerosVillage()

  const aujourdhui = hub?.todayEvents ?? []
  const promos = (hub?.promos ?? []).slice(0, 3)
  const semaine = useMemo(() => agenda?.evenements ?? [], [agenda])
  const guides = guidesData?.guides ?? []
  const communes = guidesData?.communes ?? []

  // Noël : l'image de la fiche héros « Noël » quand elle existe.
  const imageHerosNoel = heros.find(h => h.image && lienHeros(h).includes('/noel'))?.image ?? null

  /** Catégories réellement présentes dans les événements de la semaine. */
  const categories = useMemo(() => {
    const vues = new Set<string>()
    semaine.forEach(e => { if (e.categorie) vues.add(e.categorie) })
    return Array.from(vues).slice(0, 6)
  }, [semaine])

  /**
   * Les trois tuiles de « L'agenda de la semaine ». Sous « Tout »,
   * `choisirTuilesDuJour` : un marché au plus, jamais deux fois la même
   * catégorie (pris dans l'ordre, les marchés du matin raflaient tout).
   */
  const semaineFiltree = useMemo(
    () => (catActive
      ? semaine.filter(e => e.categorie === catActive).slice(0, 3)
      : choisirTuilesDuJour(semaine, new Map(), 3)),
    [semaine, catActive],
  )

  /**
   * La vitrine de ceux qui soutiennent le village : plan Partenaire Local, ou
   * mis à la une depuis l'admin. Photo indispensable.
   */
  const partenaires = useMemo(
    () => (annuaire?.etablissements ?? []).filter(e =>
      (e.photos?.length ?? 0) > 0
      && (e.is_featured || e.plan === 'pro' || e.plan === 'max'),
    ),
    [annuaire],
  )

  return (
    <div className="pcv-only pcv-vqSecs">

      {/* ── Que faire ? ─────────────────────────────────────────────── */}
      {guides.length > 0 && (
        <section className="pcv-vqSec pcv-o-quefaire">
          <Entete titre="Que faire ?" coupe={1} sous="Les guides de sortie, mis à jour chaque jour" />
          <div className="pcv-vqGuides">
            {guides.map(g => {
              const image = g.cle === 'noel' ? (imageHerosNoel ?? g.image) : g.image
              return (
                <Link key={g.cle} href={g.href} className="pcv-vqGuide">
                  {image && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={image} alt="" loading="lazy"
                      style={{ objectPosition: image === g.image ? (g.imagePosition ?? '50% 50%') : '50% 50%' }} />
                  )}
                  <span className="in">
                    <span className="tag" style={{ background: ETIQUETTE[g.cle].fond }}>{ETIQUETTE[g.cle].label}</span>
                    <b>{g.titre}</b>
                    <span className="m"><strong>{g.n} événement{g.n > 1 ? 's' : ''}</strong>{g.sousTitre ? ` · ${g.sousTitre}` : ''}</span>
                  </span>
                  <span className="go" aria-hidden><Fleche taille={16} /></span>
                </Link>
              )
            })}
          </div>
          {communes.length > 0 && (
            <div className="pcv-vqPar">
              <span className="lbl">Par commune</span>
              <div className="pcv-vqChips">
                {communes.map(c => (
                  <Link key={c.href} href={c.href}>{c.label}{c.n != null && <span>{c.n}</span>}</Link>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* ── À la une aujourd'hui ───────────────────────────────────── */}
      {(aujourdhui.length > 0 || promos.length > 0) && (
        <section className="pcv-vqSec pcv-o-une">
          <Entete
            titre="À la une aujourd’hui"
            sous="Ce qui se passe dans la vallée d’ici ce soir"
            lien={{ href: '/?mode=agenda', label: 'Voir tout l’agenda', vue: 'carte' }}
          />
          <div className="pcv-vqG4">
            {aujourdhui.slice(0, 3).map(e => <TuileEvenement key={e.id} ev={e} />)}
            {promos.length > 0 && (
              <aside className="pcv-vqBox">
                <div className="pcv-vqBoxH">
                  <b>Bons plans en cours</b>
                  <Link href="/promotions">Voir tous <Fleche taille={12} /></Link>
                </div>
                {promos.map(p => (
                  <Link key={p.id} href="/promotions" className="pcv-vqLi">
                    <span className="th">
                      {(p.display_image_url ?? p.image_url) && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={(p.display_image_url ?? p.image_url)!} alt="" loading="lazy" />
                      )}
                    </span>
                    <span className="t"><b>{p.title ?? 'Bon plan'}</b>{p.etablissement?.nom && <span>{p.etablissement.nom}</span>}</span>
                  </Link>
                ))}
                {typeof compteurs.promosActives === 'number' && (
                  <Link href="/promotions" className="pcv-vqBoxF">
                    {compteurs.promosActives} en cours chez les commerçants <Fleche taille={12} />
                  </Link>
                )}
              </aside>
            )}
          </div>
        </section>
      )}

      {/* ── L'agenda de la semaine ─────────────────────────────────── */}
      {semaine.length > 0 && (
        <section className="pcv-vqSec pcv-o-semaine">
          <Entete
            titre="L’agenda de la semaine"
            coupe={1}
            sous={`${semaine.length} rendez-vous d’ici dimanche`}
            lien={{ href: '/?mode=agenda', label: 'Tout l’agenda', vue: 'carte' }}
          />
          {categories.length > 1 && (
            <div className="pcv-vqPills">
              <button type="button" className={`pcv-vqPill${catActive === null ? ' on' : ''}`}
                      aria-pressed={catActive === null} onClick={() => setCatActive(null)}>Tout</button>
              {categories.map(c => (
                <button key={c} type="button"
                        className={`pcv-vqPill${catActive === c ? ' on' : ''}`}
                        aria-pressed={catActive === c}
                        onClick={() => setCatActive(catActive === c ? null : c)}>
                  {/* Le libellé, pas la valeur brute (« sante_bien_etre »). */}
                  {CATEGORIES[c as Categorie]?.label ?? c}
                </button>
              ))}
            </div>
          )}
          <div className="pcv-vqG4">
            {semaineFiltree.map(e => <TuileEvenement key={e.id} ev={e} />)}
            <Link href="/?mode=agenda" className="pcv-vqBig" onClick={() => changerVue('carte')}>
              <span className="n">{semaine.length}</span>
              <span className="l">rendez-vous d’ici dimanche</span>
              <span className="cta">Tout l’agenda <Fleche /></span>
            </Link>
          </div>
        </section>
      )}

      {/* ── Partenaires à la une ───────────────────────────────────── */}
      {partenaires.length > 0 && (
        <section className="pcv-vqSec pcv-o-partenaires">
          <Entete
            titre="Partenaires à la une"
            coupe={1}
            sous="Ils font vivre notre territoire"
            lien={{ href: '/?mode=annuaire', label: 'Voir tous les partenaires', vue: 'annuaire' }}
            droite={<FlechesRail rail={railPartenaires} />}
          />
          <div className="pcv-vqRail pcv-vqR6" ref={railPartenaires}>
            {partenaires.map(e => (
              <Link key={e.id} href={`/etablissement/${e.id}`} className="pcv-vqPa">
                <span className="im">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={e.photos![0]} alt="" loading="lazy" />
                </span>
                <span className="b">
                  <b>{e.nom}</b>
                  <span className="mt">
                    {ETAB_TYPE_LIST.find(t => t.id === e.type)?.label
                      ?? (e.description_courte ? texteBrut(e.description_courte).slice(0, 40) : '')}
                  </span>
                  {e.commune && <span className="cm"><PinIcon />{e.commune}</span>}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
