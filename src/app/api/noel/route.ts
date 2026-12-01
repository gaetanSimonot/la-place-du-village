import { NextRequest, NextResponse } from 'next/server'
import { categoriesDe, evenementsDeNoel, TYPES_SORTIE } from '@/lib/agendaPublic'
import { territoireParDefaut, territoiresActifs } from '@/lib/territoires'

/**
 * GET /api/noel?territoire=cevennes → { ids: string[], categories: Categorie[] }
 *
 * LA CARTE DE NOËL : la carte de l'app, en mode « Noël », ne garde que ces
 * événements-là. Même sélection que la page « Que faire à Noël »
 * (evenementsDeNoel) : ce que la page compte, la carte le montre. Vide hors
 * saison — et le mode disparaît alors de la molette. Lecture seule.
 */
export const dynamic = 'force-dynamic'
export const revalidate = 0
export const fetchCache = 'force-no-store'

const SLUG = /^[a-z0-9-]{1,80}$/

export async function GET(req: NextRequest) {
  const demande = req.nextUrl.searchParams.get('territoire')
  if (demande && !SLUG.test(demande)) return NextResponse.json({ error: 'requête invalide' }, { status: 400 })
  const t = demande ? (await territoiresActifs()).find(x => x.slug === demande) ?? null : await territoireParDefaut()
  if (!t) return NextResponse.json({ ids: [], categories: [] })
  const evts = await evenementsDeNoel(t.slug)
  // Les catégories proposées par les filtres de la carte de Noël : celles des
  // onglets de la page Noël (les types qui ont au moins un rendez-vous).
  const presentes = new Set(evts.flatMap(categoriesDe))
  const categories = TYPES_SORTIE.filter(ty => presentes.has(ty.cat)).map(ty => ty.cat)
  return NextResponse.json({ ids: evts.map(e => e.id), categories })
}
