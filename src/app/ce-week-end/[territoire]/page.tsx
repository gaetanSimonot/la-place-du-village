import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import PageAgendaPublic from '@/components/PageAgendaPublic'
import { evenementsDuWeekEnd, joursDuWeekEnd, dansLeTerritoire, titreTerritoire, territoirePublic, PAR_PAGE } from '@/lib/agendaPublic'
import { territoireParSlug } from '@/lib/territoires'
import { SITE } from '@/lib/seo'

/** Toujours lue fraîche : à jour à chaque ouverture (choix du 27/11). */
export const revalidate = 0

type Props = { params: Promise<{ territoire: string }> }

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
export default async function CeWeekEnd({ params }: Props) {
  const { territoire: slug } = await params
  const t = await territoireParSlug(slug)
  if (!t || !t.actif || !territoirePublic(t)) notFound()
  const evts = await evenementsDuWeekEnd(t.slug)
  return (
    <PageAgendaPublic
      titre={`Que faire ce week-end ${dansLeTerritoire(t)} ?`}
      resume={{ n: evts.length, suite: joursDuWeekEnd() }}
      evenements={evts.slice(0, PAR_PAGE)}
      total={evts.length}
      source={{ niveau: 'week-end', slug: t.slug }}
      vide="Rien d’annoncé pour ce week-end pour l’instant. La carte montre tout ce qui vient."
      ariane={[{ href: `/agenda/${t.slug}`, label: t.nom }]}
      liens={[{ titre: 'Plus loin', liens: [{ href: `/agenda/${t.slug}`, label: titreTerritoire(t) }] }]}
    />
  )
}
