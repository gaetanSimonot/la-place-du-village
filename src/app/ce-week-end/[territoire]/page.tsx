import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import PageAgendaPublic, { TitreEnCouleur } from '@/components/PageAgendaPublic'
import NoelVitrine, { NoelBandeau } from '@/components/NoelVitrine'
import { evenementsDuWeekEnd, filtrerListe, filtresDeLaListe, filtresDemandes, lienFiltre, joursDuWeekEnd, dansLeTerritoire, titreTerritoire, territoirePublic, PAR_PAGE } from '@/lib/agendaPublic'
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
  const evts = await evenementsDuWeekEnd(t.slug)
  const titre = `Que faire ce week-end ${dansLeTerritoire(t)} ?`
  const exemples = evts.slice(0, 3).map(e => e.titre).join(', ')
  return {
    title: `${titre} — La Place`,
    description: evts.length
      ? `${evts.length} sortie${evts.length > 1 ? 's' : ''} ${joursDuWeekEnd()} : ${exemples}…`
      : `Les sorties du week-end ${dansLeTerritoire(t)} : concerts, marchés, fêtes, expositions.`,
    alternates: { canonical: `${SITE}/ce-week-end/${t.slug}` },
  }
}

/**
 * /ce-week-end/<territoire> — page d'entrée depuis Google. Aucun écran de
 * l'app n'y mène. Même sélection que le filtre « Ce week-end » de l'agenda.
 */
export default async function CeWeekEnd({ params, searchParams }: Props) {
  const { territoire: slug } = await params
  const t = await territoireParSlug(slug)
  if (!t || !t.actif || !territoirePublic(t)) notFound()
  const demande = filtresDemandes(await searchParams)
  if (demande.typeInconnu) notFound()
  const tous = await evenementsDuWeekEnd(t.slug)
  /*
   * Mise en page de Noël (depuis le 17/12) : vitrine du week-end, puis « Tout
   * le programme » filtrable par type et par commune sur place. « Les N → »
   * ouvre la carte sur la catégorie, date « Ce week-end ».
   */
  const base = `/ce-week-end/${t.slug}`
  let f = filtresDeLaListe(tous, demande.type, demande.commune, lienFiltre(base))
  let commune = demande.commune
  if (commune && !f.communeNom) { commune = null; f = filtresDeLaListe(tous, demande.type, null, lienFiltre(base)) }
  const { type } = demande
  const liste = filtrerListe(tous, type?.cat, commune)
  const v = vitrineDe(tous, { rangees: RANGEES_AGENDA, hrefCarte: cat => `/?mode=agenda&quand=ce_week_end&cat=${cat}` })
  const avecVitrine = vitrineUtile(v)
  const titre = `Que faire ce week-end ${dansLeTerritoire(t)} ?`
  const filtre = !!type || !!commune
  const n = liste.length
  return (
    <PageAgendaPublic
      titre={[titre, type?.nom, f.communeNom].filter(Boolean).join(' · ')}
      titreH1={<TitreEnCouleur texte={titre} nom={t.nom} />}
      resume={{ n: tous.length, suite: joursDuWeekEnd() }}
      ordinateur
      heros={avecVitrine ? <NoelBandeau chiffres={v.chiffres} hrefCarte="/?mode=agenda&quand=ce_week_end" titre={titre} /> : undefined}
      vitrine={avecVitrine ? <NoelVitrine immanquables={v.immanquables} rangees={v.rangees} accroche="Notre sélection du week-end" /> : undefined}
      programme={{ titre: 'Tout le programme', sousTitre: `${n} événement${n > 1 ? 's' : ''}${filtre ? [type ? ` · ${type.nom.toLowerCase()}` : '', f.communeNom ? ` · ${f.communeNom}` : ''].join('') : ''}, du plus proche au plus lointain` }}
      garderDefilement
      evenements={liste.slice(0, PAR_PAGE)}
      total={n}
      source={{ niveau: 'week-end', slug: t.slug, ...(type ? { type: type.slug } : {}), ...(commune ? { commune } : {}) }}
      vide="Rien d’annoncé pour ce week-end pour l’instant. La carte montre tout ce qui vient."
      ariane={[{ href: `/agenda/${t.slug}`, label: t.nom }]}
      onglets={f.onglets}
      filtreCommune={{ communes: f.communes, actuelle: commune && f.communeNom ? { slug: commune, nom: f.communeNom } : null, toutes: f.toutesCommunes }}
      liens={[{ titre: 'Plus loin', liens: [{ href: `/agenda/${t.slug}`, label: titreTerritoire(t) }] }]}
    />
  )
}
