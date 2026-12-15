import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/server-auth'
import { envoyerPushTest } from '@/lib/push'

export const dynamic = 'force-dynamic'

/**
 * POST /api/admin/push-test — envoie une notification de test aux appareils
 * de l'admin connecté (et à personne d'autre).
 * Réponse : { appareils, acceptes, configure }.
 */
export async function POST(req: NextRequest) {
  const ctx = await requireAdmin(req)
  if (ctx instanceof Response) return ctx
  const resultat = await envoyerPushTest(ctx.userId)
  return NextResponse.json(resultat)
}
