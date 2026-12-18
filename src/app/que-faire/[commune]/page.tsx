import { cache } from 'react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import PageAgendaPublic, { TitreEnCouleur } from '@/components/PageAgendaPublic'
import NoelVitrine, { NoelBandeau } from '@/components/NoelVitrine'
import { choixDeCommune, communeDePage, aLaCommune, filtrerListe, filtresDeLaListe, filtresDemandes, lienFiltre, navCommune, suiteDuResume, PAR_PAGE } from '@/lib/agendaPublic'
import { RANGEES_AGENDA, vitrineDe, vitrineUtile } from '@/lib/vitrineAgenda'
import { SITE } from '@/lib/seo'

/** Toujours lue fraîche : à jour à chaque ouverture (choix du 27/11). */
export const revalidate = 0

type Props = {
  params: Promise<{ commune: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

/**
 * La commune et ses rendez-vous à venir. Sous le seuil, elle garde sa page
 * (avec ce qui reste, ou « rien de prévu ») ; une adresse qui ne correspond
 * à aucune commune connue, ou une commune de Pau (pas encore ouvert), → 404.
 */
const lire = cache(communeDePage)

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { commune } = await params
  const c = await lire(commune)
  if (!c) return { title: 'La Place', robots: { index: false } }
  const titre = `Que faire ${aLaCommune(c.nom)} ?`
  return {
    title: `${titre} Agenda et sorties — La Place`,
    description: c.evenements.length
      ? `${c.evenements.length} rendez-vous à venir ${aLaCommune(c.nom)} : ${c.evenements.slice(0, 3).map(e => e.titre).join(', ')}…`
      : `L'agenda des sorties ${aLaCommune(c.nom)} et alentour, sur La Place.`,
    alternates: { canonical: `${SITE}/que-faire/${c.slug}` },
  }
}

/**
 * /que-faire/<commune> — page d'entrée depuis Google : les rendez-vous à
 * venir (trois mois) d'une commune. Les fiches événement y mènent. Sous le
 * seuil, la page reste (hors sitemap) : une commune qui y repasse ne laisse
 * pas un 404 à Google.
 */
export default async function QueFaire({ params, searchParams }: Props) {
  const { commune } = await params
  const c = await lire(commune)
  if (!c) notFound()
  const demande = filtresDemandes(await searchParams)
  if (demande.typeInconnu) notFound()
  const { type } = demande
  const [nav, choix] = await Promise.all([navCommune(c.slug, null), choixDeCommune(c.slug)])
  /*
   * Mise en page de Noël (depuis le 17/12) : vitrine, puis « Tout le
   * programme » filtrable par type SUR PLACE (?type=). Changer de commune
   * mène à la page de l'autre commune ; les pages par type (« Concerts à
   * Ganges ») restent, liées en bas pour Google.
   */
  const f = filtresDeLaListe(c.evenements, type, null, lienFiltre(`/que-faire/${c.slug}`))
  const liste = filtrerListe(c.evenements, type?.cat)
  const v = vitrineDe(c.evenements, { rangees: RANGEES_AGENDA, hrefCarte: cat => `/?mode=agenda&cat=${cat}` })
  const avecVitrine = vitrineUtile(v)
  const titre = `Que faire ${aLaCommune(c.nom)} ?`
  const n = liste.length
  return (
    <PageAgendaPublic
      titre={type ? `${titre} · ${type.nom}` : titre}
      titreH1={<TitreEnCouleur texte={titre} nom={c.nom} />}
      resume={{ n: c.evenements.length, suite: suiteDuResume(c.evenements.length, f.onglets.map(o => ({ ...o, actif: false }))) }}
      ordinateur
      heros={avecVitrine ? <NoelBandeau chiffres={v.chiffres} hrefCarte="/?mode=agenda" titre={titre} /> : undefined}
      chapo={c.evenements.length ? `Concerts, marchés, fêtes, ateliers… tout ce qui se passe ${aLaCommune(c.nom)}, du plus proche au plus lointain.` : undefined}
      vitrine={avecVitrine ? <NoelVitrine immanquables={v.immanquables} rangees={v.rangees} accroche="Notre sélection du moment" /> : undefined}
      programme={{ titre: 'Tout le programme', sousTitre: `${n} événement${n > 1 ? 's' : ''}${type ? ` · ${type.nom.toLowerCase()}` : ''}, du plus proche au plus lointain` }}
      garderDefilement
      evenements={liste.slice(0, PAR_PAGE)}
      total={n}
      source={{ niveau: 'commune', slug: c.slug, ...(type ? { type: type.slug } : {}) }}
      vide="Les rendez-vous des communes voisines sont juste en dessous, et tous sur la carte."
      ariane={nav.ariane}
      onglets={f.onglets}
      // Une autre commune, c'est une autre page : on repart du haut.
      filtreCommune={choix ? { communes: choix.communes, actuelle: { slug: c.slug, nom: c.nom }, toutes: choix.toutes, garderDefilement: false } : undefined}
      liens={[
        ...nav.liens,
        { titre: `Par type ${aLaCommune(c.nom)}`, liens: nav.onglets.filter(o => o.cat).map(o => ({ href: o.href, label: o.label, n: o.n })) },
      ]}
    />
  )
}
