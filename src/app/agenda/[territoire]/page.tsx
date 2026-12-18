import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import PageAgendaPublic, { TitreEnCouleur } from '@/components/PageAgendaPublic'
import NoelVitrine, { NoelBandeau } from '@/components/NoelVitrine'
import { evenementsDuTerritoire, evenementsDeNoel, filtrerListe, filtresDeLaListe, filtresDemandes, lienFiltre, navTerritoire, suiteDuResume, titreTerritoire, dansLeTerritoire, territoirePublic, PAR_PAGE } from '@/lib/agendaPublic'
import { territoireParSlug } from '@/lib/territoires'
import { RANGEES_AGENDA, vitrineDe, vitrineUtile } from '@/lib/vitrineAgenda'
import { SITE } from '@/lib/seo'

/** Toujours lue fraîche : à jour à chaque ouverture (choix du 27/11). */
export const revalidate = 0

type Props = {
  params: Promise<{ territoire: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { territoire: slug } = await params
  const t = await territoireParSlug(slug)
  if (!t || !t.actif || !territoirePublic(t)) return { title: 'La Place', robots: { index: false } }
  const n = (await evenementsDuTerritoire(t.slug)).length
  return {
    title: `${titreTerritoire(t)} Agenda, concerts, marchés, sorties — La Place`,
    description: `${n} rendez-vous à venir ${dansLeTerritoire(t)} : concerts, théâtre, marchés, ateliers, fêtes, commune par commune.`,
    alternates: { canonical: `${SITE}/agenda/${t.slug}` },
  }
}

/**
 * /agenda/<territoire>[?type=concerts&commune=ganges] — le sommet des pages
 * d'entrée : « Que faire dans les Cévennes ? ». Mise en page de Noël (depuis
 * le 17/12) : bandeau des chiffres, immanquables, une rangée par catégorie,
 * puis « Tout le programme » filtrable par type et par commune sans quitter
 * la page. Les filtres ne changent que le programme. En bas, les pages des
 * communes et des types (pour Google), Noël et le week-end.
 */
export default async function AgendaTerritoire({ params, searchParams }: Props) {
  const { territoire: slug } = await params
  const t = await territoireParSlug(slug)
  if (!t || !t.actif || !territoirePublic(t)) notFound()
  const demande = filtresDemandes(await searchParams)
  if (demande.typeInconnu) notFound()
  const [tous, nav, noel] = await Promise.all([evenementsDuTerritoire(t.slug), navTerritoire(t, null), evenementsDeNoel(t.slug)])
  const base = `/agenda/${t.slug}`
  let f = filtresDeLaListe(tous, demande.type, demande.commune, lienFiltre(base))
  // Une commune sans rendez-vous (ou mal écrite) : ignorée, plutôt qu'une liste vide.
  let commune = demande.commune
  if (commune && !f.communeNom) { commune = null; f = filtresDeLaListe(tous, demande.type, null, lienFiltre(base)) }
  const { type } = demande
  const liste = filtrerListe(tous, type?.cat, commune)
  const v = vitrineDe(tous, { rangees: RANGEES_AGENDA, hrefCarte: cat => `/?mode=agenda&cat=${cat}` })
  const avecVitrine = vitrineUtile(v)
  const ou = dansLeTerritoire(t)
  const filtre = !!type || !!commune
  const n = liste.length
  return (
    <PageAgendaPublic
      titre={[titreTerritoire(t), type?.nom, f.communeNom].filter(Boolean).join(' · ')}
      titreH1={<TitreEnCouleur texte={titreTerritoire(t)} nom={t.nom} />}
      resume={{ n: tous.length, suite: suiteDuResume(tous.length, f.onglets.map(o => ({ ...o, actif: false }))) }}
      ordinateur
      heros={avecVitrine ? <NoelBandeau chiffres={v.chiffres} hrefCarte="/?mode=agenda" titre={titreTerritoire(t)} /> : undefined}
      chapo={`Concerts, marchés, fêtes, ateliers… tout ce qui se passe ${ou}, commune par commune.`}
      vitrine={avecVitrine ? <NoelVitrine immanquables={v.immanquables} rangees={v.rangees} accroche="Notre sélection du moment" /> : undefined}
      programme={{ titre: 'Tout le programme', sousTitre: `${n} événement${n > 1 ? 's' : ''}${filtre ? [type ? ` · ${type.nom.toLowerCase()}` : '', f.communeNom ? ` · ${f.communeNom}` : ''].join('') : ''}, du plus proche au plus lointain` }}
      garderDefilement
      evenements={liste.slice(0, PAR_PAGE)}
      total={n}
      source={{ niveau: 'territoire', slug: t.slug, ...(type ? { type: type.slug } : {}), ...(commune ? { commune } : {}) }}
      vide="Rien d’annoncé pour l’instant. La carte montre tout ce qui vient."
      ariane={nav.ariane}
      onglets={f.onglets}
      filtreCommune={{ communes: f.communes, actuelle: commune && f.communeNom ? { slug: commune, nom: f.communeNom } : null, toutes: f.toutesCommunes }}
      liens={[
        ...nav.liens,
        // Les pages de chaque type (« Concerts dans les Cévennes ») : les
        // pastilles filtrent sur place, ces liens-ci gardent les pages connues de Google.
        { titre: 'Par type', liens: nav.onglets.filter(o => o.cat).map(o => ({ href: o.href, label: o.label, n: o.n })) },
        { titre: 'Et aussi', liens: [
          ...(noel.length >= 3 ? [{ href: `/agenda/${t.slug}/noel`, label: `Que faire à Noël ${ou} ?`, n: noel.length }] : []),
          { href: `/ce-week-end/${t.slug}`, label: `Tout le week-end ${ou}` },
        ] },
      ]}
    />
  )
}
