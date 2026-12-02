import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase-admin'
import { getDateRange } from '@/lib/filters'
import type { FiltreQuand } from '@/lib/types'
import { aLieuEntre } from '@/lib/occurrences'
import { territoireParDefaut, territoireParSlug } from '@/lib/territoires'
import { filtrePasTermine } from '@/lib/cinema'

/**
 * GET /api/agenda — payload unique pour la liste des événements.
 *
 * Avant : page.tsx en mode agenda lançait 3-5 requêtes Supabase parallèles
 * (events filtrés, promo events, splash featured, config masquer_passes).
 * Après : 1 fetch HTTP qui retourne tout en 1 round-trip.
 *
 * Query params :
 *   ?cat=concert,marche,atelier   (CSV catégories — vide = toutes)
 *   ?quand=cette_semaine          (FiltreQuand — défaut: toujours)
 *   ?territoire=pau               (slug — défaut: le territoire par défaut)
 *
 * Cache : variant par URL (chaque combinaison filtres = sa propre entrée
 * CDN). 60s s-maxage + 120s SWR.
 *
 * PUBLIC : pas de requireUser. Les filtres viennent du client mais ne
 * révèlent rien de personnel.
 */

export const revalidate = 60

/** Garde-fou mémoire, pas un filtre éditorial : voir le commentaire au .limit(). */
const PLAFOND = 2000

const SELECT = 'id, titre, categorie, categories, date_debut, date_fin, heure, jours_semaine, dates, image_url, image_position, promotion, promo_ordre, radio_selection, lieux(id, nom, commune, lat, lng, place_id_google)'

const QUAND_VALUES: FiltreQuand[] = ['toujours', 'aujourd_hui', 'cette_semaine', 'ce_week_end', 'ce_mois']

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const catCsv = (searchParams.get('cat') ?? '').trim()
  const quandRaw = (searchParams.get('quand') ?? 'toujours').trim()

  /*
   * Le territoire de la lecture. Sans parametre — donc pour tout le monde
   * aujourd'hui — c'est celui par defaut, et la reponse est identique a
   * avant. Un slug inconnu retombe aussi sur le defaut : on ne sert jamais
   * une liste vide par accident de frappe.
   */
  const territoire = (await territoireParSlug(searchParams.get('territoire')))
    ?? (await territoireParDefaut())
  /*
   * LE FILTRE N'EST POSE QUE SI LE TERRITOIRE EST CONNU (voir les deux
   * conditions plus bas). Un `.eq('territoire_id', '')` de repli viderait
   * l'agenda pour tout le monde au moindre echec de lecture : on prefere
   * servir large que servir rien. Une liste vide est un bug silencieux, une
   * liste complete est le comportement d'avant.
   */

  const cats = catCsv ? catCsv.split(',').map(s => s.trim()).filter(Boolean) : []
  const quand: FiltreQuand = QUAND_VALUES.includes(quandRaw as FiltreQuand) ? (quandRaw as FiltreQuand) : 'toujours'
  // Date précise venant du calendrier. Validée strictement (YYYY-MM-DD) : elle
  // part directement dans un filtre PostgREST, on ne laisse pas passer de
  // chaîne arbitraire depuis le client.
  const dateRaw = (searchParams.get('date') ?? '').trim()
  const dateExacte = /^\d{4}-\d{2}-\d{2}$/.test(dateRaw) ? dateRaw : null
  // Fin d'une période (« du… au… », calendrier de l'ordinateur). Même
  // validation stricte ; ignorée sans début ou si elle le précède.
  const finRaw = (searchParams.get('fin') ?? '').trim()
  const dateFinPeriode = dateExacte && /^\d{4}-\d{2}-\d{2}$/.test(finRaw) && finRaw > dateExacte ? finRaw : null
  const nowISO = new Date().toISOString()
  // Déclarée ici : le tri final en a besoin, hors du bloc qui la calcule.
  let range: { from: string; to: string } | null = null

  // ── PARALLÈLE : events filtrés + promo events + splash featured + config ──

  // Build query principale
  let q = supabaseAdmin.from('evenements').select(SELECT)
    .eq('statut', 'publie')
    .order('date_debut', { ascending: true })
    // Pas de plafond arbitraire : à 300, l'agenda était TRONQUÉ en silence.
    // Mesuré le 03/09/2026 : 654 événements à venir, 300 renvoyés — plus de
    // 350 n'étaient visibles nulle part, et comme le tri est chronologique
    // c'étaient les plus lointains qui sautaient. On garde une borne haute,
    // uniquement comme garde-fou mémoire ; si elle est atteinte un jour, le
    // champ `tronque` de la réponse le dira au lieu de le taire.
    .limit(PLAFOND)
  if (territoire) q = q.eq('territoire_id', territoire.id)
  // Filtre par recouvrement : l'event matche si UNE de ses catégories est
  // sélectionnée (multi-catégories). `categories` est backfillé pour toutes
  // les lignes par la migration 2026-06-18.
  if (cats.length > 0) q = q.overlaps('categories', cats)

  // Date précise (calendrier) : prime sur `quand`. Contrairement aux filtres
  // de période qui bornent `date_debut`, on veut ici "ce qui se passe CE
  // jour-là" — donc un événement multi-jours (expo du 1er au 20) doit sortir
  // le 5. D'où le recouvrement : date_debut <= d ET (date_fin >= d OU
  // événement d'un seul jour tombant pile ce jour).
  // Les passés y restent visibles : l'utilisateur a explicitement demandé une
  // date, même passée.
  if (dateExacte && dateFinPeriode) {
    // Période : ce qui se passe à un moment entre les deux dates.
    q = q.lte('date_debut', dateFinPeriode)
         .or(`date_fin.gte.${dateExacte},and(date_fin.is.null,date_debut.gte.${dateExacte})`)
  } else if (dateExacte) {
    q = q.lte('date_debut', dateExacte)
         .or(`date_fin.gte.${dateExacte},and(date_fin.is.null,date_debut.eq.${dateExacte})`)
  } else {
    range = getDateRange(quand)
    // Recouvrement, exactement comme le calendrier juste au-dessus : on veut
    // ce qui est EN COURS pendant la période, pas seulement ce qui COMMENCE
    // dedans. Sans ça, une expo ouverte le 1er juin et courant jusqu'au 30
    // septembre disparaissait de « Aujourd'hui » dès le 2 juin — comme
    // l'Atelier Vélo, les Puces de Ganges ou la permanence Créa.Dév, mesurés
    // absents en production le 03/09/2026.
    if (range) {
      q = q.lte('date_debut', range.to)
           .or(`date_fin.gte.${range.from},and(date_fin.is.null,date_debut.gte.${range.from})`)
    }
    /*
     * LES PASSÉS SONT TOUJOURS MASQUÉS. Ils restent en base un an (leur fiche
     * sert à Google) : sans ce filtre, un an d'historique passerait devant
     * l'à-venir et ferait sauter le plafond. Le paramètre `masquerPasses`
     * n'est plus lu ; seul le calendrier, au-dessus, montre une date passée.
     */
    q = q.or(filtrePasTermine())
  }

  // Promo events (pro/max), SANS cat / quand (la promotion est globale, peu
  // importe ce que l'user filtre) — jamais passés.
  let pq = supabaseAdmin.from('evenements').select(SELECT)
    .eq('statut', 'publie')
    .in('promotion', ['pro', 'max'])
    .or(filtrePasTermine())
    .order('date_debut', { ascending: true })
  if (territoire) pq = pq.eq('territoire_id', territoire.id)

  const [evRes, promoRes, splashSlotsRes] = await Promise.all([
    q,
    pq,
    supabaseAdmin
      .from('featured_slots')
      .select('content_id, priority')
      .eq('slot', 'splash')
      .eq('content_type', 'evenement')
      .lte('starts_at', nowISO)
      .gt('ends_at', nowISO)
      .order('priority', { ascending: false }),
  ])

  // Splash featured events (séparé car dépend de slots → events)
  const splashIds = (splashSlotsRes.data ?? []).map(s => s.content_id as string)
  let splashFeatured: Array<Record<string, unknown>> = []
  if (splashIds.length > 0) {
    const { data: events } = await supabaseAdmin
      .from('evenements')
      .select('id, titre, categorie, categories, date_debut, date_fin, heure, image_url, image_position, promotion, promo_ordre, radio_selection, vote_count, submitted_by_name, lieux(id, nom, commune, lat, lng, place_id_google)')
      .in('id', splashIds)
      .eq('statut', 'publie')
      .or(filtrePasTermine())
    const eventMap = Object.fromEntries(((events ?? []) as Array<Record<string, unknown>>).map(e => [e.id as string, e]))
    splashFeatured = splashIds.map(id => eventMap[id]).filter(Boolean) as Array<Record<string, unknown>>
  }

  // ── Ordre de la liste ────────────────────────────────────────────────
  // Ce qui se passe UNE FOIS passe devant ; ce qui dure ferme la marche.
  //
  // Le critère est la DURÉE, pas la date de début. Premier jet : « ce qui
  // commence dans la période d'abord » — insuffisant, parce qu'un parcours
  // ouvert le 1er septembre et courant jusqu'au 30 juin commence bel et bien
  // cette semaine, et repassait donc en tête. 302 jours devant le concert de
  // samedi.
  //
  // Au-delà d'une semaine, ce n'est plus un événement qu'on peut rater : une
  // expo, une permanence, un parcours à l'année sont des choses installées.
  // Elles restent visibles — c'était tout l'objet du filtre par recouvrement
  // — mais en fin de liste, derrière le frais.
  //
  // Vaut pour les DEUX chemins : les pastilles et le calendrier. Le premier
  // jet ne triait que les pastilles, donc choisir le 4 septembre ramenait les
  // expos en tête.
  const dureeEnJours = (e: { date_debut?: string | null; date_fin?: string | null }): number => {
    if (!e.date_debut || !e.date_fin || e.date_fin === e.date_debut) return 0
    const d1 = Date.parse(`${e.date_debut}T12:00:00Z`)
    const d2 = Date.parse(`${e.date_fin}T12:00:00Z`)
    if (Number.isNaN(d1) || Number.isNaN(d2)) return 0
    return Math.round((d2 - d1) / 86_400_000)
  }

  const JOURS_INSTALLE = 7

  /*
   * LE RANG D'UN ÉVÉNEMENT DANS LA LISTE, SELON CE QU'IL DURE.
   *
   * Le premier jet ne connaissait que deux rangs : court, ou installé. Un
   * vide-grenier d'un jour et un festival de trois jours se retrouvaient donc
   * mélangés, alors qu'ils n'appellent pas la même urgence — sur le filtre
   * « aujourd'hui », on veut d'abord ce qui n'a lieu QUE aujourd'hui.
   *
   * Quatre rangs, du plus périssable au plus installé :
   *   0  un seul jour  — ce soir ou jamais
   *   1  deux ou trois jours — un festival, une fête de village
   *   2  jusqu'à une semaine — une manifestation qui s'étale
   *   3  au-delà — une expo, une permanence, une saison : des choses qu'on
   *      ne peut pas rater, et qui ferment donc la marche
   */
  const rangDuree = (e: { date_debut?: string | null; date_fin?: string | null }): number => {
    const j = dureeEnJours(e)
    if (j <= 0) return 0
    if (j <= 2) return 1
    if (j < JOURS_INSTALLE) return 2
    return 3
  }

  /**
   * Le jour ISO d'une date : 1 = lundi … 7 = dimanche.
   *
   * Calculé à midi UTC pour que le fuseau ne fasse jamais basculer d'un jour :
   * à minuit, Paris et UTC ne sont pas le même jour la moitié de l'année.
   */
  const jourISO = (ymd: string): number => {
    const d = new Date(`${ymd}T12:00:00Z`).getUTCDay()
    return d === 0 ? 7 : d
  }

  /** Les jours de la semaine que touche une période. Sept jours ou plus → tous. */
  const joursCouverts = (from: string, to: string): Set<number> => {
    const d1 = Date.parse(`${from}T12:00:00Z`)
    const d2 = Date.parse(`${to}T12:00:00Z`)
    if (Number.isNaN(d1) || Number.isNaN(d2)) return new Set([1, 2, 3, 4, 5, 6, 7])
    const out = new Set<number>()
    const jours = Math.min(Math.round((d2 - d1) / 86_400_000), 6)
    for (let i = 0; i <= jours; i++) {
      const d = new Date(d1 + i * 86_400_000).getUTCDay()
      out.add(d === 0 ? 7 : d)
    }
    return out
  }

  /*
   * UN RENDEZ-VOUS DU JEUDI NE SE TIENT PAS LE LUNDI.
   *
   * Depuis le 03/09/2026 un planning hebdomadaire tient dans UNE fiche couvrant
   * toute la période, au lieu de trente. Mais la sélection retient ce qui
   * CHEVAUCHE la période demandée — règle écrite pour que les expositions
   * restent visibles tout du long — si bien qu'« Atelier clown, tous les
   * jeudis, du 10/09 au 31/12 » s'affichait aussi le lundi. Mesuré le
   * 14/09/2026 : 9 des 32 fiches « installées » du jour ne concernaient pas ce
   * lundi-là.
   *
   * `jours_semaine` porte désormais les jours réels. NULL = pas de récurrence
   * connue : l'événement reste visible tous les jours de sa période, ce qui est
   * la bonne réponse pour une exposition ouverte en continu — et le
   * comportement d'avant pour tout ce qui n'a pas encore été renseigné.
   */
  const joursDemandes = dateExacte && dateFinPeriode
    ? joursCouverts(dateExacte, dateFinPeriode)
    : dateExacte
    ? new Set([jourISO(dateExacte)])
    : range ? joursCouverts(range.from, range.to) : null

  /** La periode reellement demandee, pour interroger les dates precises. */
  const bornesDemandees = dateExacte
    ? { from: dateExacte, to: dateFinPeriode ?? dateExacte }
    : range

  let evenements = [...(evRes.data ?? [])]

  if (bornesDemandees) {
    evenements = evenements.filter(e => {
      const ev = e as { dates?: string[] | null; jours_semaine?: number[] | null }

      /*
       * LES DATES PRIMENT SUR TOUT.
       *
       * Quand elles sont la, il n'y a rien a interpreter : l'evenement a lieu
       * ces jours-la et pas d'autres. C'est ce qui permet de decrire les Puces
       * de Ganges — six samedis entre juin et octobre, ce qui n'est aucun
       * rythme — et de retirer une seance sans inventer un mecanisme
       * d'exceptions.
       */
      if (ev.dates?.length) {
        return aLieuEntre(ev.dates, bornesDemandees.from, bornesDemandees.to)
      }

      /*
       * A defaut, la regle hebdomadaire, posee ce matin. Elle reste vraie pour
       * tout ce qui n'a pas encore ete converti en dates.
       */
      if (ev.jours_semaine?.length && joursDemandes && joursDemandes.size < 7) {
        return ev.jours_semaine.some(j => joursDemandes.has(j))
      }

      // Ni l'un ni l'autre : l'evenement vaut sur toute sa periode. C'est le
      // comportement historique, et la bonne reponse pour une exposition.
      return true
    })
  }

  /*
   * LE TRI VAUT POUR TOUS LES FILTRES, « tout » COMPRIS.
   *
   * Il etait enferme dans `if (dateExacte || range)`. En filtre « tout », ni
   * l'un ni l'autre n'est pose : aucun tri ne s'appliquait, et la liste
   * sortait telle que la base la rend — `date_debut` croissant. Une saison
   * qui « commence » le 1er janvier arrivait donc tout en haut, devant le
   * concert de ce soir. C'est exactement ce que ce tri existe pour empecher.
   */
  {
    /*
     * DEUX REGLES, PARCE QUE DEUX SITUATIONS.
     *
     * Sur un filtre de periode — aujourd'hui, ce week-end, ce mois — tout se
     * passe dans le meme court intervalle : la duree EST l'urgence, et les
     * quatre rangs s'appliquent. On veut d'abord ce qui n'a lieu que ce
     * jour-la.
     *
     * Sur « tout », la liste court sur des mois : la chronologie redevient la
     * colonne vertebrale. Trier par duree y mettrait un concert de decembre
     * devant un festival de ce week-end. Seul l'ecart qui compte est
     * maintenu : ce qui est INSTALLE (une expo, une saison, une permanence)
     * ferme la marche, parce qu'on ne peut pas le rater.
     */
    const gradue = !!(dateExacte || range)
    const rang = (e: { date_debut?: string | null; date_fin?: string | null }): number =>
      gradue ? rangDuree(e) : (dureeEnJours(e) >= JOURS_INSTALLE ? 1 : 0)
    const installe = gradue ? 3 : 1

    evenements.sort((a, b) => {
      const ra = rang(a), rb = rang(b)
      if (ra !== rb) return ra - rb
      /*
       * Entre installés, c'est la DURÉE qui départage, pas la date de début.
       * Une expo qui ferme dans huit jours est plus urgente qu'une saison
       * ouverte jusqu'en juin — et leur date de début ne veut rien dire ici :
       * une saison « commence » le 1er janvier, ce qui la placerait en tête
       * d'un tri chronologique alors qu'elle court encore six mois.
       */
      if (ra === installe) {
        const ja = dureeEnJours(a), jb = dureeEnJours(b)
        if (ja !== jb) return ja - jb
      }
      const da = String(a.date_debut ?? ''), db = String(b.date_debut ?? '')
      if (da !== db) return da.localeCompare(db)
      /*
       * À date égale, l'HEURE tranche — et c'est le cas de tout le filtre
       * « aujourd'hui », où les dates sont toutes les mêmes. Sans elle, la
       * liste du jour sortait dans l'ordre de la base. Ce qui n'annonce pas
       * d'heure passe en dernier : on ne sait pas quand ça commence, on ne
       * va pas le placer avant un concert qui, lui, le dit.
       */
      const ha = String(a.heure ?? ''), hb = String(b.heure ?? '')
      if (!ha !== !hb) return ha ? -1 : 1
      return ha.localeCompare(hb)
    })
  }

  return NextResponse.json({
      // Le territoire servi, pour que le client puisse refuser une reponse
      // qui ne correspond plus a la ville qu'il regarde — voir page.tsx.
      territoire: territoire ? { id: territoire.id, slug: territoire.slug } : null,
    // Rend la troncature VISIBLE au lieu de la taire.
    tronque: (evRes.data ?? []).length >= PLAFOND,
    evenements,
    promoEvents:   promoRes.data ?? [],
    splashFeatured,
  }, {
    headers: {
      // Cache CDN 60s par variation URL (cat+quand+masquerPasses)
      'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120',
    },
  })
}
