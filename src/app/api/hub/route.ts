import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase-admin'
import { choisirTuilesDuJour, type EvenementTuile } from '@/lib/hubTodayPicker'
import { haversineKm } from '@/lib/distance'
import { aLieuEntre } from '@/lib/occurrences'
import { territoireParDefaut, territoireParSlug } from '@/lib/territoires'
import { lireConfigs } from '@/lib/configTerritoire'
import { filtrePasTermine } from '@/lib/cinema'

/**
 * Valide une date YYYY-MM-DD venant du client. Retourne la date validée OU
 * la date serveur si :
 *  - format invalide
 *  - écart > 1.5 jour avec la date serveur (anti-poisoning du cache CDN par
 *    un user envoyant ?d=2050-01-01)
 *
 * Tolérance 1.5j pour couvrir les fuseaux extrêmes (+/- 14h) sans bloquer
 * les users légitimes.
 */
function validateClientDate(clientDate: string | null): string {
  const serverYMD = new Date().toISOString().slice(0, 10)
  if (!clientDate || !/^\d{4}-\d{2}-\d{2}$/.test(clientDate)) return serverYMD
  const clientTs = Date.parse(clientDate + 'T00:00:00Z')
  // Une chaîne bien formatée mais impossible (ex: 2026-13-45) passe la regex
  // mais retourne NaN ici. Sans ce guard, NaN > x est toujours false → la
  // valeur clientDate serait acceptée et créerait des entrées CDN parasites.
  if (Number.isNaN(clientTs)) return serverYMD
  const serverTs = Date.parse(serverYMD + 'T00:00:00Z')
  if (!isFinite(serverTs)) return serverYMD
  if (Math.abs(clientTs - serverTs) > 1.5 * 86400 * 1000) return serverYMD
  return clientDate
}

/**
 * Zone personnelle envoyee par le client (`?zlat&zlng&zr`), ou null.
 *
 * Sans elle, le hub retombe sur la zone administrative. Elle existe parce que
 * les tuiles « Aujourd'hui » sont CHOISIES ici, parmi tous les candidats du
 * jour : filtrer apres coup, sur les trois tuiles deja retenues, laisserait un
 * trou sans remplacant.
 *
 * Meme precaution que pour `?d=` : on borne et on ARRONDIT, sinon chaque
 * decimale envoyee creerait son entree de cache CDN. Deux reglages voisins
 * partagent ainsi la meme reponse.
 */
function validateClientZone(
  sp: URLSearchParams,
): { lat: number; lng: number; rayon: number } | null {
  const lat = Number(sp.get('zlat'))
  const lng = Number(sp.get('zlng'))
  const r   = Number(sp.get('zr'))
  if (!isFinite(lat) || !isFinite(lng) || !isFinite(r)) return null
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null
  if (r < 1 || r > 300) return null
  return { lat: Math.round(lat * 100) / 100, lng: Math.round(lng * 100) / 100, rayon: Math.round(r) }
}

/**
 * GET /api/hub — payload unique pour la home (HubView).
 *
 * Regroupe en 1 round-trip les ~13 requêtes Supabase que HubView lançait
 * en parallèle depuis le client. Tout le contenu est PUBLIC (mêmes data
 * pour tous les visiteurs) → cacheable CDN/Vercel pour réduire la charge
 * et accélérer le rendu.
 *
 * Cache : s-maxage=60 (CDN garde 60s) + stale-while-revalidate=120
 * (sert le cache même périmé, refresh en background) → la home charge
 * en <100ms après le premier hit, et un déploiement / changement
 * (featured_slots / journal / etc.) se propage au max en 60-180s.
 *
 * PERSO (favoris, plan user) reste côté client via useFavorites / useAuth.
 * Pas inclus ici car ça casserait le cache (response variable par user).
 */

/*
 * SOIXANTE SECONDES DE CACHE, DELIBEREMENT — ne pas « corriger » cette route
 * en y collant force-no-store comme sur les autres lectures de config.
 *
 * C'est l'ecran le plus demande de l'app, et son cache CDN est ce qui le rend
 * instantane. Le decalage que ce cache provoquait pour l'admin — une mise en
 * avant invisible pendant 60 a 180 s — a deja ete regle autrement, par
 * src/lib/hubFresh.ts : l'admin marque le hub « sale » et son prochain appel
 * passe a cote du cache. Le probleme est resolu sans sacrifier la vitesse
 * pour tout le monde.
 */
export const revalidate = 60

type HeroItem =
  | { kind: 'evenement';     data: Record<string, unknown>; imagePosition: string | null }
  | { kind: 'etablissement'; data: Record<string, unknown>; imagePosition: string | null }
  | { kind: 'producteur';    data: Record<string, unknown>; imagePosition: string | null }
  | { kind: 'forum_topic';   data: Record<string, unknown>; imagePosition: string | null }

interface PromoCard {
  id: string
  title?: string | null
  description?: string | null
  image_url?: string | null
  display_image_url?: string | null
  etablissement?: { nom: string | null; commune: string | null } | null
  [key: string]: unknown
}

export async function GET(req: NextRequest) {
  // todayISO : date locale du téléphone validée (param ?d=YYYY-MM-DD), fallback
  // serveur si manquant/invalide/trop loin. Évite le décalage UTC (events
  // "aujourd'hui" basés sur le fuseau de l'user) + cache cohérent par jour.
  const { searchParams } = new URL(req.url)
  const todayISO = validateClientDate(searchParams.get('d'))
  const inAWeek = new Date(todayISO + 'T00:00:00Z'); inAWeek.setUTCDate(inAWeek.getUTCDate() + 7)
  const weekISO = inAWeek.toISOString().slice(0, 10)
  const nowISO  = new Date().toISOString()

  /*
   * LE TERRITOIRE REGARDE, resolu AVANT les requetes pour les filtrer a la
   * source plutot qu'apres coup : les mises en avant, les bons plans et les
   * annonces sont tires par identifiant, et un filtre applique trop tard
   * aurait laisse des trous au lieu de piocher un remplacant.
   *
   * Sans parametre — donc pour tout le monde aujourd'hui — c'est le territoire
   * par defaut, et la reponse est celle d'avant. Comme partout, le filtre
   * n'est POSE que si le territoire est connu.
   */
  const territoireVu = (await territoireParSlug(searchParams.get('territoire')))
    ?? (await territoireParDefaut())
  const T = territoireVu?.id ?? null

  /*
   * Les reglages d'apparence du hub appartiennent au territoire : son
   * intro, l'ordre de ses sections, celles qu'il cache. Une cle absente pour
   * Pau rend `null` et non la valeur cevenole — voir CLES_EDITORIALES.
   */
  let qCountEv = supabaseAdmin.from('evenements').select('*', { count: 'exact', head: true }).eq('statut', 'publie')
    .or(filtrePasTermine(todayISO))
  if (T) qCountEv = qCountEv.eq('territoire_id', T)
  let qCountEtab = supabaseAdmin.from('etablissements').select('*', { count: 'exact', head: true })
  if (T) qCountEtab = qCountEtab.eq('territoire_id', T)
  let qCountProd = supabaseAdmin.from('producers').select('*', { count: 'exact', head: true })
  if (T) qCountProd = qCountProd.eq('territoire_id', T)

  let qJournalHub = supabaseAdmin
    .from('journaux_hebdo')
    .select('id, numero, cover_titre, cover_image_url, temps_lecture_min, publie_at, position_hub')
    .eq('statut', 'publie')
    .order('numero', { ascending: false })
    .limit(1)
  if (T) qJournalHub = qJournalHub.eq('territoire_id', T)

  let qCovoitHub = supabaseAdmin
    .from('covoiturages')
    .select('id, depart, destination, date_trajet, heure_depart, prix, places, places_prises, statut')
    .neq('statut', 'annule')
    .gte('date_trajet', todayISO)
    .order('date_trajet', { ascending: true })
    .order('heure_depart', { ascending: true })
    .limit(3)
  if (T) qCovoitHub = qCovoitHub.eq('territoire_id', T)

  const reglagesHub = await lireConfigs(
    ['hub_hero_intro_enabled', 'hub_hero_intro_image_url', 'hub_section_order', 'hub_section_hidden'],
    territoireVu,
  )

  /*
   * LES EMPLACEMENTS « MIS EN AVANT » DE CE TERRITOIRE.
   *
   * Construits ici plutot qu'en ligne dans le Promise.all : le filtre s'ajoute
   * par reaffectation, ce qui garde le typage des colonnes — un `.select()`
   * bati dynamiquement le perd, et toute la suite devient du GenericStringError.
   */
  let qHero = supabaseAdmin
    .from('featured_slots')
    .select('content_type, content_id, priority, image_position')
    .eq('slot', 'hub_hero')
    .lte('starts_at', nowISO)
    .gt('ends_at', nowISO)
    .order('priority', { ascending: false })
    .order('created_at', { ascending: false })
  if (T) qHero = qHero.eq('territoire_id', T)

  let qPromoSlots = supabaseAdmin
    .from('featured_slots')
    .select('content_id, priority')
    .eq('slot', 'homepage')
    .eq('content_type', 'promotion')
    .lte('starts_at', nowISO)
    .gt('ends_at', nowISO)
    .order('priority', { ascending: false })
    .order('created_at', { ascending: false })
  if (T) qPromoSlots = qPromoSlots.eq('territoire_id', T)

  let qVenteSlots = supabaseAdmin
    .from('featured_slots')
    .select('content_id, priority')
    .eq('slot', 'homepage')
    .eq('content_type', 'annonce')
    .lte('starts_at', nowISO)
    .gt('ends_at', nowISO)
    .order('priority', { ascending: false })
    .order('created_at', { ascending: false })
  if (T) qVenteSlots = qVenteSlots.eq('territoire_id', T)

  let qForum = supabaseAdmin
    .from('forum_topics')
    .select('id, user_id, titre, media, poll, comment_count, like_count, last_activity_at')
    .order('pinned', { ascending: false })
    .order('comment_count', { ascending: false })
    .order('last_activity_at', { ascending: false })
    .limit(4)
  if (T) qForum = qForum.eq('territoire_id', T)

  let qPromos = supabaseAdmin
    .from('promotions')
    .select('*')
    .eq('active', true)
    .or(`valid_until.is.null,valid_until.gte.${nowISO}`)
    .order('created_at', { ascending: false })
  if (T) qPromos = qPromos.eq('territoire_id', T)

  let qEventSlots = supabaseAdmin
    .from('featured_slots')
    .select('content_id, position')
    .eq('slot', 'homepage')
    .eq('content_type', 'evenement')
    .lte('starts_at', nowISO)
    .gt('ends_at', nowISO)
    .not('position', 'is', null)
    .order('position', { ascending: true })
  if (T) qEventSlots = qEventSlots.eq('territoire_id', T)

  // ── PARALLÈLE 1er niveau : counts + configs + featured + today/week + journal + covoits ──
  const [
    evtCountRes,
    etabCountRes,
    prodCountRes,
    heroSlotsRes,
    promoSlotsRes,
    venteSlotsRes,
    eventSlotsRes,
    todayEventsRes,
    enCoursRes,
    journalRes,
    covoitsRes,
    allPromosRes,
    topForumRes,
    zoneCentresRes,
    rayonAffichageRes,
  ] = await Promise.all([
    qCountEv, qCountEtab, qCountProd,
    qHero,
    qPromoSlots,
    qVenteSlots,
    qEventSlots,
    // limit 40 (et non 8) : depuis les marchés, une dizaine d'événements du
    // jour sont à 07:00-08:00. Avec une fenêtre de 8, un concert à 20h30
    // n'était même pas CANDIDAT au choix des tuiles — pas mal classé, absent.
    // Le tri par intérêt se fait ensuite dans choisirTuilesDuJour().
    supabaseAdmin
      .from('evenements')
      .select('*, lieux(*)', { count: 'exact' })
      .eq('statut', 'publie')
      .eq('date_debut', todayISO)
      .order('heure', { ascending: true, nullsFirst: false })
      .limit(40),
    // Le compteur « N événements » : tout ce qui SE TIENT aujourd'hui (même
    // règle que l'agenda et la carte), pas seulement ce qui commence ce jour.
    supabaseAdmin
      .from('evenements')
      .select('territoire_id, dates, jours_semaine, lieux(lat, lng)')
      .eq('statut', 'publie')
      .lte('date_debut', todayISO)
      .or(`date_fin.gte.${todayISO},and(date_fin.is.null,date_debut.eq.${todayISO})`)
      .limit(1000),
    qJournalHub,
    qCovoitHub,
    // Toutes les promos actives non expirées (filtrées ensuite par plan owner)
    qPromos,
    // Top sujets du forum (même tri que la liste /forum) → bento Place publique
    qForum,
    // Zone administrative : le repli quand le visiteur n'a pas de zone a lui.
    supabaseAdmin.from('zone_centres').select('lat, lng, territoire_id'),
    supabaseAdmin.from('config').select('value').eq('key', 'rayon_affichage_km').maybeSingle(),
  ])

  // ── HERO carousel : résoudre featured items + fallback today/week ──
  const heroSlots = heroSlotsRes.data ?? []
  const heroItems: HeroItem[] = []

  if (heroSlots.length > 0) {
    const evIds   = heroSlots.filter(s => s.content_type === 'evenement').map(s => s.content_id)
    const etabIds = heroSlots.filter(s => s.content_type === 'etablissement').map(s => s.content_id)
    const prodIds = heroSlots.filter(s => s.content_type === 'producteur').map(s => s.content_id)
    const topicIds = heroSlots.filter(s => s.content_type === 'forum_topic').map(s => s.content_id)

    const [evRes, etabRes, prodRes, topicRes] = await Promise.all([
      // Jamais un événement passé en vedette, même si l'emplacement court encore.
      evIds.length   ? supabaseAdmin.from('evenements').select('*, lieux(*)').in('id', evIds).eq('statut', 'publie').or(filtrePasTermine(todayISO)) : Promise.resolve({ data: [] }),
      etabIds.length ? supabaseAdmin.from('etablissements').select('id, nom, commune, photos, type').in('id', etabIds) : Promise.resolve({ data: [] }),
      prodIds.length ? supabaseAdmin.from('producers').select('id, nom, commune, photos').in('id', prodIds) : Promise.resolve({ data: [] }),
      topicIds.length ? supabaseAdmin.from('forum_topics').select('id, titre, media').in('id', topicIds) : Promise.resolve({ data: [] }),
    ])

    const evMap   = Object.fromEntries(((evRes.data ?? []) as Record<string, unknown>[]).map(e => [e.id as string, e]))
    const etabMap = Object.fromEntries(((etabRes.data ?? []) as Record<string, unknown>[]).map(e => [e.id as string, e]))
    const prodMap = Object.fromEntries(((prodRes.data ?? []) as Record<string, unknown>[]).map(p => [p.id as string, p]))
    const topicMap = Object.fromEntries(((topicRes.data ?? []) as Record<string, unknown>[]).map(t => [t.id as string, t]))

    heroSlots.forEach(s => {
      const pos = (s.image_position as string | null) ?? null
      if (s.content_type === 'evenement' && evMap[s.content_id]) {
        heroItems.push({ kind: 'evenement', data: evMap[s.content_id], imagePosition: pos })
      } else if (s.content_type === 'etablissement' && etabMap[s.content_id]) {
        heroItems.push({ kind: 'etablissement', data: etabMap[s.content_id], imagePosition: pos })
      } else if (s.content_type === 'producteur' && prodMap[s.content_id]) {
        heroItems.push({ kind: 'producteur', data: prodMap[s.content_id], imagePosition: pos })
      } else if (s.content_type === 'forum_topic' && topicMap[s.content_id]) {
        heroItems.push({ kind: 'forum_topic', data: topicMap[s.content_id], imagePosition: pos })
      }
    })
  }

  // Fallback 1 : event du jour si pas de featured
  if (heroItems.length === 0) {
    let q = supabaseAdmin
      .from('evenements')
      .select('*, lieux(*)')
      .eq('statut', 'publie')
      .eq('date_debut', todayISO)
      .order('promo_ordre', { ascending: false })
      .limit(1)
    if (T) q = q.eq('territoire_id', T)
    const { data } = await q
    const ev = (data?.[0] as Record<string, unknown> | undefined) ?? null
    if (ev) heroItems.push({ kind: 'evenement', data: ev, imagePosition: (ev.image_position as string | null) ?? null })
  }

  // Fallback 2 : event de la semaine
  if (heroItems.length === 0) {
    let q = supabaseAdmin
      .from('evenements')
      .select('*, lieux(*)')
      .eq('statut', 'publie')
      .gte('date_debut', todayISO)
      .lte('date_debut', weekISO)
      .order('date_debut', { ascending: true })
      .limit(1)
    if (T) q = q.eq('territoire_id', T)
    const { data } = await q
    const ev = (data?.[0] as Record<string, unknown> | undefined) ?? null
    if (ev) heroItems.push({ kind: 'evenement', data: ev, imagePosition: (ev.image_position as string | null) ?? null })
  }

  // ── PROMOS : enrichir + filter (réplique exacte de /api/promotions GET public) ──
  const promoSlotsIds = (promoSlotsRes.data ?? []).map(s => s.content_id as string)
  const featuredPromoIds = new Set(promoSlotsIds)
  const allPromos = (allPromosRes.data ?? []) as Array<Record<string, unknown>>

  let visiblePromos: PromoCard[] = []
  if (allPromos.length > 0) {
    const etabIds = Array.from(new Set(allPromos.map(p => p.etablissement_id as string)))
    const { data: etabs } = await supabaseAdmin
      .from('etablissements')
      .select('id, nom, commune, photos, type, plan, user_id')
      .in('id', etabIds)
    const etabsById = Object.fromEntries((etabs ?? []).map(e => [e.id, e]))

    const ownerIds = Array.from(new Set(
      Object.values(etabsById).map(e => (e as { user_id?: string | null }).user_id).filter(Boolean) as string[]
    ))
    const { data: profiles } = ownerIds.length
      ? await supabaseAdmin.from('profiles').select('user_id, plan').in('user_id', ownerIds)
      : { data: [] }
    const profileByUser = Object.fromEntries((profiles ?? []).map(p => [p.user_id, p]))

    visiblePromos = allPromos
      .filter(p => {
        const etab = etabsById[p.etablissement_id as string] as { user_id?: string | null } | undefined
        if (!etab?.user_id) return false
        if (p.user_id !== etab.user_id) return false
        const proprio = profileByUser[etab.user_id] as { plan?: string } | undefined
        return proprio?.plan === 'pro'
      })
      .map(p => {
        const etab = etabsById[p.etablissement_id as string] as { photos?: string[] | null } | undefined
        const display_image_url = (p.image_url as string | null) || (etab?.photos?.[0] ?? null)
        return { ...p, etablissement: etabsById[p.etablissement_id as string] ?? null, display_image_url } as PromoCard
      })
  }

  // Reorder : promos featured d'abord, puis le reste
  const orderedPromos: PromoCard[] = []
  promoSlotsIds.forEach(id => {
    const p = visiblePromos.find(x => x.id === id)
    if (p) orderedPromos.push(p)
  })
  visiblePromos.forEach(p => { if (!featuredPromoIds.has(p.id)) orderedPromos.push(p) })

  // ── VENTES : featured annonces puis enchères inversées en baisse ──
  const venteFeaturedIds = (venteSlotsRes.data ?? []).map(s => s.content_id as string)
  const ordered: Array<Record<string, unknown>> = []
  const seen = new Set<string>()

  if (venteFeaturedIds.length > 0) {
    let qFeatAnn = supabaseAdmin
      .from('annonces')
      .select('*')
      .in('id', venteFeaturedIds)
      .eq('statut', 'active')
    if (T) qFeatAnn = qFeatAnn.eq('territoire_id', T)
    const { data: featuredAnnonces } = await qFeatAnn
    const map = Object.fromEntries(((featuredAnnonces ?? []) as Array<Record<string, unknown>>).map(a => [a.id as string, a]))
    venteFeaturedIds.forEach(id => {
      const a = map[id]
      if (a && !seen.has(a.id as string)) { ordered.push(a); seen.add(a.id as string) }
    })
  }

  if (ordered.length < 4) {
    let qEncheres = supabaseAdmin
      .from('annonces')
      .select('*')
      .eq('statut', 'active')
      .eq('type', 'enchere_inversee')
      .not('prix_actuel', 'is', null)
      .not('prix_initial', 'is', null)
      .order('created_at', { ascending: false })
      .limit(12)
    if (T) qEncheres = qEncheres.eq('territoire_id', T)
    const { data: encheres } = await qEncheres
    ;((encheres ?? []) as Array<Record<string, unknown>>).forEach(a => {
      if (seen.has(a.id as string)) return
      const pa = a.prix_actuel as number | null
      const pi = a.prix_initial as number | null
      if (pa != null && pi != null && pa < pi) {
        ordered.push(a); seen.add(a.id as string)
      }
    })
  }

  // Fallback : si toujours pas 4 (ni mise en avant, ni enchère en baisse), on
  // complète avec les annonces actives les plus récentes (tout type) → la
  // section homepage n'est jamais vide.
  if (ordered.length < 4) {
    let qRecentes = supabaseAdmin
      .from('annonces')
      .select('*')
      .in('statut', ['active', 'don_final'])
      .order('created_at', { ascending: false })
      .limit(12)
    if (T) qRecentes = qRecentes.eq('territoire_id', T)
    const { data: recentes } = await qRecentes
    ;((recentes ?? []) as Array<Record<string, unknown>>).forEach(a => {
      if (ordered.length >= 4 || seen.has(a.id as string)) return
      ordered.push(a); seen.add(a.id as string)
    })
  }

  // Total réel d'annonces visibles (toutes catégories) pour le compteur "· N"
  // de la section, indépendant des 4 cartes affichées. Aligné sur la liste
  // publique /annonces (statut active|don_final).
  let qTotalAnn = supabaseAdmin
    .from('annonces')
    .select('id', { count: 'exact', head: true })
    .in('statut', ['active', 'don_final'])
  if (T) qTotalAnn = qTotalAnn.eq('territoire_id', T)
  const { count: annoncesTotal } = await qTotalAnn

  // ── EVENTS HOMEPAGE : positionnement explicite 1/2/3 par l'admin, complété
  // par les events du jour sur les positions laissées vides. Section a 3
  // emplacements (1 grosse + 2 mini), donc on construit un array de longueur 3
  // dans l'ordre [pos1, pos2, pos3] et chaque slot vide est rempli avec un
  // event du jour non déjà utilisé (par id).
  type EventRow = Record<string, unknown>
  const eventSlots = (eventSlotsRes.data ?? []) as Array<{ content_id: string; position: number }>
  /*
   * LES TUILES RESTENT DANS LA ZONE, comme l'agenda.
   *
   * Sans ce filtre, le hub ne mesurait AUCUNE distance : un concert a Sete, a
   * 59 km, s'affichait sur la tuile du village alors que l'agenda le refusait
   * — la meme app disait deux choses le meme jour. L'agenda applique
   * `garderDansLaZone` (page.tsx) ; voici la meme regle, du cote serveur.
   *
   * La zone du visiteur gagne sur celle de l'admin quand il s'en est donne
   * une : c'est deja ainsi que se comportent la carte et l'agenda.
   *
   * UN EVENEMENT SANS COORDONNEES PASSE, volontairement et comme ailleurs. On
   * ne refuse pas ce qu'on n'a pas pu situer : une affiche qui ne dit pas ou
   * elle se passe reste une information, et 27 fiches sont dans ce cas.
   */
  const zoneClient = validateClientZone(searchParams)
  const tousCentres = (zoneCentresRes.data ?? []) as Array<{ lat: number; lng: number; territoire_id: string | null }>
  // Le périmètre ADMIN : limite de tout le monde. La zone perso du client ne
  // fait que restreindre à l'intérieur (même règle que la carte, 27/11/2026) :
  // elle ne l'élargit jamais.
  const centresAdmin = territoireVu ? tousCentres.filter(c => c.territoire_id === territoireVu.id) : tousCentres
  const rayonAdmin = territoireVu?.rayon_affichage_km ?? parseInt(rayonAffichageRes.data?.value ?? '0', 10)

  const dansLaZone = (e: EventRow) => {
    const lieu = e.lieux as { lat?: number | null; lng?: number | null } | null
    const lat = lieu?.lat, lng = lieu?.lng
    if (lat == null || lng == null) return true
    if (rayonAdmin > 0 && centresAdmin.length > 0
        && !centresAdmin.some(c => haversineKm(lat, lng, c.lat, c.lng) <= rayonAdmin)) return false
    if (zoneClient && zoneClient.rayon > 0
        && haversineKm(lat, lng, zoneClient.lat, zoneClient.lng) > zoneClient.rayon) return false
    return true
  }

  // Les tuiles ne piochent que dans le territoire regarde. Comme ailleurs, le
  // filtre n'est pose que si le territoire est connu : mieux vaut servir large
  // que servir une page vide sur un echec de lecture.
  let candidatsDuJour = ((todayEventsRes.data ?? []) as EventRow[])
    .filter(e => !territoireVu || e.territoire_id === territoireVu.id)
    .filter(dansLaZone)

  // Le compteur suit la règle de l'agenda (même chiffre que la carte en
  // « Aujourd'hui ») : les dates précises priment, puis les jours de la
  // semaine, sinon l'événement vaut sur toute sa période.
  const jourDuJour = (() => { const d = new Date(`${todayISO}T12:00:00Z`).getUTCDay(); return d === 0 ? 7 : d })()
  const seTientAujourdhui = (e: EventRow) => {
    const ev = e as { dates?: string[] | null; jours_semaine?: number[] | null }
    if (ev.dates?.length) return aLieuEntre(ev.dates, todayISO, todayISO)
    if (ev.jours_semaine?.length) return ev.jours_semaine.includes(jourDuJour)
    return true
  }
  const totalDuJour = ((enCoursRes.data ?? []) as unknown as EventRow[])
    .filter(e => !territoireVu || e.territoire_id === territoireVu.id)
    .filter(dansLaZone)
    .filter(seTientAujourdhui)
    .length

  // Exception : aucun événement ne COMMENCE aujourd'hui (25 décembre, jour
  // férié, lundi creux…) alors que d'autres SE TIENNENT (expos, marchés de
  // Noël en cours). Sans tuile, la section « Aujourd'hui » disparaissait
  // alors que le compteur affichait « 50 événements ». On pioche alors les
  // tuiles parmi les événements en cours, avec les mêmes règles de choix.
  if (candidatsDuJour.length === 0 && totalDuJour > 0) {
    const { data: enCoursComplets } = await supabaseAdmin
      .from('evenements')
      .select('*, lieux(*)')
      .eq('statut', 'publie')
      .lte('date_debut', todayISO)
      .gte('date_fin', todayISO)
      .order('date_debut', { ascending: false })
      .limit(200)
    candidatsDuJour = ((enCoursComplets ?? []) as EventRow[])
      .filter(e => !territoireVu || e.territoire_id === territoireVu.id)
      .filter(dansLaZone)
      .filter(seTientAujourdhui)
  }

  // Positions forcées par l'admin (bouton « mettre en avant »). Elles gagnent
  // toujours : aucune règle de tri ne s'applique à elles.
  const imposes = new Map<number, EventRow>()
  if (eventSlots.length > 0) {
    const featuredIds = eventSlots.map(s => s.content_id)
    const { data: featuredEvts } = await supabaseAdmin
      .from('evenements')
      .select('*, lieux(*)')
      .in('id', featuredIds)
      .eq('statut', 'publie')
      .or(filtrePasTermine(todayISO))
    const featuredMap = Object.fromEntries(
      ((featuredEvts ?? []) as EventRow[]).map(e => [e.id as string, e]),
    )
    for (const slot of eventSlots) {
      const evt = featuredMap[slot.content_id]
      if (evt) imposes.set(slot.position, evt)
    }
  }

  // Remplissage automatique des positions libres : tuile 1 jamais un marché,
  // un marché maximum sur les trois, pas deux fois la même catégorie.
  // Cf. src/lib/hubTodayPicker.ts pour les règles complètes.
  const finalTodayEvents = choisirTuilesDuJour(
    candidatsDuJour as unknown as EvenementTuile[],
    imposes as unknown as Map<number, EvenementTuile>,
    3,
  ) as unknown as EventRow[]

  // ── FORUM : top sujets enrichis de l'auteur ──
  const topRows = (topForumRes.data ?? []) as Record<string, unknown>[]
  let forumTopics: Record<string, unknown>[] = []
  if (topRows.length > 0) {
    const uids = Array.from(new Set(topRows.map(t => t.user_id as string)))
    const { data: profs } = await supabaseAdmin
      .from('profiles')
      .select('user_id, display_name')
      .in('user_id', uids)
    const pm = Object.fromEntries((profs ?? []).map(p => [p.user_id, p.display_name]))
    forumTopics = topRows.map(t => ({ ...t, author_name: pm[t.user_id as string] ?? null }))
  }

  // ── PAYLOAD ──
  const payload = {
    zoneCounts: {
      evt:  evtCountRes.count  ?? 0,
      etab: etabCountRes.count ?? 0,
      prod: prodCountRes.count ?? 0,
      // peopleCount délibérément exclu du payload public /api/hub :
      // l'info "nombre de membres" n'est visible qu'aux users loggés
      // qui consultent /people (via /api/people qui exige requireUser).
    },
    heroItems,
    introEnabled:  reglagesHub.hub_hero_intro_enabled === 'true',
    introImageUrl: reglagesHub.hub_hero_intro_image_url || null,
    todayEvents: finalTodayEvents,
    // todayTotal reste le compteur des events publiés du jour, indépendant
    // du featured admin — ça sert le badge "X events aujourd'hui" qui doit
    // refléter l'activité réelle, pas le choix éditorial.
    //
    // Il compte DANS LA ZONE tout ce qui se tient aujourd'hui (expositions en
    // cours, rendez-vous récurrents compris), comme la carte en « Aujourd'hui ».
    // Les tuiles, elles, restent les événements qui commencent ce jour.
    todayTotal:  totalDuJour,
    promos:      orderedPromos.slice(0, 8),
    ventes:      ordered.slice(0, 4),
    ventesTotal: annoncesTotal ?? ordered.length,
    journal:     (journalRes.data ?? [])[0] ?? null,
    covoits:     covoitsRes.data ?? [],
    forumTopics,
  }

  return NextResponse.json(payload, {
    headers: {
      // CDN cache 60s + sert le périmé pendant 120s en background refresh
      'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120',
    },
  })
}
