/**
 * Ancien domaine seulement (voir le matcher) : la redirection 301 de la
 * bascule. Ne fait RIEN tant que la redirection est éteinte (src/lib/bascule.ts).
 *
 * Jamais redirigés :
 *  - /api/* : collecteurs, webhooks et vieilles apps postent encore ici ;
 *    une 301 changerait leurs POST en GET ;
 *  - /.well-known/* : assetlinks.json, sans lequel l'app Android v10 perd
 *    sa validation et s'affiche avec une barre d'adresse ;
 *  - les fichiers techniques (_next, sw.js, manifest, icônes) ;
 *  - l'app Android v10, reconnue à son Referer puis à un cookie : elle reste
 *    sur l'ancien domaine (elle y marche normalement, puis y affichera
 *    « Mettez à jour l'app » quand ce second interrupteur sera allumé).
 */
import { NextResponse, type NextRequest } from 'next/server'
import { SITE } from '@/lib/site'
import { REDIRECTION_ACTIVE, COOKIE_APP_ANDROID, PARAM_DEMENAGE, REFERER_APP_ANDROID } from '@/lib/bascule'

export function middleware(req: NextRequest) {
  if (!REDIRECTION_ACTIVE) return NextResponse.next()
  if (req.method !== 'GET' && req.method !== 'HEAD') return NextResponse.next()

  const referer = req.headers.get('referer') ?? ''
  if (referer.startsWith(REFERER_APP_ANDROID) || req.cookies.get(COOKIE_APP_ANDROID)?.value === '1') {
    const res = NextResponse.next()
    res.cookies.set(COOKIE_APP_ANDROID, '1', { path: '/', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax', secure: true })
    return res
  }

  const cible = new URL(req.nextUrl.pathname + req.nextUrl.search, SITE)
  cible.searchParams.set(PARAM_DEMENAGE, '1')
  return NextResponse.redirect(cible, 301)
}

export const config = {
  matcher: [{
    source: '/((?!api/|_next/|\\.well-known/|sw\\.js|workbox-|manifest\\.json|icons/).*)',
    has: [{ type: 'host', value: '(www\\.)?laplaceduvillage\\.app' }],
  }],
}
