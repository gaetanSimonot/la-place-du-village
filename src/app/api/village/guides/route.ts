import { NextRequest, NextResponse } from 'next/server'
import { territoireParSlug } from '@/lib/territoires'
import {
  evenementsDuWeekEnd, evenementsDuTerritoire, evenementsDeNoel, navTerritoire, navNoel,
  suiteDuResume, joursDuWeekEnd, dansLeTerritoire, titreTerritoire, territoirePublic,
} from '@/lib/agendaPublic'
import type { Evenement } from '@/lib/types'

export const dynamic = 'force-dynamic'
export const revalidate = 0
export const fetchCache = 'force-no-store'

/**
 * GET /api/village/guides?territoire=<slug> — le bloc « Que faire ? » de
 * l'accueil ordinateur : les guides de sortie qui existent déjà
 * (/ce-week-end, /agenda/<t>/noel, /agenda/<t>), avec leur VRAI titre, leur
 * compteur et leur sous-titre, calculés par les mêmes fonctions que ces
 * pages. Puis les communes les plus fournies de /agenda/<t>.
 *
 * Le guide de Noël n'apparaît qu'en saison : la règle de la page du
 * territoire (« Et aussi »), au moins 3 rendez-vous de Noël.
 *
 * Territoire fermé au public (Pau) ou inconnu : rien — ces pages y sont en 404.
 */

interface GuideAccueil {
  cle: 'week-end' | 'noel' | 'territoire'
  href: string
  titre: string
  n: number
  sousTitre: string
  /** La 1re vraie affiche de la page visée ; null si aucune. */
  image: string | null
  imagePosition: string | null
}

const premiereAffiche = (evts: Evenement[]) => evts.find(e => !!e.image_url) ?? null

export async function GET(req: NextRequest) {
  const slug = new URL(req.url).searchParams.get('territoire') ?? 'cevennes'
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return NextResponse.json({ guides: [], communes: [] })
  const t = await territoireParSlug(slug)
  if (!t || !t.actif || !territoirePublic(t)) return NextResponse.json({ guides: [], communes: [] })

  const [we, tous, nav, noel, nvNoel] = await Promise.all([
    evenementsDuWeekEnd(t.slug), evenementsDuTerritoire(t.slug), navTerritoire(t, null),
    evenementsDeNoel(t.slug), navNoel(t, null, null),
  ])
  const ou = dansLeTerritoire(t)

  const guides: GuideAccueil[] = []
  if (we.length) {
    const a = premiereAffiche(we)
    guides.push({ cle: 'week-end', href: `/ce-week-end/${t.slug}`, titre: `Que faire ce week-end ${ou} ?`,
      n: we.length, sousTitre: joursDuWeekEnd(true), image: a?.image_url ?? null, imagePosition: a?.image_position ?? null })
  }
  if (noel.length >= 3) {
    // L'accueil remplace cette image par celle de la fiche héros « Noël » quand il y en a une.
    const a = noel.find(e => !!e.image_url && e.image_url !== guides[0]?.image) ?? premiereAffiche(noel)
    guides.push({ cle: 'noel', href: `/agenda/${t.slug}/noel`, titre: `Que faire à Noël ${ou} ?`,
      n: noel.length, sousTitre: suiteDuResume(noel.length, nvNoel.onglets), image: a?.image_url ?? null, imagePosition: a?.image_position ?? null })
  }
  if (tous.length) {
    // Une autre affiche que celles déjà prises par les guides voisins (le
    // week-end est inclus dans le territoire) : trois cartes, trois images.
    const prises = new Set(guides.map(g => g.image))
    const a = tous.find(e => !!e.image_url && !prises.has(e.image_url)) ?? premiereAffiche(tous)
    guides.push({ cle: 'territoire', href: `/agenda/${t.slug}`, titre: titreTerritoire(t),
      n: tous.length, sousTitre: suiteDuResume(tous.length, nav.onglets), image: a?.image_url ?? null, imagePosition: a?.image_position ?? null })
  }

  // « Par commune » : les 10 premières du groupe de la page, déjà triées.
  const communes = (nav.liens.find(g => g.titre === 'Par commune')?.liens ?? []).slice(0, 10)

  return NextResponse.json({ guides, communes }, {
    headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' },
  })
}
