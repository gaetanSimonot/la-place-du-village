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
import { NextResponse, type NextRequest, type NextFetchEvent } from 'next/server'
import { SITE } from '@/lib/site'
import { REDIRECTION_ACTIVE, COOKIE_APP_ANDROID, PARAM_DEMENAGE, REFERER_APP_ANDROID } from '@/lib/bascule'

/**
 * Relevé temporaire (décembre 2026) : chaque appel /api reçu sur l'ancien
 * domaine est noté dans appels_ancien_domaine, pour savoir quels collecteurs,
 * webhooks ou vieilles apps restent à migrer avant la coupure. Ni IP ni
 * paramètres d'URL. Écrit après la réponse (waitUntil) : l'appel n'est ni
 * ralenti ni modifié. À retirer avec la coupure.
 */
function noterAppelApi(req: NextRequest, event: NextFetchEvent) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const cle = process.env.SUPABASE_SERVICE_KEY
  if (!url || !cle) return
  event.waitUntil(
    fetch(`${url}/rest/v1/appels_ancien_domaine`, {
      method: 'POST',
      headers: { apikey: cle, Authorization: `Bearer ${cle}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({
        methode:    req.method,
        chemin:     req.nextUrl.pathname.slice(0, 300),
        user_agent: req.headers.get('user-agent')?.slice(0, 300) ?? null,
        referer:    req.headers.get('referer')?.split('?')[0].slice(0, 300) ?? null,
      }),
    }).then(() => undefined, () => undefined),
  )
}

export function middleware(req: NextRequest, event: NextFetchEvent) {
  if (req.nextUrl.pathname.startsWith('/api/')) {
    noterAppelApi(req, event)
    return NextResponse.next()
  }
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
  matcher: [
    {
      source: '/((?!api/|_next/|\\.well-known/|sw\\.js|workbox-|manifest\\.json|icons/).*)',
      has: [{ type: 'host', value: '(www\\.)?laplaceduvillage\\.app' }],
    },
    // Relevé des appels /api sur l'ancien domaine (jamais redirigés).
    {
      source: '/api/:path*',
      has: [{ type: 'host', value: '(www\\.)?laplaceduvillage\\.app' }],
    },
  ],
}
