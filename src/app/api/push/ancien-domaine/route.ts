import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase-admin'
import { requireUser } from '@/lib/server-auth'
import { ANCIENS_DOMAINES, DOMAINE } from '@/lib/site'

export const dynamic = 'force-dynamic'

/**
 * GET /api/push/ancien-domaine — le compte connecté recevait-il les
 * notifications sur l'ancien domaine sans s'être réabonné sur le nouveau ?
 * Réponse : { aReactiver: boolean }. Sert au bandeau « Réactivez vos
 * notifications ». domaine NULL = abonnement pris avant la colonne, donc
 * sur l'ancien domaine.
 */
export async function GET(req: NextRequest) {
  const ctx = await requireUser(req)
  if (ctx instanceof Response) return ctx

  const { data, error } = await supabaseAdmin
    .from('push_subscriptions')
    .select('domaine')
    .eq('user_id', ctx.userId)
  if (error) return NextResponse.json({ aReactiver: false })

  const domaines = (data ?? []).map(r => (r as { domaine: string | null }).domaine)
  const surAncien = domaines.some(d => d === null || ANCIENS_DOMAINES.includes(d))
  const surNouveau = domaines.includes(DOMAINE)
  return NextResponse.json({ aReactiver: surAncien && !surNouveau })
}
