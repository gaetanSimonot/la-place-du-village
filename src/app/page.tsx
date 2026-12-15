'use client'
import React from 'react'
import { useState, useEffect, useLayoutEffect, useCallback, useMemo, useRef } from 'react'
import useSWR from 'swr'
import { useMotionValue } from 'framer-motion'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { Categorie, EvenementCard, Filtres, ProduitCategorie, EtablissementCard, EtablissementType } from '@/lib/types'
import { useTheme } from '@/components/ThemeProvider'
import { useTerritoire } from '@/components/TerritoireProvider'
import { cleLocale } from '@/lib/cleLocale'
import TerritoirePicker from '@/components/TerritoirePicker'
import { haversineKm, GANGES } from '@/lib/distance'
import { retenirApercu } from '@/lib/apercuEvenement'
import { lienEvenement } from '@/lib/lienEvenement'
import { normSearch } from '@/lib/filters'
import { useAuth } from '@/hooks/useAuth'
import { useAuthModal } from '@/contexts/AuthModalContext'

import MapStylePicker from '@/components/MapStylePicker'
import ProBandeau from '@/components/ProBandeau'
import DesktopMapFilters, { QUAND, libelleDate } from '@/components/desktop/DesktopMapFilters'
import { CATEGORIES } from '@/lib/categories'
import { ETAB_TYPE_LIST } from '@/lib/etablissement-types'
import { PRODUIT_CATS } from '@/lib/produit-cats'
import DesktopAnnuaireFilters from '@/components/desktop/DesktopAnnuaireFilters'
import VillageView from '@/components/VillageView'
import type { SearchKind } from '@/components/HubSearchModal'
import BottomNavBar, { NAV_H } from '@/components/BottomNavBar'
import { toast } from 'sonner'
import { trackEvent } from '@/lib/analytics'
import { useFavorites } from '@/hooks/useFavorites'
import { useProducerFavorites } from '@/hooks/useProducerFavorites'
import { useNotifications } from '@/hooks/useNotifications'
import { ecranBureau } from '@/lib/bureau'
import { lireEntreeEnCache, entreeFraiche } from '@/lib/entreeApp'
import SelecteurModes from '@/components/SelecteurModes'
import { CRANS_REGROUPEMENT, CLE_CONFIG_REGROUPEMENT, lireCran, type CranRegroupement } from '@/lib/regroupementCarte'
import { CLE_CONFIG_LISTE_SUIT, CLE_LOCAL_LISTE_SUIT, type ModeListeSuit, type ZoneCarte } from '@/lib/zoneCarte'
import { urlEcritureConfig } from '@/lib/configClient'
import { ListeBonsPlans, EnteteBonsPlans, etabsDesBonsPlans, typesDesBonsPlans, vignettesDesBonsPlans, useFavorisBonsPlans, lienBonPlan, type PromoCarte } from '@/components/BonsPlansCarte'
import { useHerosVillage } from '@/hooks/useHerosVillage'
import { lienHeros, herosExterne } from '@/lib/villageHero'
import RadioPastille from '@/components/RadioPastille'
import FlouBords from '@/components/village/FlouBords'
import { useEffetTambour, TambourContexte } from '@/hooks/useEffetTambour'
import { parseEffets, lireEffetsEnCache, garderEffetsEnCache, type VillageEffets } from '@/lib/villageEffets'
import { useThemeSaisonnier } from '@/components/BandeauSaisonnier'
import { FOND_VILLAGE_THEME } from '@/lib/themeSaisonnier'
import { lireConfigsClient } from '@/lib/configClient'
import { correspond, scoreCorrespondance } from '@/lib/recherche'
import LogoSite from '@/components/LogoSite'
import { SITE } from '@/lib/site'


/**
 * Ecrans et modales charges A LA DEMANDE.
 *
 * L'ecran carte les importait tous en dur : leur code etait telecharge et
 * analyse avant que la carte apparaisse, alors qu'aucun ne s'affiche au
 * demarrage. 417 ko a l'ouverture, dont plus du quart pour des ecrans qu'on
 * n'ouvre peut-etre jamais.
 *
 * Le village n'est PAS dans cette liste : c'est l'ecran d'atterrissage de la
 * version bureau, il doit etre la sans attendre.
 */
const ProfilHybridView     = dynamic(() => import('@/components/profil/ProfilHybridView'), { ssr: false })
const FavorisView          = dynamic(() => import('@/components/FavorisView'),             { ssr: false })
const NotificationsView    = dynamic(() => import('@/components/NotificationsView'),       { ssr: false })
const TransportPanneau     = dynamic(() => import('@/components/TransportPanneau'),        { ssr: false })
const CommerceRequestModal = dynamic(() => import('@/components/CommerceRequestModal'),    { ssr: false })
const SubscriptionModal    = dynamic(() => import('@/components/SubscriptionModal'),       { ssr: false })
const AppInfoModal         = dynamic(() => import('@/components/AppInfoModal'),            { ssr: false })
const WelcomeModal         = dynamic(() => import('@/components/WelcomeModal'),            { ssr: false })
const EditorialSplash      = dynamic(() => import('@/components/EditorialSplash'),         { ssr: false })
const MaxSplash            = dynamic(() => import('@/components/MaxSplash'),               { ssr: false })
const MapView                   = dynamic(() => import('@/components/MapViewSwitch'),              { ssr: false })
/* Fenêtres ouvertes sur un geste : chargées à la demande, pas avec l'écran.
   La recherche et « Publier » sont en plus préparées en arrière-plan une fois
   l'app posée (cf. « Code des fenêtres »), pour que le premier appui ne
   paie pas le téléchargement. */
const HubSearchModal       = dynamic(() => import('@/components/HubSearchModal'),          { ssr: false })
const PublishMenuModal     = dynamic(() => import('@/components/PublishMenuModal'),        { ssr: false })
const DiscoverPromoModal   = dynamic(() => import('@/components/DiscoverPromoModal'),      { ssr: false })
const DesktopEventModal    = dynamic(() => import('@/components/desktop/DesktopEventModal'), { ssr: false })
const ComingSoonModal      = dynamic(() => import('@/components/HubModals').then(m => m.ComingSoonModal), { ssr: false })

/* Listes vides PARTAGÉES : un `[]` écrit dans le rendu est un nouveau tableau
   à chaque fois, et la carte (mémoïsée, cf. MapViewSwitch) se croirait
   changée — elle se recalculerait à chaque rendu de la page pour rien. */
const AUCUN_EVENEMENT: EvenementCard[] = []
const AUCUN_PRODUCTEUR: import('@/lib/types').ProducerCard[] = []
const AUCUN_ETABLISSEMENT: EtablissementCard[] = []
const BottomSheet               = dynamic(() => import('@/components/BottomSheet'),                { ssr: false })
// ProducteurPageClient / EtablissementPageClient : retirés (sous-étape 5.2)
// Les fiches sont maintenant rendues via les intercepting routes
// @modal/(.)producteur/[id] et @modal/(.)etablissement/[id].

const defaultFiltres: Filtres = { categories: [], quand: 'toujours' }

type NavTab = 'accueil' | 'carte' | 'annonces' | 'favoris' | 'profil' | 'notifs' | 'village' | 'bonsplans'

/**
 * LE RAYON PAR DEFAUT, AVANT TOUT REGLAGE.
 *
 * 45 km autour de Ganges : on garde Le Vigan, Lasalle, Sauve, Anduze, Ales et
 * Montpellier, on laisse le littoral dehors. A 65 km on atteignait Sete, a
 * 59 km — ce qui n'etait pas une erreur, mais pas ce qu'on veut voir en
 * ouvrant l'app depuis les Cevennes.
 */
const RAYON_DEFAUT = 45

/**
 * Zoom d'arrivee quand on vise UNE fiche (commerce ou producteur).
 *
 * A 15, on voyait Ganges en entier : aucun fond de carte ne nomme une ruelle a
 * cette echelle, et la punaise semblait flotter sur du vide. Le cas vecu :
 * « rue du Vieux Temple », a Ganges, n'apparaissait pas — alors que Google la
 * connait et l'affiche tres bien sur maps.google.com, qui lui se pose vers 18.
 *
 * 17 montre la rue et son nom en gardant les rues voisines autour : on situe
 * encore le commerce dans le village. A 18 on est sur le batiment, mais on a
 * perdu le quartier.
 */
const ZOOM_FICHE = 17

/** L'écran de bienvenue a-t-il déjà été joué depuis le chargement de l'app ? */
let voileDejaJoue = false

export default function HomePage() {
  const { fixedMap, setFixedMap } = useTheme()
  /*
   * Le territoire regarde. Il voyage dans chaque appel pour que l'agenda, la
   * carte et le cadrage racontent la meme ville. Pour tout le monde sauf
   * l'admin, c'est le territoire par defaut — donc rien ne change.
   */
  const { territoire: territoireVu, pret: territoirePret } = useTerritoire()
  const slugTerritoire = territoireVu?.slug ?? null
  const { user, profile, loading: authLoading, isAdmin } = useAuth()
  const { favIds, toggle: toggleFav } = useFavorites()
  const { favIds: producerFavIds, toggle: toggleProducerFav } = useProducerFavorites()
  const { unreadCount: notifCount, notifications, loading: notifLoading, loaded: notifLoaded, fetchAll: fetchNotifs, markRead: markNotifRead, markAllRead: markAllNotifsRead, removeNotif } = useNotifications()
  const { openAuthModal } = useAuthModal()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [filtres, setFiltres]       = useState<Filtres>(defaultFiltres)
  const [allEvenements, setAllEvenements] = useState<EvenementCard[]>([])
  const [promoEventsData, setPromoEventsData] = useState<EvenementCard[]>([])
  const [splashFeaturedEvents, setSplashFeaturedEvents] = useState<EvenementCard[]>([])
  /** Les événements affichés, pour l'aperçu de fiche (cf. apercuEvenement). */
  const evenementsConnusRef = useRef<EvenementCard[]>([])
  evenementsConnusRef.current = promoEventsData.length ? allEvenements.concat(promoEventsData) : allEvenements
  const [showWelcome, setShowWelcome]         = useState(false)
  /** Le Village est-il défilé jusqu'en bas ? Éteint le voile de bas de page. */
  const [villageAuBout, setVillageAuBout] = useState(false)
  /** Le voile de bas de page du Village : s'efface pendant le défilement (data-defile). */
  const voileVillageRef = useRef<HTMLDivElement>(null)
  const finDefileVillage = useRef<ReturnType<typeof setTimeout>>()
  /* Les effets de profondeur du Village (courbe, flou, vignette), réglés dans
     /admin/hub-carousel. On DÉMARRE avec les derniers connus de ce téléphone
     (ou les valeurs retenues, au premier lancement) : attendre la base les
     faisait changer sous les yeux à l'ouverture. La base, relue derrière, ne
     redessine que si elle diffère — et devient la mémoire du prochain lancement. */
  const [effetsVillage, setEffetsVillage] = useState<VillageEffets>(() => lireEffetsEnCache())
  // Thème saisonnier : un décor fixe derrière le Village, à la place du crème.
  const themeSaison = useThemeSaisonnier()
  const fondVillageTheme = themeSaison ? FOND_VILLAGE_THEME[themeSaison] : undefined
  useEffect(() => {
    lireConfigsClient(['village_effets'], null, true)
      .then(c => {
        const lus = parseEffets(c.village_effets)
        garderEffetsEnCache(lus)
        setEffetsVillage(avant => (JSON.stringify(avant) === JSON.stringify(lus) ? avant : lus))
      })
      .catch(() => { /* on garde ce qu'on a */ })
  }, [])
  const villagePanelRef = useRef<HTMLDivElement>(null)
  /** La bande de flou du haut : son opacité suit le défilement, écrite en direct. */
  const flouHautRef = useRef<HTMLDivElement>(null)
  /** Le calque HAUT de la vignette, celui qui recouvre la zone de la barre. */
  const vignetteRef = useRef<HTMLDivElement>(null)
  /** Hauteur de la barre du haut du Village : borne la zone que la vignette épargne. */
  const [barreVillage, setBarreVillage] = useState(60)
  /* Ce qui dépend de la barre du haut du Village, écrit en direct sur les
     éléments (ni état React, ni variable globale) : l'opacité du flou du haut
     et celle du calque haut de la vignette — 0 tant que la barre est entière,
     1 une fois sortie. Des OPACITÉS et non une position : écrites au
     défilement, elles ont une image de retard sur la page (qui défile sur un
     autre fil) ; un fondu en retard ne se voit pas, un bord qui glisse si. */
  const majBordsHaut = useCallback((el: HTMLElement) => {
    const barre = (el.firstElementChild?.firstElementChild as HTMLElement | null)?.offsetHeight || 60
    const p = Math.min(1, el.scrollTop / barre).toFixed(3)
    // Le flou : par sa variable d'intensité, JAMAIS par l'opacité (cf. FlouBords).
    if (flouHautRef.current) flouHautRef.current.style.setProperty('--lpv-intensite', p)
    if (vignetteRef.current) vignetteRef.current.style.opacity = p
    setBarreVillage(b => (b === barre ? b : barre))
  }, [])
  const [splashOpen, setSplashOpen]           = useState(false)  // splash éditorial — affiché 1× par session (ouverture de l'app)
  // Arrivé avec ?evt= (« voir sur la carte » depuis une page d'entrée) : lu
  // au premier rendu, avant que la synchronisation d'URL ne l'efface.
  // Le drapeau de session couvre le clic dans l'app, où l'adresse n'est pas
  // encore à jour au premier rendu ; ?evt= couvre le lien ouvert tel quel.
  const arriveeSurEvenement = useRef<boolean | null>(null)
  // Venu par le clic 📍 (navigation dans l'app, jamais un rechargement) : le
  // voile « logo + bienvenue » d'ouverture est sauté aussi — sur une
  // navigation douce, pas de rendu serveur à respecter.
  const arriveeParClic = useRef(false)
  if (arriveeSurEvenement.current === null && typeof window !== 'undefined') {
    let drapeau = false
    try { drapeau = sessionStorage.getItem('pdv-vers-evenement') === '1'; sessionStorage.removeItem('pdv-vers-evenement') } catch {}
    arriveeParClic.current = drapeau
    const sp0 = new URLSearchParams(window.location.search)
    // ?noel=1 : venu de la page de Noël, vers la carte de Noël — même accueil.
    arriveeSurEvenement.current = drapeau || sp0.has('evt') || sp0.get('noel') === '1'
  }

  // Welcome modal une seule fois pour toujours (par device).
  // localStorage persiste entre les sessions browser et survit aux relances
  // de la PWA, contrairement à sessionStorage qui se vide à chaque nouvelle
  // session — d'où le splash qui revenait sans cesse avant ce fix.
  useEffect(() => {
    if (typeof window === 'undefined') return
    if (ecranBureau()) return
    // Venu par « voir sur la carte » d'une page d'entrée : il a demandé un
    // événement précis, on l'y mène. La bienvenue n'est PAS marquée vue :
    // elle l'attend à sa prochaine ouverture de l'app.
    if (arriveeSurEvenement.current) return
    if (!localStorage.getItem('pdv-welcome-shown')) setShowWelcome(true)
  }, [])

  const [appMode, setAppMode]                 = useState<'agenda' | 'annuaire'>('agenda')
  // Restore annuaire mode after returning from a producer page
  useEffect(() => {
    const saved = sessionStorage.getItem('appMode')
    if (saved === 'annuaire') { setAppMode('annuaire'); sessionStorage.removeItem('appMode') }
  }, [])
  useEffect(() => { sessionStorage.setItem('appMode', appMode) }, [appMode])
  const [producers, setProducers]             = useState<import('@/lib/types').ProducerCard[]>([])
  const [producerLoading, setProducerLoading] = useState(false)
  const [selectedProducerId, setSelectedProducerId] = useState<string | null>(null)
  // openProducerId / openEtablissementId : supprimés (sous-étape 5.2).
  // Les fiches s'affichent via intercepting routes (.)producteur/[id] et
  // (.)etablissement/[id] dans le slot @modal. État géré par le router Next.
  const [etablissements, setEtablissements]         = useState<EtablissementCard[]>([])
  const [etablissementLoading, setEtablissementLoading] = useState(false)
  const [selectedEtabType, setSelectedEtabType]     = useState<EtablissementType | null>(null)
  // Sélection établissement — au niveau de la PAGE, comme selectedId pour les
  // événements. Elle vivait dans MapView : la liste ne pouvait pas la piloter
  // et elle disparaissait au retour d'une fiche. Ici, la home reste montée sous
  // le slot @modal → la punaise est toujours ouverte au retour.
  const [selectedEtabId, setSelectedEtabId] = useState<string | null>(null)
  // Liste d'établissements réellement affichée par le BottomSheet (recherche
  // live + filtres locaux compris). `null` tant qu'il ne s'est pas exprimé :
  // on retombe alors sur la liste de l'API, comportement d'avant.
  const [displayedEtabs, setDisplayedEtabs] = useState<EtablissementCard[] | null>(null)
  // 0 = producteurs, 1 = commerces.
  // DÉFAUT = commerces (1) : Producteurs ne doit JAMAIS être un mode auto.
  // Producteurs ne s'active QUE sur choix explicite (tuile hub, segment
  // "Producteurs" en haut de carte, recherche tombée sur un producteur,
  // ou URL avec ?ann=producteurs).
  const [annuaireTab, setAnnuaireTab] = useState(1)
  const [etabSearch, setEtabSearch] = useState('')
  const [selectedCats, setSelectedCats] = useState<ProduitCategorie[]>([])
  const [producerSearch, setProducerSearch] = useState('')
  const [loading, setLoading]       = useState(true)
  // Fond de carte global (piloté par l'admin via config.map_provider) — défaut Google
  const [mapProvider, setMapProvider] = useState<'google' | 'maplibre'>('google')

  /* ── Mode transport ────────────────────────────────────────────────────
     Un quatrieme mode de carte, a cote d'Evenements/Commerces/Producteurs.
     Il n'entre PAS dans `appMode` : celui-ci commande la feuille, les
     filtres, l'agenda, la recherche… le greffer la-dedans obligerait a
     toucher a tout. Le transport se superpose : la carte garde son fond, on
     y ajoute une ligne et ses arrets. */
  const [modeTransport, setModeTransport] = useState(false)
  const [ligneTransport, setLigneTransport] = useState<{
    lignes: { route_id: string; nom_court: string | null; nom_long: string | null; couleur: string | null }[]
    arrets: { stop_id: string; nom: string; lat: number; lng: number }[]
    traces: { sens: number; points: [number, number][]; route_id?: string; couleur?: string }[]
  } | null>(null)
  // Les deux arrets retenus dans le panneau — la carte les marque.
  const [arretsRetenus, setArretsRetenus] = useState<{ depart: string | null; arrivee: string | null }>({ depart: null, arrivee: null })

  const majArretsRetenus = useCallback((depart: string | null, arrivee: string | null) => {
    setArretsRetenus(a => (a.depart === depart && a.arrivee === arrivee ? a : { depart, arrivee }))
  }, [])
  // Les communes de la recherche : la carte n'affiche que LEURS arrets, au
  // lieu de couvrir la vallee de 98 points.
  const [communesTransport, setCommunesTransport] = useState<{ depart: string | null; arrivee: string | null }>({ depart: null, arrivee: null })
  const [trajetChoisi, setTrajetChoisi] = useState<string | null>(null)
  const [troncon, setTroncon] = useState<[number, number][] | null>(null)
  // Les arrets DESSERVIS par le trajet choisi, avec leur heure de passage.
  // C'est la reponse a « ou et a quelle heure je monte », qui vaut mieux que
  // de faire choisir un arret a l'aveugle avant meme de connaitre les bus.
  const [arretsDesservis, setArretsDesservis] = useState<{ stop_id: string; nom: string; lat: number | null; lng: number | null; heure: string | null }[]>([])

  const majCommunes = useCallback((depart: string | null, arrivee: string | null) => {
    setCommunesTransport(c => (c.depart === depart && c.arrivee === arrivee ? c : { depart, arrivee }))
  }, [])

  /** Le trajet choisi : on demande sa portion de route et on la surligne. */
  const choisirTrajet = useCallback(async (t: { trip_id: string; arret_depart: string; arret_arrivee: string } | null) => {
    setTrajetChoisi(t?.trip_id ?? null)
    if (!t) { setTroncon(null); setArretsDesservis([]); return }
    try {
      const r = await fetch(`/api/transport/troncon?trip=${encodeURIComponent(t.trip_id)}&de=${t.arret_depart}&vers=${t.arret_arrivee}`)
      const d = await r.json()
      setTroncon(r.ok && Array.isArray(d.points) && d.points.length > 1 ? d.points : null)
      setArretsDesservis(r.ok && Array.isArray(d.arrets) ? d.arrets : [])
    } catch {
      setTroncon(null); setArretsDesservis([])
    }
  }, [])

  /** Les arrets a montrer : ceux des communes choisies, sinon tous. */
  const arretsAffiches = useMemo(() => {
    // Un seul point par arret PHYSIQUE. Le GTFS decrit chaque sens comme un
    // arret distinct — deux fiches au meme endroit, l'une pour l'aller,
    // l'autre pour le retour. Superposees sur la carte, elles font un point
    // qui en cache un autre et un clic qui tombe au hasard sur l'un des deux.
    const vus = new Set<string>()
    const tous = (ligneTransport?.arrets ?? []).filter(a => {
      const cle = a.nom.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
      if (vus.has(cle)) return false
      vus.add(cle)
      return true
    })
    // Un trajet est choisi : on ne montre QUE les arrets qu'il dessert.
    if (arretsDesservis.length > 0) {
      const ids = new Set(arretsDesservis.map(a => a.stop_id))
      return tous.filter(a => ids.has(a.stop_id))
    }
    const retenues = [communesTransport.depart, communesTransport.arrivee].filter(Boolean) as string[]
    if (retenues.length === 0) return tous
    return tous.filter(a => retenues.includes(a.nom.split(' - ')[0].trim()))
  }, [ligneTransport, communesTransport, arretsDesservis])

  // La ligne n'est chargee qu'a la premiere entree dans le mode, et gardee
  // ensuite : elle ne change qu'au passage du cron, une fois par semaine.
  useEffect(() => {
    if (!modeTransport || ligneTransport) return
    let vivant = true
    // Sans `?route=`, la route sert TOUT le reseau importe — dix lignes.
    fetch(`/api/transport/ligne${slugTerritoire ? `?territoire=${encodeURIComponent(slugTerritoire)}` : ''}`)
      .then(r => (r.ok ? r.json() : null))
      // On garde AUSSI la reponse vide : c'est elle qui permet de dire
      // « pas de cars ici » au lieu de laisser un onglet muet.
      .then(d => { if (vivant && d?.lignes) setLigneTransport(d) })
      .catch(() => toast('Horaires de bus indisponibles'))
    return () => { vivant = false }
  }, [modeTransport, ligneTransport, slugTerritoire])

  /* LE MODE « NOËL » — la carte des événements, réduite aux rendez-vous de
     Noël (même sélection que la page /agenda/<territoire>/noel, via
     /api/noel). Tout le reste est celui de l'agenda : liste, filtres date et
     catégorie (réduite aux catégories de la page), fiches. Il est dans la
     molette en saison, mais la carte ne s'ouvre JAMAIS dessus d'elle-même :
     on y est en venant de la page de Noël (?noel=1) ou en le choisissant, et
     quitter la carte le referme — pas de carte de Noël oubliée allumée. */
  const [modeNoel, setModeNoel] = useState(false)
  const { data: noelData } = useSWR<{ ids: string[]; categories: Categorie[] }>(
    territoirePret ? `/api/noel${slugTerritoire ? `?territoire=${encodeURIComponent(slugTerritoire)}` : ''}` : null,
  )
  const idsNoel = useMemo(() => new Set(noelData?.ids ?? []), [noelData])
  // Hors saison (aucun rendez-vous de Noël à venir), le mode quitte la molette.
  const noelDisponible = idsNoel.size > 0
  const categoriesNoel = modeNoel ? noelData?.categories : undefined

  /* LE MODE « BONS PLANS » — même principe que le transport : hors `appMode`,
     il prend la carte (un point par commerce) et la feuille (la liste). Les
     bons plans ne se chargent qu'à la première entrée dans le mode. */
  const [modeBonsPlans, setModeBonsPlans] = useState(false)
  // Toute autre face de la carte quitte la carte de Noël.
  useEffect(() => {
    if (appMode !== 'agenda' || modeTransport || modeBonsPlans) setModeNoel(false)
  }, [appMode, modeTransport, modeBonsPlans])
  const { data: bonsPlansData, isLoading: bonsPlansLoading } = useSWR<{ promotions: PromoCarte[] }>(
    modeBonsPlans ? `/api/promotions${slugTerritoire ? `?territoire=${encodeURIComponent(slugTerritoire)}` : ''}` : null,
  )
  const tousBonsPlans = useMemo(() => bonsPlansData?.promotions ?? [], [bonsPlansData])
  const typesBonsPlans = useMemo(() => typesDesBonsPlans(tousBonsPlans), [tousBonsPlans])
  // La catégorie choisie dans l'en-tête filtre la liste ET les points.
  const [typeBonsPlans, setTypeBonsPlans] = useState<EtablissementType | null>(null)
  const bonsPlans = useMemo(
    () => typeBonsPlans ? tousBonsPlans.filter(p => p.etablissement?.type === typeBonsPlans) : tousBonsPlans,
    [tousBonsPlans, typeBonsPlans],
  )
  const etabsBonsPlans = useMemo(() => etabsDesBonsPlans(bonsPlans), [bonsPlans])
  const vignettesBonsPlans = useMemo(() => vignettesDesBonsPlans(bonsPlans), [bonsPlans])
  /* « LA LISTE SUIT LA CARTE » (option admin, cf. zoneCarte.ts). Le réglage
     global vit dans config (« pour tous ») ; « pour moi » dans le navigateur
     de l'admin. La zone visible arrive de la carte quand elle s'arrête. */
  const [listeSuitTous, setListeSuitTous] = useState(false)
  const [listeSuitMoi, setListeSuitMoi] = useState(() => {
    try { return typeof window !== 'undefined' && localStorage.getItem(CLE_LOCAL_LISTE_SUIT) === '1' } catch { return false }
  })
  /* La feuille qui descend quand on touche la carte, et remonte au lâcher
     (onMapDragStart/End). Réglage admin GLOBAL (config carte_feuille_descend) ;
     absent = activé, le comportement historique. Lu avec les autres réglages
     de la page, plus bas (« Les réglages de la page »). */
  const [feuilleDescend, setFeuilleDescend] = useState(true)
  const ecrireConfigGlobale = async (key: string, value: string): Promise<boolean> => {
    // Réglage d'interface : global, jamais par territoire (cf. configCles.ts).
    const { data: { session } } = await supabase.auth.getSession()
    const res = await fetch(urlEcritureConfig(null), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token ?? ''}` },
      body: JSON.stringify({ key, value }),
    }).catch(() => null)
    return !!res?.ok
  }
  /* Le cran de regroupement des punaises (admin, pour tous ; regroupementCarte). */
  const [regroupement, setRegroupement] = useState<CranRegroupement>('normal')
  const changerRegroupement = async (c: CranRegroupement) => {
    const avant = regroupement
    if (c === avant) return
    setRegroupement(c)
    if (!(await ecrireConfigGlobale(CLE_CONFIG_REGROUPEMENT, c))) { setRegroupement(avant); toast.error('Échec de l’enregistrement') }
  }
  const basculerFeuilleDescend = async () => {
    const suivant = !feuilleDescend
    setFeuilleDescend(suivant)
    if (!(await ecrireConfigGlobale('carte_feuille_descend', suivant ? 'true' : 'false'))) {
      setFeuilleDescend(!suivant); toast.error('Échec de l’enregistrement')
    }
  }
  const modeListeSuit: ModeListeSuit = listeSuitTous ? 'tous' : listeSuitMoi ? 'moi' : 'off'
  const listeSuitActive = listeSuitTous || (isAdmin && listeSuitMoi)
  const [zoneCarte, setZoneCarte] = useState<ZoneCarte | null>(null)
  const changerListeSuit = async (m: ModeListeSuit) => {
    try { if (m === 'moi') localStorage.setItem(CLE_LOCAL_LISTE_SUIT, '1'); else localStorage.removeItem(CLE_LOCAL_LISTE_SUIT) } catch { /* stockage indisponible */ }
    setListeSuitMoi(m === 'moi')
    const avant = listeSuitTous
    setListeSuitTous(m === 'tous')
    if ((m === 'tous') === avant) return
    if (!(await ecrireConfigGlobale(CLE_CONFIG_LISTE_SUIT, m === 'tous' ? 'tous' : 'off'))) {
      setListeSuitTous(avant); toast.error('Échec de l’enregistrement')
    }
  }

  // La fenêtre « Découvrir » ouverte par-dessus la carte : on ne quitte pas la liste.
  const [bonPlanOuvert, setBonPlanOuvert] = useState<PromoCarte | null>(null)
  // En bons plans, la vignette d'un commerce ouvre son bon plan, pas sa fiche.
  const ouvrirBonPlanDuCommerce = useCallback((id: string) => {
    const p = bonsPlans.find(x => x.etablissement?.id === id)
    if (p) setBonPlanOuvert(p)
  }, [bonsPlans])
  const favorisBonsPlans = useFavorisBonsPlans(user?.id ?? null, () => openAuthModal(), modeBonsPlans)
  /**
   * La zone d'affichage — centres et rayon — avec sa derniere valeur connue.
   *
   * Elle vient de /api/zone. Tant qu'elle n'est pas la, le rayon vaut zero, et
   * un rayon nul veut dire « pas de filtre » : l'application montre alors TOUT
   * ce que la base contient, sans limite geographique. C'est le pire repli
   * possible — une requete lente ou avortee (on navigue vite) ouvre la porte a
   * des evenements a 700 km, qui faussent les compteurs et surtout le cadrage
   * automatique, dont l'englobant part alors au centre de la France.
   *
   * On garde donc la derniere zone connue en memoire locale et on demarre
   * dessus. La zone d'une commune ne change qu'a la main, par l'admin : la
   * valeur d'hier est infiniment plus juste que « aucune limite ».
   */
  const [zoneCentres, setZoneCentres]   = useState<{ lat: number; lng: number; nom: string }[]>([])
  const [rayonAffichage, setRayonAffichage] = useState<number | null>(null)
  /*
   * Le RAYON ADMIN réglable depuis les paramètres de la carte (admin seul) :
   * le même que « Outils zone géo », écrit au même endroit (/api/admin/zone,
   * territoire regardé). C'est la limite de tout le monde ; la zone perso ne
   * fait que restreindre à l'intérieur (dansLesZones). Brouillon tant qu'on
   * n'a pas touché « Enregistrer pour tous ».
   */
  /*
   * ESSAI « aperçu sous le doigt » (ApercuSousLeDoigt) : doigt posé sur une
   * cartouche de la liste, elle grossit en aperçu de fiche qu'on parcourt en
   * glissant ; remplace le clic long de sélection admin. Trois positions,
   * comme « La liste suit la carte » : désactivé · pour moi (ce téléphone,
   * localStorage) · pour tous (config `carte_apercu_doigt` = 'tous').
   */
  const [apercuMoi, setApercuMoi] = useState(false)
  const [apercuTous, setApercuTous] = useState(false)
  useEffect(() => {
    try { setApercuMoi(localStorage.getItem('pdv-admin-apercu-doigt') === '1') } catch { /* stockage indisponible */ }
  }, [])
  const modeApercu: ModeListeSuit = apercuTous ? 'tous' : apercuMoi ? 'moi' : 'off'
  const apercuDoigt = apercuTous || (isAdmin && apercuMoi)
  const changerApercu = async (m: ModeListeSuit) => {
    try { if (m === 'moi') localStorage.setItem('pdv-admin-apercu-doigt', '1'); else localStorage.removeItem('pdv-admin-apercu-doigt') } catch { /* stockage indisponible */ }
    setApercuMoi(m === 'moi')
    const avant = apercuTous
    setApercuTous(m === 'tous')
    if ((m === 'tous') === avant) return
    if (!(await ecrireConfigGlobale('carte_apercu_doigt', m === 'tous' ? 'tous' : 'off'))) {
      setApercuTous(avant); toast.error('Échec de l’enregistrement')
    }
  }
  const [rayonAdminEdite, setRayonAdminEdite] = useState<number | null>(null)
  const [rayonAdminEnCours, setRayonAdminEnCours] = useState(false)
  const enregistrerRayonAdmin = async () => {
    const km = rayonAdminEdite
    if (km == null) return
    setRayonAdminEnCours(true)
    const { data: { session } } = await supabase.auth.getSession()
    const q = slugTerritoire ? `?territoire=${encodeURIComponent(slugTerritoire)}` : ''
    const res = await fetch(`/api/admin/zone${q}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token ?? ''}` },
      body: JSON.stringify({ rayon_affichage: km }),
    }).catch(() => null)
    setRayonAdminEnCours(false)
    if (!res?.ok) { toast.error('Échec de l’enregistrement'); return }
    setRayonAffichage(km)
    setRayonAdminEdite(null)
    // Les autres onglets ouverts (l'écran admin) relisent la zone.
    try { localStorage.setItem('pdv-zone-updated', String(Date.now())) } catch { /* stockage indisponible */ }
    toast.success(`Rayon pour tous : ${km} km`)
  }
  const [zoneLoaded, setZoneLoaded]     = useState(false)

  // SWR sur /api/annuaire — une seule clé, SANS le type. Disable quand on
  // n'est pas en mode annuaire (key=null) → SWR ne fetch pas, mais garde le
  // cache. Au retour en annuaire, affichage instantané.
  //
  // Le type se filtre désormais côté client (`filteredEtablissements`). C'est
  // ce qui permet à la colonne de filtres d'annoncer un nombre derrière
  // CHAQUE type : tant que le serveur renvoyait la seule catégorie demandée,
  // les autres affichaient zéro dès qu'on cliquait. Au passage, changer de
  // type ne déclenche plus d'aller-retour réseau — l'annuaire entier est
  // déjà là.
  /*
   * LE TERRITOIRE FAIT PARTIE DE LA CLE.
   *
   * La route filtre bien, mais elle ne peut filtrer que si on lui dit quelle
   * ville : sans le parametre elle sert le territoire par defaut. En vue Pau,
   * l'annuaire montrait donc les producteurs et les commerces des Cevennes —
   * et le cache SWR, indexe sur la cle, aurait de toute facon servi la
   * reponse de l'un a l'autre.
   */
  const annuaireKey = appMode === 'annuaire'
    ? (slugTerritoire ? `/api/annuaire?territoire=${encodeURIComponent(slugTerritoire)}` : '/api/annuaire')
    : null

  const { data: annuaireData, isLoading: annuaireLoadingRaw } = useSWR(annuaireKey)

  // Tri "mes producteurs en premier" : PERSO côté client, appliqué sur le
  // payload SWR. useMemo pour ne pas recompute sans raison.
  useEffect(() => {
    if (!annuaireData) return
    const list: import('@/lib/types').ProducerCard[] = annuaireData.producers ?? []
    const myId = user?.id
    if (myId) {
      const idx = list.findIndex(p => p.user_id === myId)
      if (idx > 0) {
        const sorted = [...list]
        const [mine] = sorted.splice(idx, 1)
        sorted.unshift(mine)
        setProducers(sorted)
      } else {
        setProducers(list)
      }
    } else {
      setProducers(list)
    }
    setEtablissements(annuaireData.etablissements ?? [])
  }, [annuaireData, user?.id])

  useEffect(() => {
    const fetching = annuaireKey !== null && annuaireLoadingRaw && !annuaireData
    setProducerLoading(fetching)
    setEtablissementLoading(fetching)
  }, [annuaireKey, annuaireLoadingRaw, annuaireData])

  // Zone user (localStorage)
  const [zonePopup, setZonePopup]       = useState(false)
  // Échap referme les réglages de la carte (fenêtre sous la barre, ordinateur).
  useEffect(() => {
    if (!zonePopup) return
    const touche = (e: KeyboardEvent) => { if (e.key === 'Escape') setZonePopup(false) }
    window.addEventListener('keydown', touche)
    return () => window.removeEventListener('keydown', touche)
  }, [zonePopup])
  const [userRayon, setUserRayon]       = useState<number>(RAYON_DEFAUT)
  /* La limite réglée en admin pour tous (rayon d'affichage du territoire) :
     le rayon de chacun ne la dépasse jamais. `rayonVu` est celui qui
     s'affiche et s'enregistre — 45 km par défaut, 40 si l'admin a mis 40. */
  const rayonMax = rayonAffichage && rayonAffichage > 0 ? rayonAffichage : 200
  const rayonVu = Math.min(userRayon, rayonMax)
  const [userVille, setUserVille]       = useState('')
  const [userCentre, setUserCentre]     = useState<{ lat: number; lng: number; nom: string } | null>(null)
  const [userZoneActive, setUserZoneActive] = useState(false)
  /* Le territoire dans lequel la zone personnelle a ete reglee. `null` pour
     une zone enregistree avant le multi-territoire : elle vaut alors pour le
     territoire par defaut, ou elle a forcement ete posee. */
  const [userZoneTerritoire, setUserZoneTerritoire] = useState<string | null>(null)
  /**
   * REJOUER une vue enregistrée — pas viser un lieu.
   *
   * Le centre qu'on rejoue ici a été relevé par `getCenter()`, c'est donc un
   * centre de div : la carte le repose tel quel, au même endroit. Le relire
   * comme un centre visible décalerait la vue un peu plus à chaque
   * aller-retour. Trois sources : la carte de départ de l'admin, le retour
   * d'une fiche, l'enregistrement d'une nouvelle carte de départ.
   */
  const [vueARestaurer, setVueARestaurer] = useState<{ lat: number; lng: number; zoom?: number } | null>(null)
  /**
   * VISER un lieu — l'amener sous les yeux, au milieu de ce qu'on voit.
   *
   * Rien à voir avec la restauration ci-dessus, même si les deux finissaient
   * jusqu'ici dans la même propriété : le 📍 d'une carte de la liste posait
   * donc son commerce derrière la feuille, alors que taper sa punaise le
   * plaçait correctement.
   *
   * `cle` dit à la carte que ce lieu est DÉJÀ visé par ce chemin — le
   * recadrage de sélection, qui vise le même point, se tait alors au lieu de
   * viser deux fois.
   */
  /**
   * Une vue quittee a ete rendue : la carte ne doit PAS cadrer par-dessus.
   *
   * Quand on revient sur la carte, on veut la retrouver ou on l'a laissee — pas
   * un cadrage sur l'englobant des evenements, aussi juste soit-il. Ce drapeau
   * dit a la carte de laisser la vue restauree tranquille.
   */
  const [vueRestauree, setVueRestauree] = useState(false)
  /** Miroir du drapeau, lisible depuis un rappel figé au montage. */
  const vueRestaureeRef = useRef(false)
  const [lieuAViser, setLieuAViser] = useState<
    { lat: number; lng: number; zoom?: number; cle?: string; avecVignette?: boolean } | null
  >(null)
  const mapCameraRef = useRef<{ lat: number; lng: number; zoom: number } | null>(null)
  // Stables, pour la carte mémoïsée (cf. AUCUN_EVENEMENT).
  const noterCamera = useCallback((lat: number, lng: number, zoom: number) => { mapCameraRef.current = { lat, lng, zoom } }, [])
  const deselectionner = useCallback(() => setSelectedId(null), [])
  const prevUserRef  = useRef<typeof user>(null)
  /** L'accueil a-t-il vu la personne DÉCONNECTÉE (auth résolue, pas d'user) ?
   *  Seule une connexion qui suit cet état est une « vraie » connexion. */
  const vuDeconnecteRef = useRef(false)
  useEffect(() => { if (!authLoading && !user) vuDeconnecteRef.current = true }, [authLoading, user])
  const [, setGeocoding]                = useState(false)
  const [adminMapSaved, setAdminMapSaved] = useState(false)
  const [sheetMode, setSheetMode]   = useState<'peek'|'half'|'full'>('half')
  /**
   * La zone de « la liste suit la carte » ne se calcule pas feuille en plein
   * écran : la carte y est entièrement couverte, la bande visible est nulle et
   * la liste se vidait. Cas vécu au retour d'une fiche ouverte depuis la liste
   * déployée : la carte se recharge sous la feuille déjà en haut. La zone
   * d'avant est rendue par pdv-nav-state ; à défaut, on garde la dernière.
   */
  const sheetModeRef = useRef(sheetMode)
  sheetModeRef.current = sheetMode
  const publierZoneCarte = useCallback((z: ZoneCarte) => {
    if (sheetModeRef.current === 'full') return
    setZoneCarte(z)
  }, [])
  /**
   * Le héros du Village, quand il demande à être repris à la une.
   *
   * Ce n'est PAS un second bandeau : il entre comme une diapo de plus dans le
   * bandeau « à la une » qui existe déjà, en tête. Un emplacement unique — en
   * ouvrir un deuxième, c'est n'en avoir plus aucun qui compte.
   */
  // Le bandeau de la carte ne montre qu'UNE mise en avant : il prend la
  // première fiche cochée « sur la carte ». L'encart du Village, lui, les fait
  // défiler — c'est là qu'elles vivent toutes.
  const { heros: herosListe } = useHerosVillage()
  const herosVillage = useMemo(
    () => herosListe.find(h => h.surCarte) ?? null,
    [herosListe],
  )
  const herosDiapo = useMemo(() => {
    if (!herosVillage || !herosVillage.surCarte) return null
    return {
      titre: herosVillage.titre,
      sousTitre: herosVillage.sousTitre,
      image: herosVillage.image,
      etiquette: herosVillage.etiquette,
      href: lienHeros(herosVillage),
      externe: herosExterne(herosVillage),
    }
  }, [herosVillage])
  /**
   * Position verticale de la feuille — écrite par elle, lue par la carte.
   *
   * La carte n'a pas de « fenêtre » à elle : elle occupe tout l'écran et la
   * feuille lui en mange le bas. Son centre visible est donc à mi-chemin de ce
   * qui dépasse, et il se déplace dès que la feuille bouge. En suivant cette
   * valeur image par image, le fond se décale d'autant et le point regardé ne
   * quitte jamais le milieu de ce qu'on voit.
   *
   * Une valeur de mouvement et non un état : un état déclencherait un rendu de
   * la page entière à chaque image d'animation.
   */
  // 9999 = « pas encore placée », la convention de la feuille elle-même. Zéro
  // voudrait dire « déployée en plein écran », donc une carte entièrement
  // masquée : tout ce qui lit cette valeur pour en déduire la place restante
  // calculerait un cadrage impossible pendant les quelques images qui séparent
  // le montage de la page de celui de la feuille.
  const sheetY = useMotionValue(9999)
  /**
   * Où la feuille VA se poser — pas où elle est.
   *
   * Deux besoins, deux valeurs. Suivre la feuille, c'est coller à l'instant :
   * `sheetY`. Cadrer, c'est calculer la place que la liste va occuper une fois
   * posée : cette valeur-ci. La feuille connaît son palier d'arrivée dès le
   * premier rendu, bien avant d'y arriver — un cadrage n'a donc jamais eu de
   * raison d'attendre qu'elle finisse son mouvement.
   */
  const sheetYRepos = useMotionValue(9999)
  /**
   * La feuille est en train de tomber parce qu'on déplace la carte.
   *
   * Le repli du geste et son retour ne se traitent PAS pareil, et c'est voulu.
   *
   * À l'aller, la feuille tombe pendant que le doigt commande : compenser cette
   * chute ne fait pas que glisser le fond, ça dévore le geste — la compensation
   * part dans le sens inverse du doigt et l'annule, la carte s'ébroue puis se
   * bloque. Tant que le doigt commande, la carte ne bouge donc pas toute seule.
   *
   * Au retour, plus personne ne touche à rien, et ce qu'on venait d'amener au
   * milieu doit y rester quand la fenêtre rétrécit : la remontée est suivie.
   *
   * La condition est « la feuille descend suite à un déplacement de carte » :
   * posée quand la chute part, levée quand la remontée part. Pas une fenêtre de
   * temps — un geste qui traîne reste couvert, un geste bref ne laisse pas la
   * fin de la chute se faire compenser.
   */
  const chuteDuPanEnCours = useRef(false)
  const [sheetPeekH, setSheetPeekH] = useState(130)
  /**
   * Hauteur de l'écran — lue tout de suite, pas après coup.
   *
   * Elle valait 812 en dur jusqu'à ce qu'un effet lise la vraie valeur. Sur un
   * téléphone qui n'en fait que 727, la feuille se plaçait donc d'abord sur un
   * palier faux, puis se recalait — et ce recalage est un mouvement de feuille
   * comme un autre, que la carte compensait. À chaque ouverture, la vue
   * glissait un peu plus. La lire au premier rendu supprime le recalage, donc
   * la dérive.
   *
   * `BottomSheet` est le seul consommateur et ne rend rien côté serveur : pas
   * de risque de désaccord d'hydratation.
   */
  const [screenH, setScreenH]       = useState(() => (typeof window === 'undefined' ? 812 : window.innerHeight))
  const [navTab, setNavTab]         = useState<NavTab>(() => {
    if (typeof window === 'undefined') return 'carte'
    const saved = sessionStorage.getItem('pdv-nav-tab')
    // Sanitize : les anciennes sessions peuvent porter 'accueil'/'annonces'
    // (onglets disparus de la refonte) → retomber sur la carte.
    const valid: NavTab[] = ['carte', 'village', 'profil', 'favoris', 'notifs']
    if ((valid as string[]).includes(saved ?? '')) return saved as NavTab
    // Premier arrivage : sur ordinateur on atterrit sur Le village, qui est
    // l'accueil de la version bureau. Même point de rupture que desktop.css.
    if (window.matchMedia('(min-width: 1024px)').matches) return 'village'
    /*
     * Sur téléphone : LA PAGE D'ARRIVÉE RÉGLÉE EN ADMIN, DÈS LA PREMIÈRE IMAGE.
     * Avant, on partait sur la carte et le réglage (lu jusqu'à 0,7 s plus
     * tard) basculait ensuite vers le Village : la carte, l'écran le plus
     * lourd, commençait à charger, et la barre du bas s'allumait sur « Carte »
     * puis changeait. On lit donc la dernière valeur connue de ce téléphone
     * (lireEntreeEnCache) — ENTREE_DEFAUT au tout premier lancement.
     * Une adresse qui vise un écran (?mode=, ?tab=, ?splash=) l'emporte :
     * on la laisse à ses propres effets, depuis la carte comme avant.
     */
    const sp0 = new URLSearchParams(window.location.search)
    if (sp0.has('mode') || sp0.has('tab') || sp0.has('splash')) return 'carte'
    return lireEntreeEnCache().page === 'village' ? 'village' : 'carte'
  })
  /* La carte de Noël ne survit pas à une balade : quitter la carte (Village,
     Favoris…) la referme, pour qu'on ne la prenne pas ensuite pour la carte
     des événements. On n'y entre que depuis la page de Noël (?noel=1). */
  useEffect(() => { if (navTab !== 'carte') setModeNoel(false) }, [navTab])
  /*
   * L'ÉCRAN D'ATTENTE D'AVANT LE DÉMARRAGE. La page préconstruite par le
   * serveur est la même pour tous et ne connaît pas la page d'arrivée du
   * téléphone : elle rendait la carte, affichée 1 à 3 s avant que l'app ne
   * démarre et bascule. Elle rend donc ce voile (logo + bienvenue) par-dessus
   * tout.
   *
   * Arrivée sur la carte : il part au premier effet côté client. Arrivée sur
   * le Village : il reste le temps que les sections se posent — chacune
   * charge ses données de son côté et apparaissait l'une après l'autre sous
   * les yeux. On attend que le panneau cesse d'ajouter des éléments pendant
   * CALME_MS, puis fondu. Seuls les ajouts/retraits comptent, pas les
   * attributs : les carrousels et le tambour en écrivent en continu.
   * Plafond VOILE_MAX_MS : l'app ne reste jamais bloquée derrière.
   */
  // À l'ouverture de l'app seulement. Revenir de Bons plans remonte toute
  // cette page : le voile se rejouait à CHAQUE retour (flash crème, puis jusqu'à
  // 3 s à avaler les taps de la barre) — taper vite d'un onglet à l'autre
  // faisait clignoter l'interface. Le drapeau vit au niveau du module : une
  // navigation douce le garde, un vrai rechargement le remet à zéro (et le
  // premier rendu reste identique au serveur : pas d'écart d'hydratation).
  const [voile, setVoile] = useState<'attente' | 'fondu' | 'parti'>(() => voileDejaJoue || arriveeParClic.current ? 'parti' : 'attente')
  useEffect(() => {
    if (voileDejaJoue) return
    voileDejaJoue = true
    // Arrivée par le bouton retour sur une page rechargée (layout.tsx,
    // __lpvRetour) : pas une ouverture de l'app, pas d'écran de bienvenue.
    if (navTab !== 'village' || (window as { __lpvRetour?: boolean }).__lpvRetour) { setVoile('parti'); return }
    const CALME_MS = 500, VOILE_MAX_MS = 3000
    let calme: ReturnType<typeof setTimeout> | undefined
    const lever = () => {
      obs?.disconnect(); clearTimeout(calme); clearTimeout(plafond)
      setVoile(v => v === 'attente' ? 'fondu' : v)
    }
    const relancer = () => { clearTimeout(calme); calme = setTimeout(lever, CALME_MS) }
    const plafond = setTimeout(lever, VOILE_MAX_MS)
    const panneau = villagePanelRef.current
    const obs = panneau ? new MutationObserver(relancer) : null
    if (panneau) obs!.observe(panneau, { childList: true, subtree: true, characterData: true })
    relancer()
    return () => { obs?.disconnect(); clearTimeout(calme); clearTimeout(plafond) }
    // Une seule fois, à l'ouverture : l'onglet de départ suffit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // La barre du bas attend ce signal pour lancer son appel (BottomNavBar).
  useEffect(() => {
    if (voile === 'parti') window.dispatchEvent(new Event('lpv:voile-parti'))
  }, [voile])
  useEffect(() => {
    if (voile !== 'fondu') return
    const t = setTimeout(() => setVoile('parti'), 350)
    return () => clearTimeout(t)
  }, [voile])
  // Le panneau n'existe que sur l'onglet Village : le hook se réarme à chaque retour.
  useEffetTambour(
    villagePanelRef,
    (effetsVillage.courbe || effetsVillage.enfoncement) && navTab === 'village',
    effetsVillage.courbeForce,
    effetsVillage.enfoncement ? 'defilement' : 'cylindre',
    effetsVillage,
  )
  // Au montage du Village (et quand les effets changent), place la vignette
  // sous la barre du haut avant tout défilement ; re-mesure un peu plus tard,
  // le temps que l'en-tête ait sa hauteur définitive.
  useEffect(() => {
    if (navTab !== 'village') return
    const maj = () => { if (villagePanelRef.current) majBordsHaut(villagePanelRef.current) }
    maj()
    const t = setTimeout(maj, 800)
    return () => clearTimeout(t)
  }, [navTab, effetsVillage, majBordsHaut])
  // Persiste navTab pour survivre aux navigations (ex: retour depuis /ajouter,
  // /capturer, /covoiturage/[id], etc.). Sans ça, navTab repart à 'accueil'
  // au mount → la condition `navTab === 'carte'` redevient fausse → les boutons
  // top (filtres, +, loupe) disparaissent à tort.
  useEffect(() => {
    try { sessionStorage.setItem('pdv-nav-tab', navTab) } catch {}
    // L'en-tête bureau a besoin de savoir quel onglet est ouvert pour souligner
    // le bon. L'URL ne peut pas le dire : la synchronisation y écrit toujours
    // ?mode=agenda, y compris quand on est sur Le village.
    //
    // Le transport passe devant : c'est un calque posé sur la carte, et tant
    // qu'il est ouvert c'est lui qu'on regarde, pas la carte en dessous.
    try { document.documentElement.dataset.vue = modeTransport ? 'transport' : navTab } catch {}
  }, [navTab, modeTransport])

  // Modales du hub
  const [comingSoonLabel, setComingSoonLabel] = useState<string | null>(null)
  const [upgradePrompt, setUpgradePrompt] = useState<{ plan: 'habitants' | 'pro'; label: string } | null>(null)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [fabOpen, setFabOpen]       = useState(false)
  const [commerceFormOpen, setCommerceFormOpen] = useState(false)

  // L'Assistant Village peut proposer d'inscrire un commerce : il ouvre alors
  // cette page avec ?commerce=1, et c'est le formulaire habituel qui prend le
  // relais. useSearchParams ferait basculer la page en rendu client complet.
  useEffect(() => {
    try {
      if (new URLSearchParams(window.location.search).get('commerce') === '1') setCommerceFormOpen(true)
    } catch { /* noop */ }
  }, [])
  const [infoOpen, setInfoOpen]     = useState(false)

  /**
   * Partager l'application — et non la page où l'on se trouve.
   *
   * On envoie /app, l'aiguillage : Android part vers la fiche Play, iPhone
   * reçoit le mode d'emploi « ajouter à l'écran d'accueil », les autres
   * arrivent sur le site. Un lien vers l'accueil obligerait celui qui le
   * reçoit à trouver seul comment installer.
   */
  const partagerApp = useCallback(async () => {
    const url = `${SITE}/app`
    const titre = 'La Place'
    const texte = 'Tout ce qui se passe autour de Ganges — événements, commerces, bons plans.'
    trackEvent('partage_app', { source: 'topbar' })
    if (typeof navigator !== 'undefined' && navigator.share) {
      // Un partage annulé n'est pas une erreur : on ne dit rien.
      try { await navigator.share({ title: titre, text: texte, url }) } catch { /* annulé */ }
      return
    }
    try {
      await navigator.clipboard.writeText(url)
      toast.success('Lien copié — il n’y a plus qu’à le coller.')
    } catch {
      toast.error('Le lien n’a pas pu être copié.')
    }
  }, [])
  const mapDragTimerRef   = useRef<ReturnType<typeof setTimeout> | null>(null)
  const sheetBeforeMapRef = useRef<'peek'|'half'|'full' | null>(null)

  /**
   * Le seul cas où la carte a le droit de faire descendre la feuille.
   *
   * Taper une punaise ne replie plus rien : la carte vise pour la position où
   * la feuille se trouve. Mais sur un petit écran — ou sur un grand dont la
   * barre de navigateur vient de réapparaître — le bloc punaise + vignette est
   * plus haut que la place qui reste, et il n'y a pas de cadrage qui le fasse
   * tenir. On descend d'un cran, une seule fois, et on ne remonte pas tout
   * seul : la feuille reste où elle est jusqu'à ce que l'utilisateur la
   * reprenne.
   */
  const laisserLaPlaceALaVignette = useCallback(() => {
    setSheetMode(prev => (prev === 'half' ? 'peek' : prev))
  }, [])

  /**
   * Deplacer la carte replie la feuille, qui remonte quand on lache.
   *
   * C'est juste sur l'agenda et l'annuaire : on pousse la carte pour voir un
   * repere cache sous la liste, et on veut la liste hors du chemin le temps du
   * geste.
   *
   * PAS EN TRANSPORT. Le panneau y est un formulaire : on ecrit deux villes,
   * on regarde la carte, on revient au champ. Le voir tomber puis rebondir a
   * chaque effleurement de la carte rend la saisie penible. La feuille reste
   * ou l'utilisateur l'a mise — a mi-hauteur ou en haut, c'est lui qui decide.
   */
  const onMapDragStart = useCallback(() => {
    // Désactivé dans les réglages de la carte (admin, pour tous) : la feuille
    // reste où elle est quand on touche la carte.
    if (modeTransport || !feuilleDescend) return
    if (mapDragTimerRef.current) clearTimeout(mapDragTimerRef.current)
    setSheetMode(prev => {
      if (prev === 'half') {
        sheetBeforeMapRef.current = 'half'
        chuteDuPanEnCours.current = true
        return 'peek'
      }
      return prev
    })
  }, [modeTransport, feuilleDescend])

  const onMapDragEnd = useCallback(() => {
    if (modeTransport || !feuilleDescend) return
    mapDragTimerRef.current = setTimeout(() => {
      if (sheetBeforeMapRef.current === 'half') {
        sheetBeforeMapRef.current = null
        // La remontée commence : la carte reprend son suivi, à partir de la
        // position exacte où la feuille se trouve.
        chuteDuPanEnCours.current = false
        setSheetMode('half')
      }
    }, 350)
  }, [modeTransport, feuilleDescend])
  const router = useRouter()

  // Un événement sélectionné est souvent le prochain ouvert : on prépare sa
  // fiche (code de la page + réponse du serveur) pendant qu'on le regarde,
  // pour que le second appui ne paie plus le trajet réseau.
  useEffect(() => {
    if (!selectedId) return
    const connu = evenementsConnusRef.current.find(e => e.id === selectedId)
    router.prefetch(connu ? lienEvenement(connu) : `/evenement/${selectedId}`)
  }, [selectedId, router])

  // Code des fenêtres : la recherche et « Publier » ne font plus partie du
  // premier chargement (cf. HubSearchModal plus haut) ; on les prépare une
  // fois l'app posée, pour que leur premier appui reste instantané.
  useEffect(() => {
    const t = setTimeout(() => {
      void import('@/components/HubSearchModal')
      void import('@/components/PublishMenuModal')
    }, 5000)
    return () => clearTimeout(t)
  }, [])

  /*
   * L'ENTRÉE DE L'APP — l'écran d'accueil, et la page sur laquelle on arrive.
   *
   * Les deux sont réglés depuis /admin/hub-carousel et lus dans le cache local :
   * un écran d'entrée ne peut pas attendre le réseau pour savoir s'il doit
   * s'ouvrir, sinon il s'ouvre puis se referme sous les yeux de la personne.
   * On rafraîchit le cache derrière, pour le lancement suivant.
   *
   * 1× par session (= ouverture de l'app). sessionStorage se vide quand l'app
   * est fermée → l'entrée rejoue au prochain lancement, mais PAS lors des
   * navigations internes (qui remontent la home et la faisaient revenir).
   */
  useEffect(() => {
    if (typeof window === 'undefined') return

    if (sessionStorage.getItem('pdv-splash-seen') === '1') return
    sessionStorage.setItem('pdv-splash-seen', '1')

    // Une adresse explicite l'emporte sur le réglage : un lien partagé, un QR
    // code ou un retour de connexion visent un écran précis, et les détourner
    // vers la page d'arrivée serait perdre la personne en route. Lu tout de
    // suite : ce test ne dépend pas du serveur.
    const sp = new URLSearchParams(window.location.search)
    const urlVise = sp.has('mode') || sp.has('tab') || sp.has('splash')

    let abandonne = false
    void (async () => {
      /*
       * On ATTEND le vrai réglage, brièvement.
       *
       * Se contenter du cache laissait passer tous les nouveaux venus : sans
       * rien en mémoire, ils retombaient sur le défaut historique — écran
       * ouvert — et le voyaient alors qu'il était décoché. `entreeFraiche`
       * rend la valeur du serveur, ou la dernière connue si le réseau traîne.
       */
      const entree = await entreeFraiche()
      if (abandonne) return

      if (!urlVise) {
        if (entree.page === 'village') setNavTab('village')
        else if (entree.page === 'promotions') { router.replace('/promotions'); return }
        else if (entree.page === 'annonces')   { router.replace('/annonces'); return }
        // 'carte' : c'est déjà l'écran par défaut, rien à faire.
      }

      // L'écran d'accueil n'a jamais existé sur ordinateur : la version bureau
      // a son propre accueil, Le village.
      if (entree.splash && !ecranBureau() && !urlVise) setSplashOpen(true)
    })()

    return () => { abandonne = true }
  }, [router])
  /** Post à rouvrir dans l'écran des notifications (deep-link ?post=). */
  const [notifPostId, setNotifPostId] = useState<string | null>(null)
  /** Événement à remettre au milieu de la liste au retour de sa fiche. */
  const [restoreToId, setRestoreToId] = useState<string | null>(null)

  // Si on arrive sur / avec ?tab=X (depuis BottomNavBar des pages externes),
  // restaure le bon onglet et quitte le hub. Lecture client-side directe
  // pour éviter le bailout static de useSearchParams().
  useEffect(() => {
    const sp0 = new URLSearchParams(window.location.search)
    const tabParam = sp0.get('tab')
    if (tabParam === 'carte' || tabParam === 'village' || tabParam === 'favoris' || tabParam === 'notifs' || tabParam === 'profil') {
      setNavTab(tabParam as NavTab)
      // ?post= : une notification de publication admin, ouverte depuis le
      // téléphone. On rouvre le post exactement comme un clic dans la liste.
      const postParam = sp0.get('post')
      if (tabParam === 'notifs' && postParam) setNotifPostId(postParam)
      // On ne nettoie pas pour le village : la synchronisation d'URL le
      // réinscrit aussitôt, et l'effacer ici le faisait disparaître entre les
      // deux montages de StrictMode en développement.
      // `window.history.state` et non `{}` : Next 14 prend un état vide pour une
      // restauration et ABANDONNE la navigation en cours — un tap dans la barre
      // du bas pendant le montage était perdu sans bruit.
      if (tabParam !== 'village') window.history.replaceState(window.history.state, '', '/')
    }
    // ?splash=1 : le logo des autres pages ramène sur le splash d'accueil.
    if (sp0.get('splash') === '1') {
      // Sur ordinateur le logo ramène au village, pas au salon d'entrée.
      if (!ecranBureau()) setSplashOpen(true)
      window.history.replaceState(window.history.state, '', '/')
    }
  }, [])

  // Changement de vue demandé par l'en-tête bureau.
  //
  // Ses liens sont des navigations douces : la coquille reste montée, et les
  // effets qui lisent l'URL ne tournent qu'au montage. Sans ce relais, cliquer
  // « Carte » depuis Le village changeait l'adresse sans changer l'écran.
  useEffect(() => {
    const surVue = (e: Event) => {
      const vue = (e as CustomEvent<string>).detail
      // Le transport se superpose à la carte : toute autre vue doit donc le
      // couper, sinon on y reste coincé en croyant avoir changé d'écran.
      if (vue === 'transport') { setModeTransport(true); setModeNoel(false); setNavTab('carte'); return }
      setModeTransport(false)
      setModeNoel(false)
      if (vue === 'village') { setNavTab('village'); return }
      if (vue === 'annuaire') { setAppMode('annuaire'); setNavTab('carte'); return }
      if (vue === 'producteurs') { setAppMode('annuaire'); setAnnuaireTab(0); setNavTab('carte'); return }
      setAppMode('agenda'); setNavTab('carte')
    }
    window.addEventListener('pdv-vue', surVue)
    return () => window.removeEventListener('pdv-vue', surVue)
  }, [])

  /**
   * Google Maps ne repeint pas ses tuiles quand son conteneur est
   * redimensionné par la seule CSS — et c'est ce qui arrive tout le temps sur
   * bureau : la carte cède sa gauche à la colonne de filtres et à la liste, et
   * ces largeurs changent avec la fenêtre. Sans réveil, elle reste blanche.
   *
   * Une secousse ponctuelle au changement d'onglet ne suffisait pas : la carte
   * n'est pas encore créée à ce moment-là. On observe donc le conteneur et on
   * réveille à chaque fois qu'il change de taille, y compris à l'arrivée.
   *
   * Sans effet sur mobile : le conteneur n'y change jamais de taille.
   */
  const mapWrapRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    const el = mapWrapRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    let t: ReturnType<typeof setTimeout> | undefined
    const obs = new ResizeObserver(() => {
      clearTimeout(t)
      t = setTimeout(() => window.dispatchEvent(new Event('resize')), 80)
    })
    obs.observe(el)
    return () => { clearTimeout(t); obs.disconnect() }
  }, [])

  const handlePublierClick = useCallback(() => {
    if (authLoading) return
    if (!user) { openAuthModal(); return }
    setFabOpen(true)
  }, [user, authLoading, openAuthModal])

  const handlePublishPick = useCallback((kind: 'event' | 'annonce' | 'commerce') => {
    setFabOpen(false)
    if (kind === 'event')      router.push('/ajouter')
    else if (kind === 'annonce') router.push('/annonces/nouvelle')
    else                       setCommerceFormOpen(true)
  }, [router])

  const fetchZoneConfig = useCallback(() => {
    fetch(slugTerritoire ? `/api/zone?territoire=${encodeURIComponent(slugTerritoire)}` : '/api/zone')
      .then(r => r.json())
      .then(data => {
        setZoneCentres(data.centres ?? [])
        setRayonAffichage(data.rayon_affichage ?? 0)
        try {
          localStorage.setItem(cleLocale('pdv-zone-connue', slugTerritoire, !!territoireVu?.par_defaut), JSON.stringify({
            centres: data.centres ?? [], rayon: data.rayon_affichage ?? 0,
          }))
        } catch {}
        if (data.carte_depart_lat && data.carte_depart_lng) {
          const pos = { lat: data.carte_depart_lat, lng: data.carte_depart_lng, zoom: data.carte_depart_zoom ?? 11 }
          try { localStorage.setItem(cleLocale('pdv-carte-depart', slugTerritoire, !!territoireVu?.par_defaut), JSON.stringify(pos)) } catch {}
          // La carte de depart est un DEFAUT : elle ne remplace pas une vue
          // qu'on vient de rendre a l'utilisateur.
          if (!vueRestaureeRef.current) setVueARestaurer(pos)
        }
      })
      .catch(() => {})
      .finally(() => setZoneLoaded(true))
    // Le territoire fait partie de la requete : changer de ville doit relire
    // ses centres et son rayon, sinon la carte resterait cadree sur l'autre.
  }, [slugTerritoire])

  useLayoutEffect(() => {
    const update = () => setScreenH(window.innerHeight)
    update()
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])

  // After login (null → user) — restore la page d origine pour les flows
  // synchrones (signInWithPassword via AuthModal sur une fiche).
  // Pour OAuth, le callback redirige deja directement vers `next` via l URL,
  // donc cet effect ne fait rien (returnTo est null en sessionStorage).
  useEffect(() => {
    // Une session déjà là au montage (rétablie, ou revenue par OAuth avec
    // ?next=) n'est pas une connexion faite ICI : on ne redirige pas, et on
    // jette un « retour » resté en attente. Sans ça, revenir sur l'accueil
    // après s'être connecté depuis Bons plans rechargeait toute la page vers
    // Bons plans.
    if (user && !prevUserRef.current && !vuDeconnecteRef.current) {
      try { sessionStorage.removeItem('pdv-return-to'); sessionStorage.removeItem('pdv-login-pending') } catch { /* stockage indisponible */ }
    }
    if (user && !prevUserRef.current && vuDeconnecteRef.current) {
      try {
        const returnTo = sessionStorage.getItem('pdv-return-to')
        const wasPending = sessionStorage.getItem('pdv-login-pending')
        sessionStorage.removeItem('pdv-return-to')
        sessionStorage.removeItem('pdv-login-pending')
        // Si returnTo specifique != URL courante -> reload sur la cible
        if (returnTo && returnTo !== window.location.pathname + window.location.search) {
          window.location.href = returnTo
          return
        }
        // Si pas de returnTo specifique mais pending : on basculait avant sur
        // 'profil'. Ne fait sens que si l user vient de l onglet Profil
        // (LoginView). Pour eviter de l envoyer sur Profil depuis une fiche,
        // on ne bascule que si navTab est deja accueil (et que le user a
        // cliqué LoginView via la bottom-nav profil sans loggé).
        if (wasPending && !returnTo) {
          // No-op : la BottomNav reflete deja l onglet courant, et ProfilView
          // se met a jour automatiquement quand user devient defini.
        }
      } catch {}
    }
    prevUserRef.current = user
  }, [user])

  // Restore navigation state on back-navigation from event page
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem('pdv-nav-state')
      if (!saved) return
      sessionStorage.removeItem('pdv-nav-state')
      const s = JSON.parse(saved)
      if (s.filtres)    setFiltres(s.filtres)
      if (s.sheetMode)  setSheetMode(s.sheetMode)
      const z = s.zoneCarte
      if (z && [z.n, z.s, z.e, z.o].every(v => typeof v === 'number' && Number.isFinite(v))) setZoneCarte(z)
      if (s.appMode) setAppMode(s.appMode as 'agenda' | 'annuaire')
      if (s.selectedProducerId) setSelectedProducerId(s.selectedProducerId)
      if (s.selectedId) {
        setSelectedId(s.selectedId)
        setRestoreToId(s.selectedId)
        // Au retour d'une fiche event : force vue carte (sinon navTab reste à
        // 'accueil' et les FAB / boutons map disparaissent). Si l'user voulait
        // le Hub, il a son onglet pour y retourner.
        setNavTab('carte')
        // Centre aussi la map sur la dernière position si dispo
        if (s.mapLat != null && s.mapLng != null) {
          setVueARestaurer({ lat: s.mapLat, lng: s.mapLng, zoom: s.mapZoom })
        }
      } else if (s.mapLat != null && s.mapLng != null) {
        setVueARestaurer({ lat: s.mapLat, lng: s.mapLng, zoom: s.mapZoom })
      }
      if (s.mapLat != null && s.mapLng != null) { vueRestaureeRef.current = true; setVueRestauree(true) }
    } catch {}
  }, []) // mount only

  // Nettoyage défensif au démarrage — évite les états bloquants sur cold restart
  useEffect(() => {
    try {
      const nav = sessionStorage.getItem('pdv-nav-state')
      if (nav) {
        const parsed = JSON.parse(nav)
        // Si la clé existe mais est invalide/vieille, on la purge
        if (!parsed || typeof parsed !== 'object') sessionStorage.removeItem('pdv-nav-state')
      }
    } catch {
      sessionStorage.removeItem('pdv-nav-state')
    }
  }, [])

  // ──────────────────────────────────────────────────────────────────────
  // MIROIR URL ↔ état (sous-étape 5.1)
  //
  // L'URL devient un miroir de l'écran courant + filtres → refresh ou
  // partage de lien restaurent le bon écran SANS recharger ni démonter.
  // Pattern history.replaceState (pas router.push) → aucune nav Next,
  // aucun remount. Même approche que le ?tab= déjà en place sur /profil.
  //
  // Champs sync :
  //   ?mode=hub|agenda|annuaire   (showHub + appMode combinés)
  //   ?cat=concert,marche         (filtres.categories en CSV)
  //   ?quand=cette_semaine        (filtres.quand si != 'toujours')
  //   ?ann=producteurs            (annuaireTab=0, omis si commerces — défaut)
  //   ?prodcat=legumes,fruits     (selectedCats en CSV, mode annuaire only)
  //   ?q=texte                    (producerSearch ou etabSearch selon ann)
  //
  // URL > sessionStorage : si ?mode= explicit, on l'applique. Sinon les
  // autres useEffect (sessionStorage / pdv-nav-state) restent maîtres.
  // ──────────────────────────────────────────────────────────────────────

  // 1) RESTAURATION depuis URL au MOUNT (URL prend priorité si présente)
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search)

    if (!sp.has('mode')) return  // pas d'URL state → laisse sessionStorage faire

    const mode = sp.get('mode')
    if (mode === 'agenda') {
      setAppMode('agenda')
      // ?tab= a la priorité : il décrit l'onglet, ?mode décrit la carte. Sans
      // cette garde, revenir sur Le village puis rafraîchir renvoyait sur la
      // carte, puisque la synchronisation écrit toujours ?mode=agenda.
      if (sp.get('tab') !== 'village') setNavTab('carte')
      // « Voir sur la carte » depuis une page d'entrée (« Que faire à
      // Ganges ») : même effet que le bouton de la liste. Lu une fois, puis
      // effacé de l'adresse par la synchronisation ci-dessous.
      const evt = sp.get('evt')
      if (evt) { setSelectedId(evt); setSheetMode('half') }
      // La carte de Noël (liens de la page /agenda/<territoire>/noel).
      if (sp.get('noel') === '1') setModeNoel(true)
    } else if (mode === 'annuaire') {
      setAppMode('annuaire')
      if (sp.get('tab') !== 'village') setNavTab('carte')
    }

    // Filtres agenda
    const cat   = sp.get('cat')
    const quand = sp.get('quand')
    const date  = sp.get('date')
    if (cat || quand || date) {
      setFiltres(prev => ({
        categories: cat
          ? (cat.split(',').filter(Boolean) as import('@/lib/types').Categorie[])
          : prev.categories,
        quand: (quand as import('@/lib/types').FiltreQuand) ?? prev.quand,
        date: /^\d{4}-\d{2}-\d{2}$/.test(date ?? '') ? date : prev.date ?? null,
        dateFin: /^\d{4}-\d{2}-\d{2}$/.test(sp.get('fin') ?? '') ? sp.get('fin') : prev.dateFin ?? null,
      }))
    }

    // La carte de Noël s'ouvre toujours sur « Quand : Tout », et sur « Tout »
    // ou la catégorie demandée — jamais sur un filtre resté d'avant.
    if (mode === 'agenda' && sp.get('noel') === '1') {
      setFiltres(f => ({ categories: cat ? f.categories : [], quand: 'toujours', date: null }))
    }

    // Onglet + filtres annuaire — défaut = commerces (1) si ?ann absent.
    // Producteurs (0) ne s'active QUE si ?ann=producteurs explicite.
    const ann = sp.get('ann')
    const annTabFromUrl = ann === 'producteurs' ? 0 : 1
    if (ann === 'producteurs') setAnnuaireTab(0)
    else if (ann === 'commerces') setAnnuaireTab(1)
    // ann absent → on ne set rien, le useState défaut (1 = commerces) s'applique

    const prodcat = sp.get('prodcat')
    if (prodcat) setSelectedCats(prodcat.split(',').filter(Boolean) as ProduitCategorie[])

    // Recherche selon l'onglet annuaire courant (déduit depuis l'URL)
    const q = sp.get('q')
    if (q) {
      // Agenda : le filtre texte des événements (« Voir tout » de la recherche).
      if (mode === 'agenda')        setSearchQuery(q)
      else if (annTabFromUrl === 0) setProducerSearch(q)
      else                          setEtabSearch(q)
    }
  }, [])

  // 2) SYNC état → URL (replaceState, miroir non bloquant)
  useEffect(() => {
    const sp = new URLSearchParams()
    // L'onglet Village doit survivre à un rafraîchissement : ?mode ne décrit
    // que la carte, il ne peut pas le porter.
    if (navTab === 'village') sp.set('tab', 'village')
    const mode = appMode
    sp.set('mode', mode)

    if (mode === 'agenda') {
      if (filtres.categories.length > 0) sp.set('cat', filtres.categories.join(','))
      if (filtres.quand !== 'toujours')  sp.set('quand', filtres.quand)
      if (filtres.date)                  sp.set('date', filtres.date)
      if (filtres.date && filtres.dateFin) sp.set('fin', filtres.dateFin)
      if (modeNoel)                      sp.set('noel', '1')
    } else if (mode === 'annuaire') {
      // Commerces = défaut → on omet ?ann pour garder l'URL propre.
      // Producteurs = non-défaut → on l'annote explicitement.
      if (annuaireTab === 0) sp.set('ann', 'producteurs')
      if (annuaireTab === 0 && selectedCats.length > 0) sp.set('prodcat', selectedCats.join(','))
      const q = (annuaireTab === 0 ? producerSearch : etabSearch).trim()
      if (q) sp.set('q', q)
    }

    // Préserve les autres query params éventuels (?tab=, etc. utilisés par d'autres flows)
    const current = new URLSearchParams(window.location.search)
    current.forEach((v, k) => {
      if (k !== 'mode' && k !== 'cat' && k !== 'quand' && k !== 'ann' && k !== 'prodcat' && k !== 'q' && k !== 'tab' && k !== 'evt' && k !== 'noel') {
        sp.set(k, v)
      }
    })

    const search = sp.toString()
    const newUrl = window.location.pathname + (search ? `?${search}` : '')
    if (window.location.pathname + window.location.search !== newUrl) {
      window.history.replaceState(window.history.state, '', newUrl)
    }
  }, [appMode, filtres, annuaireTab, selectedCats, producerSearch, etabSearch, navTab, modeNoel])

  /* Ménage des événements passés (/api/admin/cleanup) — aucun cron ne le fait,
     il passe quand un admin ouvre l'app. Il partait pour TOUT le monde et la
     route, gardée, répondait 403 dans la console de chaque visiteur. Une fois
     par session, et seulement pour un admin. */
  useEffect(() => {
    if (!isAdmin) return
    try { if (sessionStorage.getItem('pdv-cleanup-fait')) return; sessionStorage.setItem('pdv-cleanup-fait', '1') } catch { /* stockage indisponible */ }
    ;(async () => {
      const { data: { session } } = await supabase.auth.getSession()
      const tk = session?.access_token
      if (!tk) return
      fetch('/api/admin/cleanup', { method: 'POST', headers: { Authorization: `Bearer ${tk}` } }).catch(() => {})
    })()
  }, [isAdmin])

  /*
   * LES RÉGLAGES DE LA PAGE, EN UNE SEULE LECTURE.
   *
   * Cinq clés lues une par une faisaient dix allers-retours en 4G (chaque
   * lecture Supabase est précédée d'une vérification CORS), et se relisaient
   * à chaque changement de territoire. Elles sont globales et ne bougent
   * qu'au geste d'un admin : une lecture au montage suffit.
   *
   * Une clé absente garde son défaut historique : Google,
   * feuille qui descend, liste qui ne suit pas, regroupement normal.
   */
  useEffect(() => {
    supabase.from('config').select('key, value')
      .in('key', ['map_provider', CLE_CONFIG_LISTE_SUIT, 'carte_feuille_descend', CLE_CONFIG_REGROUPEMENT, 'carte_apercu_doigt'])
      .then(({ data }) => {
        const v = new Map(((data ?? []) as { key: string; value: string | null }[]).map(r => [r.key, r.value]))
        setMapProvider(v.get('map_provider') === 'maplibre' ? 'maplibre' : 'google')
        setListeSuitTous(v.get(CLE_CONFIG_LISTE_SUIT) === 'tous')
        setFeuilleDescend(v.get('carte_feuille_descend') !== 'false')
        setRegroupement(lireCran(v.get(CLE_CONFIG_REGROUPEMENT) ?? undefined))
        setApercuTous(v.get('carte_apercu_doigt') === 'tous')
      })
  }, [])

  // Zone perso + écoute des changements admin. Au montage seulement : le
  // rechargement de la zone au changement de territoire est l'affaire de
  // l'effet suivant (ici, il la relisait une seconde fois).
  const fetchZoneConfigRef = useRef(fetchZoneConfig)
  fetchZoneConfigRef.current = fetchZoneConfig
  useEffect(() => {
    // Charger zone user depuis localStorage
    try {
      const saved = localStorage.getItem('pdv-zone-user')
      if (saved) {
        const z = JSON.parse(saved as string)
        setUserRayon(z.rayon ?? RAYON_DEFAUT)
        setUserVille(z.nom ?? '')
        setUserCentre({ lat: z.lat, lng: z.lng, nom: z.nom ?? '' })
        setUserZoneTerritoire(typeof z.territoire === 'string' ? z.territoire : null)
        setUserZoneActive(true)
      }
    } catch {}

    // Recharger la zone si l'admin la modifie (même onglet/session)
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'pdv-zone-updated') fetchZoneConfigRef.current()
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  /*
   * Changer de territoire relit sa zone. `fetchZoneConfig` depend deja du
   * slug, donc sa nouvelle identite suffit a declencher — mais l'ecrire ici
   * rend l'intention lisible plutot que de la laisser dans une dependance.
   *
   * Pas avant que le territoire soit connu : la lecture sans territoire
   * partait pour rien, aussitôt refaite avec.
   */
  useEffect(() => { if (territoirePret) fetchZoneConfig() }, [fetchZoneConfig, territoirePret])

  /* Changer de ville vide la liste : on ne garde pas sous les yeux les
     evenements de l'autre territoire le temps que les siens arrivent. */
  useEffect(() => { setAllEvenements([]); setPromoEventsData([]) }, [slugTerritoire])

  /*
   * Les caches locaux du territoire regarde, relus a chaque bascule.
   *
   * La camera surtout : sans ca, passer sur Pau gardait la vue cevenole et
   * le marqueur de Pau restait a huit cents kilometres hors de l'ecran — on
   * concluait que l'evenement n'etait pas la, alors qu'il etait bien servi.
   */
  useEffect(() => {
    const pd = !!territoireVu?.par_defaut
    try {
      const z = JSON.parse(localStorage.getItem(cleLocale('pdv-zone-connue', slugTerritoire, pd)) || '{}')
      setZoneCentres(z.centres ?? [])
      setRayonAffichage(z.rayon ?? null)
      // La zone connue de CE territoire suffit pour afficher : la lecture
      // réseau, partie en même temps, la remplacera si un admin l'a changée.
      // (Seulement territoire nommé : avant, la clé lue n'est pas la sienne.)
      if (slugTerritoire && Array.isArray(z.centres) && typeof z.rayon === 'number') setZoneLoaded(true)
    } catch { setZoneCentres([]); setRayonAffichage(null) }
    try {
      const v = localStorage.getItem(cleLocale('pdv-carte-depart', slugTerritoire, pd))
      setVueARestaurer(v ? JSON.parse(v) : null)
    } catch { setVueARestaurer(null) }
    // Le nom de ville du panneau suit le territoire : laisser « ganges » en
    // vue Pau laisse croire que le reglage s'applique.
    try {
      const zu = JSON.parse(localStorage.getItem('pdv-zone-user') || 'null')
      const sienne = zu && (zu.territoire ? zu.territoire === slugTerritoire : pd)
      if (!sienne) setUserVille('')
    } catch { /* rien a corriger */ }
  }, [slugTerritoire, territoireVu?.par_defaut])

  // SWR sur /api/agenda — clé inclut les filtres (cat + quand + date)
  // pour que chaque combinaison ait sa propre entrée cache. Le retour sur la
  // page (quitter / revenir) sert depuis cache mémoire SWR instantanément,
  // puis revalide en fond (revalidateOnFocus hérité du SWRProvider global).
  const agendaKey = useMemo(() => {
    // L'agenda part dès que le territoire est connu, EN MÊME TEMPS que la
    // zone : il l'attendait avant, un aller-retour de plus en 4G. Ce qui ne
    // doit pas précéder la zone, c'est l'AFFICHAGE (sans rayon, la liste
    // montrerait tout jusqu'à 700 km) — voir la synchro plus bas.
    if (!territoirePret) return null
    const params = new URLSearchParams()
    if (filtres.categories.length > 0) params.set('cat', filtres.categories.join(','))
    params.set('quand', filtres.quand)
    // Date précise du calendrier : prime sur `quand` côté API, et donne sa
    // propre entrée de cache CDN. `fin` : la période (calendrier ordinateur).
    if (filtres.date) params.set('date', filtres.date)
    if (filtres.date && filtres.dateFin) params.set('fin', filtres.dateFin)
    if (slugTerritoire) params.set('territoire', slugTerritoire)
    return `/api/agenda?${params.toString()}`
  }, [filtres, territoirePret, slugTerritoire])

  const { data: agendaData, isLoading: agendaLoadingRaw, mutate: mutateAgenda } = useSWR(agendaKey)

  /*
   * La MÊME clé, sans le filtre de catégorie.
   *
   * La colonne de filtres du bureau annonce, derrière chaque catégorie, le
   * nombre d'événements qu'elle contient. Elle ne peut pas le lire dans
   * `agendaData` : celui-ci est déjà filtré par l'API, si bien qu'en
   * choisissant « Concert » toutes les autres catégories tombaient à zéro —
   * la colonne se vidait à chaque clic et on ne pouvait plus rien viser.
   *
   * Tant qu'aucune catégorie n'est choisie, cette clé est identique à
   * `agendaKey` : SWR les met en commun et il n'y a pas une requête de plus.
   * La requête ne part que lorsqu'une catégorie est active — et elle est
   * alors déjà en cache, puisque « Tout » est l'état d'arrivée sur la carte.
   */
  const agendaKeyToutesCats = useMemo(() => {
    if (!territoirePret) return null
    const params = new URLSearchParams()
    params.set('quand', filtres.quand)
    if (filtres.date) params.set('date', filtres.date)
    if (filtres.date && filtres.dateFin) params.set('fin', filtres.dateFin)
    if (slugTerritoire) params.set('territoire', slugTerritoire)
    return `/api/agenda?${params.toString()}`
  }, [filtres.quand, filtres.date, filtres.dateFin, territoirePret, slugTerritoire])

  const { data: agendaToutesCatsData } = useSWR(agendaKeyToutesCats)

  // Sync des states existants depuis agendaData (le rendu utilise les states
  // legacy → minimisation du diff dans la grosse page.tsx).
  useEffect(() => {
    if (!agendaData) return
    // La zone d'abord : sans elle, rien ne borne la liste (cf. agendaKey).
    if (!zoneLoaded) return
    /*
     * ON REFUSE LA REPONSE D'UNE AUTRE VILLE.
     *
     * SWR est regle en `keepPreviousData` : en basculant de territoire, il
     * continue de servir les evenements du precedent pendant qu'il revalide.
     * La zone, elle, arrive par un fetch simple, donc plus vite — et on se
     * retrouvait a mesurer quatre cents evenements cevenols contre le rayon
     * de Pau. Resultat : « zero evenement », durablement, alors que tout
     * etait juste de chaque cote.
     *
     * L'agenda dit desormais quel territoire il a servi. Tant que ce n'est
     * pas celui qu'on regarde, on attend.
     */
    const slugServi = (agendaData.territoire as { slug?: string } | null)?.slug ?? null
    if (slugTerritoire && slugServi && slugServi !== slugTerritoire) return
    setAllEvenements((agendaData.evenements as EvenementCard[]) ?? [])
    setPromoEventsData((agendaData.promoEvents as EvenementCard[]) ?? [])
    setSplashFeaturedEvents((agendaData.splashFeatured as EvenementCard[]) ?? [])
  }, [agendaData, slugTerritoire, zoneLoaded])

  // Loading initial : tant que SWR n'a pas remonté de data ET qu'on est en train
  // de fetcher, on affiche le loader. Au retour (cache hit), data est déjà là
  // → pas de loader, affichage instantané. Un agenda arrivé avant la zone
  // garde aussi le loader : il n'est pas encore affichable.
  useEffect(() => {
    setLoading(agendaKey !== null && ((agendaLoadingRaw && !agendaData) || (!!agendaData && !zoneLoaded)))
  }, [agendaKey, agendaLoadingRaw, agendaData, zoneLoaded])

  // Sheet full → active le mode liste ; sheet réduite → revient en carte
  // Exception : sur le hub ou les onglets statiques, on ne touche pas au navTab
  useEffect(() => {
    if (sheetMode !== 'full') {
      setNavTab(prev => (prev === 'profil' || prev === 'favoris' || prev === 'notifs' || prev === 'accueil' || prev === 'village') ? prev : 'carte')
    }
  }, [sheetMode])

  /*
   * Taper une punaise ne replie plus la feuille.
   *
   * Ce repli n'existait que parce que le recadrage était faux : la carte
   * amenait la punaise au centre de son div, c'est-à-dire derrière la liste,
   * et descendre la feuille était le seul moyen de la revoir. Il se jouait en
   * plus APRÈS la visée — celle-ci cadrait pour la position d'alors, la
   * feuille bougeait ensuite, et la vignette finissait beaucoup trop haut.
   *
   * La carte vise maintenant le milieu de la fenêtre qui lui reste, à la
   * position où la feuille se trouve. Il n'y a plus rien à replier.
   */

  /*
   * UNE ZONE PERSONNELLE N'A COURS QUE DANS SON TERRITOIRE.
   *
   * Elle prime sur les centres du territoire — c'est son role. Mais 45 km
   * autour de Ganges, appliques en vue Pau, effacent tout : l'evenement etait
   * bien servi par l'API et disparaissait a l'ecran. Hors de son territoire,
   * on l'ignore et on reprend les centres de celui qu'on regarde.
   *
   * Une zone enregistree avant le multi-territoire n'a pas de slug : elle vaut
   * pour le territoire par defaut, ou elle a forcement ete posee.
   */
  const zonePersoActive = userZoneActive && (
    userZoneTerritoire ? userZoneTerritoire === territoireVu?.slug : !!territoireVu?.par_defaut
  )

  /*
   * DEUX PÉRIMÈTRES QUI S'ADDITIONNENT (27/11/2026, demande de Gaëtan).
   *
   * Le périmètre ADMIN (rayon d'affichage du territoire autour de ses
   * centres, « Outils zone géo ») est la limite de TOUT LE MONDE. La zone
   * perso de chacun (réglage de la carte, sur son téléphone) ne fait que
   * restreindre à l'intérieur : un curseur à 200 km ne montre rien au-delà
   * de la limite admin. Avant, la zone perso REMPLAÇAIT la limite admin.
   *
   * SANS CENTRE CONNU, UN PÉRIMÈTRE NE FILTRE PAS — on ne retombe PAS sur
   * Ganges. L'ancien repli mesurait depuis Ganges dès qu'aucun centre n'était
   * chargé. En vue Pau, pendant la seconde où la zone arrive, cela effaçait
   * tout. Et si la requête échouait, l'écran restait vide pour toujours en
   * annonçant « zéro événement ». Montrer trop large un instant vaut mieux
   * que montrer faux.
   */
  const dansLesZones = useCallback((lat: number, lng: number) => {
    const admin = rayonAffichage ?? 0
    if (admin > 0 && zoneCentres.length > 0
        && !zoneCentres.some(c => haversineKm(lat, lng, c.lat, c.lng) <= admin)) return false
    if (zonePersoActive) {
      const centres = userCentre ? [userCentre] : zoneCentres
      if (userRayon > 0 && centres.length > 0
          && !centres.some(c => haversineKm(lat, lng, c.lat, c.lng) <= userRayon)) return false
    }
    return true
  }, [rayonAffichage, zoneCentres, zonePersoActive, userRayon, userCentre])

  // Filtre zone — la même règle sert à la liste affichée et à celle qui
  // nourrit les compteurs, pour qu'elles ne puissent pas diverger.
  const garderDansLaZone = useCallback((liste: EvenementCard[]) => liste.filter(e => {
    const lat = e.lieux?.lat
    const lng = e.lieux?.lng
    if (lat == null || lng == null) return true
    return dansLesZones(lat, lng)
  }), [dansLesZones])

  // Filtre zone appliqué sur la liste complète — recalculé à chaque changement de zone
  // En mode Noël, seuls les rendez-vous de Noël restent — liste, points et compteurs.
  const garderNoel = useCallback((liste: EvenementCard[]) =>
    modeNoel ? liste.filter(e => idsNoel.has(e.id)) : liste, [modeNoel, idsNoel])
  const evenementsZone = useMemo(
    () => garderNoel(garderDansLaZone(allEvenements)),
    [allEvenements, garderDansLaZone, garderNoel],
  )

  /** Toutes catégories confondues : sert UNIQUEMENT aux compteurs. */
  const evenementsZoneToutesCats = useMemo(() => {
    /*
     * MEME GARDE QUE POUR LA LISTE PRINCIPALE, et elle manquait ici.
     *
     * Cette seconde liste nourrit les compteurs par categorie et la colonne
     * de gauche sur ordinateur. Faute de ce controle, elle recevait les
     * evenements du territoire precedent — gardes par SWR en
     * `keepPreviousData` — et les mesurait contre le rayon du nouveau : sur
     * grand ecran, toute l'app annoncait « 0 evenement » alors que la version
     * telephone, elle, en montrait bien un.
     */
    const servi = (agendaToutesCatsData?.territoire as { slug?: string } | null)?.slug ?? null
    if (slugTerritoire && servi && servi !== slugTerritoire) return []
    return garderNoel(garderDansLaZone((agendaToutesCatsData?.evenements as EvenementCard[]) ?? []))
  }, [agendaToutesCatsData, garderDansLaZone, garderNoel, slugTerritoire])

  // Filtre texte appliqué après tous les autres filtres
  const evenements = useMemo(() => {
    if (!searchQuery.trim()) return evenementsZone
    // Meme tolerance que l'annuaire : accents, mot a mot, debut commun. Sans
    // elle, « equitherapie » ne trouvait pas « Equitherapie », et « concert
    // ganges » ne trouvait rien du tout faute d'etre un morceau exact.
    return evenementsZone.filter(e =>
      correspond([e.titre, e.lieux?.commune, e.lieux?.nom, e.categorie], searchQuery))
  }, [evenementsZone, searchQuery])

  // Promoted events bypass user category/date filters — fetched independently
  const maxEventsLegacy = useMemo(() => promoEventsData.filter(e => e.promotion === 'max'), [promoEventsData])
  // Bandeau shows all promoted events (both pro and max)
  const proEvents = useMemo(() => promoEventsData.filter(e => e.promotion === 'pro' || e.promotion === 'max'), [promoEventsData])

  // Splash : featured_slots slot='splash' (override) > fallback legacy promotion='max'
  const splashEvents = splashFeaturedEvents.length > 0 ? splashFeaturedEvents : maxEventsLegacy

  const handleNavTab = (tab: NavTab) => {
    setSplashOpen(false)   // toute navigation ferme le splash éditorial
    if (tab === 'bonsplans') { router.push('/promotions'); return }
    if (tab === 'annonces')  { router.push('/annonces'); return }
    if (tab === 'accueil')   { setNavTab('village'); return }   // legacy (retour notifs…) → Village
    if (tab === 'profil')  { setNavTab('profil');  return }
    if (tab === 'favoris') { setNavTab('favoris'); return }
    if (tab === 'notifs')  { setNavTab('notifs');  return }
    if (tab === 'village') { setNavTab('village'); return }
    setNavTab(tab)   // carte
    if (tab === 'carte') setSheetMode('half')
  }

  // Handlers tuiles du hub
  const enterAgenda = () => {
    setModeNoel(false)
    setAppMode('agenda')
    setNavTab('carte')
    setSheetMode('half')
  }
  const enterAgendaToday = () => {
    setModeNoel(false)
    setAppMode('agenda')
    // `date: null` indispensable : une date précise restée active primerait
    // sur `quand` et la tuile "Aujourd'hui" n'afficherait pas aujourd'hui.
    setFiltres(f => ({ ...f, quand: 'aujourd_hui', date: null }))
    setNavTab('carte')
    setSheetMode('full') // sheet plein pour voir la liste filtrée
  }
  const handleViewOnMap = (id: string) => {
    setSelectedId(id)
    setNavTab('carte')
    setSheetMode('half')
  }

  // "Voir tout sur la carte" depuis la modale recherche globale
  const handleSearchViewAll = useCallback((kind: SearchKind, query: string) => {
    setSelectedId(null)
    setNavTab('carte')
    setSheetMode('half')
    if (kind === 'evenement') {
      setAppMode('agenda')
      setSearchQuery(query)
    } else if (kind === 'etablissement') {
      setAppMode('annuaire')
      setAnnuaireTab(1)
      setSelectedEtabType(null)
      setEtabSearch(query)
    } else {
      setAppMode('annuaire')
      setAnnuaireTab(0)
      setProducerSearch(query)
    }
  }, [])

  // Produits réellement en dispo chez au moins un producteur — source des
  // pastilles de filtrage rapide sous la recherche. Calculé sur la liste BRUTE
  // (`producers`, pas `filteredProducers`) : sinon les pastilles s'effaceraient
  // au fur et à mesure qu'on filtre, et on ne pourrait plus en changer.
  // Regroupement sur la forme normalisée (« Tomates » et « tomates » = 1 seule
  // pastille), en gardant la première orthographe rencontrée pour l'affichage.
  const availableProducts = useMemo(() => {
    const counts = new Map<string, { nom: string; count: number }>()
    producers.forEach(p => {
      const seen = new Set<string>()   // un producteur ne compte qu'une fois par produit
      ;(p.produits_disponibles ?? []).forEach(pr => {
        const label = pr.nom?.trim()
        if (!label) return
        const key = normSearch(label)
        if (seen.has(key)) return
        seen.add(key)
        const cur = counts.get(key)
        if (cur) cur.count++
        else counts.set(key, { nom: label, count: 1 })
      })
    })
    return Array.from(counts.values())
      .sort((a, b) => b.count - a.count || a.nom.localeCompare(b.nom, 'fr'))
      .slice(0, 12)
  }, [producers])

  const availableProducerCats = useMemo(() => {
    const s = new Set<ProduitCategorie>()
    producers.forEach(p => p.produit_categories.forEach(c => s.add(c)))
    return s
  }, [producers])

  // Recherche producteurs : nom + commune + noms des produits DISPONIBLES.
  // normSearch → insensible à la casse ET aux accents (`epinard` trouve
  // `Épinards`). C'est la seule source de vérité du filtre : la liste du
  // BottomSheet et les punaises de la carte consomment toutes deux ce tableau,
  // donc elles ne peuvent plus diverger.
  const filteredProducers = useMemo(() => {
    return producers
      .filter(p => selectedCats.length === 0 || selectedCats.some(c => p.produit_categories.includes(c)))
      .filter(p => {
        const q = normSearch(producerSearch.trim())
        if (!q) return true
        return (
          correspond(
            [p.nom, p.commune, ...(p.produits_disponibles ?? []).map(pr => pr.nom)],
            producerSearch)
        )
      })
  }, [producers, selectedCats, producerSearch])

  /**
   * Les producteurs AVANT le filtre de catégorie : la seule liste qui puisse
   * dire ce qu'il y a derrière les catégories qu'on n'a pas choisies. La
   * recherche texte, elle, reste appliquée — quand on cherche « chèvre », les
   * compteurs doivent parler de ce qu'on cherche.
   */
  const producteursZoneToutesCats = useMemo(() => {
    const q = normSearch(producerSearch.trim())
    if (!q) return producers
    return producers.filter(p =>
      correspond(
        [p.nom, p.commune, ...(p.produits_disponibles ?? []).map(pr => pr.nom)],
        producerSearch),
    )
  }, [producers, producerSearch])

  // Bandeau "à la une" dérivé de la liste FILTRÉE : sinon il continue de
  // pousser des producteurs hors recherche/catégorie pendant qu'on cherche.
  const featuredProducers = useMemo(() => filteredProducers.filter(p => p.is_featured), [filteredProducers])

  const filteredEtablissements = useMemo(() => {
    // Même règle que pour les événements (dansLesZones) : limite admin pour
    // tous, zone perso à l'intérieur.
    // Quand l'user fait une recherche active → ignore le filtre zone/rayon
    // (il cherche un nom précis, doit pouvoir trouver même hors zone)
    const hasActiveSearch = etabSearch.trim().length > 0

    return etablissements
      .filter(e => {
        if (hasActiveSearch) return true
        if (e.lat == null || e.lng == null) return true
        return dansLesZones(e.lat, e.lng)
      })
      .filter(e => {
        if (!hasActiveSearch) return true
        // Tolerante : accents, mot a mot, et debut commun — « equitherapeute »
        // doit trouver « Equitherapie ». Le type et la description courte sont
        // fouilles aussi : on cherche souvent un metier, pas une enseigne.
        return correspond([e.nom, e.commune, e.type, e.description_courte], etabSearch)
      })
      // Le meilleur d'abord : trouver la fiche en quatrieme position revient
      // presque a ne pas la trouver.
      .sort((a, b) => {
        if (!hasActiveSearch) return 0
        const sa = scoreCorrespondance(a.nom, [a.nom, a.commune, a.type, a.description_courte], etabSearch)
        const sb = scoreCorrespondance(b.nom, [b.nom, b.commune, b.type, b.description_courte], etabSearch)
        return sb - sa || a.nom.length - b.nom.length
      })
  }, [etablissements, etabSearch, dansLesZones])

  /**
   * Les commerces de la zone, TOUS TYPES confondus : c'est la seule liste qui
   * puisse dire combien il y en a derrière les types qu'on n'a pas choisis.
   * Elle sert aux compteurs de la colonne de filtres, et à rien d'autre.
   */
  const etablissementsZoneTousTypes = filteredEtablissements

  /** Ce que la carte et la liste montrent vraiment : le type choisi. */
  const etablissementsAffiches = useMemo(
    () => (selectedEtabType
      ? filteredEtablissements.filter(e => e.type === selectedEtabType)
      : filteredEtablissements),
    [filteredEtablissements, selectedEtabType],
  )

  // ─────────────────────────────────────────────────────────────────────
  // Sous-étape 5.2 : overlays producteur/établissement → intercepting routes
  // Next.js (slot @modal au root layout). openProducer/openEtablissement
  // deviennent de simples router.push : le slot intercepte le soft-nav et
  // affiche la fiche par-dessus la home (children) — la home + sa carte
  // restent montées dessous → pas de remount.
  //
  // Refresh / lien direct sur /producteur/[id] ou /etablissement/[id] →
  // la vraie route prend le relais plein écran (SSR OpenGraph).
  //
  // Supprimé :
  //   - openProducerIdRef / openEtablissementIdRef
  //   - history.pushState hack
  //   - listener popstate dédié aux overlays + coordination HistoryTrap
  //   - closeProducer / closeEtablissement (router.back() côté fiche suffit)
  // ─────────────────────────────────────────────────────────────────────
  // { scroll: false } : Next ne scrolle pas la window au push → la home
  // (carte + sheet + listes) reste visuellement figée pendant que le shell
  // modal s'ouvre par-dessus. Au retour (close modal), aucun re-scroll
  // non plus → scroll interne préservé comme avec l'ancien overlay.
  const openProducer      = useCallback((id: string) => router.push(`/producteur/${id}`,    { scroll: false }), [router])
  const openEtablissement = useCallback((id: string) => router.push(`/etablissement/${id}`, { scroll: false }), [router])

  const handleViewProducerOnMap = (id: string) => {
    const p = producers.find(x => x.id === id)
    setSelectedProducerId(id)
    setNavTab('carte')
    setSheetMode('half')
    if (p?.lat && p?.lng) setLieuAViser({ lat: p.lat, lng: p.lng, zoom: ZOOM_FICHE, cle: id, avecVignette: true })
  }

  // Symétrique du précédent pour les établissements. On cherche la fiche dans
  // la liste AFFICHÉE (résultats de recherche live inclus) et non dans le seul
  // payload de l'API : sinon le bouton reste sans effet sur une fiche trouvée
  // par la recherche.
  const handleViewEtabOnMap = (id: string) => {
    const e = (displayedEtabs ?? etablissementsAffiches).find(x => x.id === id)
    setSelectedEtabId(id)
    setNavTab('carte')
    setSheetMode('half')
    if (e?.lat && e?.lng) setLieuAViser({ lat: e.lat, lng: e.lng, zoom: ZOOM_FICHE, cle: id, avecVignette: true })
  }

  /**
   * Retenir la vue en quittant la carte, pour la rendre au retour.
   *
   * Sans ca, revenir sur la carte depuis un autre onglet remonte une page
   * neuve : filtres par defaut, camera par defaut, et un cadrage automatique
   * sur l'englobant des evenements — jamais la ou on avait laisse la carte.
   *
   * On ecrit dans la meme boite que le retour de fiche, qui sait deja tout
   * relire. Et on s'efface devant elle : ouvrir une fiche demonte aussi la
   * page, mais elle a deja ecrit un etat plus riche (selection, position de
   * liste) qu'il ne faut pas remplacer par le notre.
   */
  const vuePourRetourRef = useRef<{ filtres: Filtres; sheetMode: 'peek'|'half'|'full'; appMode: 'agenda' | 'annuaire' }>({ filtres, sheetMode, appMode })
  vuePourRetourRef.current = { filtres, sheetMode, appMode }
  useEffect(() => () => {
    try {
      if (sessionStorage.getItem('pdv-nav-state')) return
      const cam = mapCameraRef.current
      if (!cam) return
      const v = vuePourRetourRef.current
      sessionStorage.setItem('pdv-nav-state', JSON.stringify({
        filtres: v.filtres, sheetMode: v.sheetMode, appMode: v.appMode,
        mapLat: cam.lat, mapLng: cam.lng, mapZoom: cam.zoom,
      }))
    } catch {}
  }, [])

  const saveNavForEvent = useCallback((id: string) => {
    try {
      sessionStorage.setItem('pdv-nav-state', JSON.stringify({
        // La hauteur RÉELLE de la feuille, pas 'peek' : on rend la vue telle
        // qu'elle a été quittée, sinon il faut tout redérouler au retour.
        filtres, sheetMode, selectedId: id,
        mapLat: mapCameraRef.current?.lat,
        mapLng: mapCameraRef.current?.lng,
        mapZoom: mapCameraRef.current?.zoom,
        zoneCarte,
      }))
    } catch {}
  }, [filtres, sheetMode, zoneCarte])


  const handleListStateRestored = useCallback(() => setRestoreToId(null), [])

  /** Fiche ouverte en fenêtre par-dessus la carte (bureau seulement). */
  const [eventModalId, setEventModalId] = useState<string | null>(null)
  // Fermer la fiche de la colonne (ordinateur) : retour à la liste, sans sélection.
  const fermerFicheCarte = useCallback(() => { setEventModalId(null); setSelectedId(null) }, [])

  const openEvent = useCallback((id: string) => {
    // Sur bureau, la fiche s'ouvre par-dessus : on ne quitte pas la carte,
    // donc il n'y a ni cadrage, ni filtres, ni position de liste à restaurer
    // au retour. Sur mobile, on change de page comme avant.
    // La fiche s'ouvre dans la colonne de gauche, et la carte met le lieu en
    // évidence (sélection : épingle agrandie, bulle « Lieu · Commune »).
    if (ecranBureau()) {
      setEventModalId(id)
      setSelectedId(id)
      return
    }
    saveNavForEvent(id)
    const connu = evenementsConnusRef.current.find(e => e.id === id)
    if (connu) retenirApercu(connu)
    // L'adresse avec le nom, directement : l'adresse nue ferait un détour
    // par la redirection.
    router.push(connu ? lienEvenement(connu) : `/evenement/${id}`)
  }, [saveNavForEvent, router])

  return (
    <div className="pcv-home" style={{ height: '100dvh', position: 'relative', overflow: 'hidden', backgroundColor: '#e8dece' }}>
      {voile !== 'parti' && (
        <div aria-hidden className="lpv-voile" style={{
          position: 'fixed', inset: 0, zIndex: 2147483000, backgroundColor: 'var(--creme)',
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 18,
          opacity: voile === 'fondu' ? 0 : 1, transition: 'opacity .35s ease',
          pointerEvents: voile === 'fondu' ? 'none' : 'auto',
        }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.svg" alt="" width={96} height={96} style={{ display: 'block', borderRadius: 22, boxShadow: '0 6px 18px rgba(178,61,18,0.22)' }} />
          {/* Même gabarit que les titres de rubrique actifs (.lpv-titre) :
              sans-serif très gras, début vert, dernier mot orange. */}
          <p style={{
            margin: 0, fontFamily: 'var(--font-body), sans-serif', fontWeight: 800, fontSize: 28,
            lineHeight: 1.15, letterSpacing: '-0.02em', textAlign: 'center', padding: '0 24px',
          }}>
            <span style={{ color: '#2D5A3D' }}>Bienvenue sur </span>
            <span style={{ color: '#C84B2F' }}>La Place</span>
          </p>
          <div className="lpv-voileBarre" />
        </div>
      )}


      {/* Modale "Bientôt disponible" */}
      {comingSoonLabel && (
        <ComingSoonModal label={comingSoonLabel} onClose={() => setComingSoonLabel(null)} />
      )}

      {/* Modale "Abonnement requis" — pitch Stripe direct */}
      {upgradePrompt && (
        <SubscriptionModal
          context={{ kind: 'feature', featureLabel: upgradePrompt.label, minPlan: upgradePrompt.plan }}
          onClose={() => setUpgradePrompt(null)}
          currentPlan={(profile?.plan as 'basic' | 'habitants' | 'pro') ?? 'basic'}
        />
      )}

      {/* Carte plein écran — zIndex:1 crée un stacking context, contient les z-index internes de Google Maps */}
      <div ref={mapWrapRef} className="pcv-mapWrap absolute inset-0" style={{ bottom: NAV_H, zIndex: 1 }}>
        {/* Bande invisible en haut — laisse passer le geste "tirer pour rafraîchir" */}
        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 40, zIndex: 5, pointerEvents: 'auto' }} />
        <MapView
          provider={mapProvider}
          /* En mode transport, la carte ne montre QUE la ligne : 274 marqueurs
             d'evenements par-dessus un trace de bus, on ne voit plus rien. */
          evenements={modeTransport || modeBonsPlans || appMode === 'annuaire' ? AUCUN_EVENEMENT : evenements}
          producers={!modeTransport && !modeBonsPlans && appMode === 'annuaire' && annuaireTab === 0 ? filteredProducers : AUCUN_PRODUCTEUR}
          selectedProducerId={selectedProducerId}
          onSelectProducer={setSelectedProducerId}
          onOpenProducer={openProducer}
          etablissements={
            modeBonsPlans ? etabsBonsPlans
            : !modeTransport && appMode === 'annuaire' && annuaireTab === 1 ? (displayedEtabs ?? etablissementsAffiches) : AUCUN_ETABLISSEMENT}
          selectedEtabId={selectedEtabId}
          onSelectEtab={setSelectedEtabId}
          onOpenEtablissement={modeBonsPlans ? ouvrirBonPlanDuCommerce : openEtablissement}
          vignettesBonsPlans={modeBonsPlans ? vignettesBonsPlans : null}
          selectedId={selectedId}
          onSelectEvent={setSelectedId}
          onDeselect={deselectionner}
          onOpenEvent={openEvent}
          restaurerVue={vueARestaurer}
          vueRestauree={vueRestauree}
          viserLieu={lieuAViser}
          onMapDragStart={onMapDragStart}
          onMapDragEnd={onMapDragEnd}
          sheetY={sheetY}
          sheetYRepos={sheetYRepos}
          panEnCoursRef={chuteDuPanEnCours}
          onBlocTropGrand={laisserLaPlaceALaVignette}
          onCameraIdle={noterCamera}
          onZoneVisible={listeSuitActive ? publierZoneCarte : null}
          regroupement={regroupement}
          transport={modeTransport && ligneTransport ? {
            arrets: arretsAffiches,
            traces: ligneTransport.traces,
            lignes: ligneTransport.lignes,
            couleur: '#2D5A3D',
            troncon,
            arretDepart: arretsRetenus.depart,
            arretArrivee: arretsRetenus.arrivee,
            // Tant qu'aucune ville n'est saisie, les arrets s'effacent : 377
            // pastilles blanches par-dessus dix lignes, ce n'est plus une carte.
            discret: !communesTransport.depart && !communesTransport.arrivee,
          } : null}
        />
      </div>

      {/* ─── Boutons carte — haut gauche + haut droite ─── */}
      {(() => {
        // showBtns : les fiches producteur/etab ouvertes ne sont plus
        // un state local — elles sont gérées par les intercepting routes.
        // Le slot @modal au layout masque les boutons via z-index.
        const showBtns = navTab === 'carte' && sheetMode !== 'full' && !searchOpen
        // V3 derived map mode (evt/etab/prod)
        const mapMode: 'evt' | 'etab' | 'prod' =
          appMode === 'agenda' ? 'evt' : annuaireTab === 1 ? 'etab' : 'prod'
        const setMapMode = (m: 'evt' | 'etab' | 'prod') => {
          setModeTransport(false)
          setModeBonsPlans(false)
          setModeNoel(false)
          if (m === 'evt') { setAppMode('agenda') }
          else { setAppMode('annuaire'); setAnnuaireTab(m === 'etab' ? 1 : 0) }
        }
        // Choisir « Noël » dans la molette : l'agenda, filtres remis sur « Tout ».
        const entrerNoel = () => {
          setModeTransport(false)
          setModeBonsPlans(false)
          setAppMode('agenda')
          setFiltres({ categories: [], quand: 'toujours', date: null })
          setModeNoel(true)
        }
        const IconeSapin = () => (
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 2 6.5 9h3L5 15h4.5L4 21h16l-5.5-6H19l-4.5-6h3z" /><path d="M12 21v1.5" />
          </svg>
        )
        const MODES = [
          { id: 'evt' as const, label: 'Événements' },
          { id: 'etab' as const, label: 'Commerces' },
          { id: 'prod' as const, label: 'Producteurs' },
        ]
        /* Mode « Transport » — bouton de repérage seulement, à ce stade.
           Il ne fait encore rien : c'est une maquette pour juger de sa place à
           côté des trois autres modes. Les données sont prêtes (GTFS liO du
           réseau régional, ligne 608 Montpellier–Ganges–Le Vigan : 98 arrêts
           tous géolocalisés, 89 courses, tracés inclus), la vue reste à
           construire. */
        const IconeBus = () => (
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor"
               strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 17V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v11" />
            <path d="M4 11h16" /><circle cx="8" cy="16" r="1.4" /><circle cx="16" cy="16" r="1.4" />
            <path d="M6 19v1.5" /><path d="M18 19v1.5" />
          </svg>
        )

        const FBTN: React.CSSProperties = { width: 38, height: 38, borderRadius: '50%', background: 'rgba(255,255,255,0.92)', backdropFilter: 'blur(8px)', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#1A1209', boxShadow: '0 2px 8px rgba(0,0,0,0.15)' }
        // Filtre texte actif (hérité de la recherche du hub) — chip visible et effaçable
        const activeSearch =
          mapMode === 'evt'  ? searchQuery   :
          mapMode === 'etab' ? etabSearch    :
                               producerSearch
        const clearActiveSearch = () => {
          if (mapMode === 'evt')       setSearchQuery('')
          else if (mapMode === 'etab') setEtabSearch('')
          else                         setProducerSearch('')
        }
        return (
          <>
            {/* Top bar bande blanche : rangée 1 = logo + infos · rangée 2 = filtres */}
            {showBtns && (
              <div className="pcv-homeTop" style={{ position: 'absolute', top: 0, left: 0, right: 0, zIndex: 200, display: 'flex', flexDirection: 'column', gap: 8, background: '#fff', padding: '8px 12px 10px', paddingTop: 'max(8px, env(safe-area-inset-top, 8px))', borderBottom: '1px solid #EDE8E0', boxShadow: '0 2px 10px rgba(0,0,0,0.06)' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <button
                    onClick={() => setSplashOpen(true)}
                    aria-label="Accueil La Place"
                    style={{ border: 'none', background: 'none', padding: 0, lineHeight: 0, cursor: 'pointer', flexShrink: 0 }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <LogoSite style={{ height: 38, width: 'auto', objectFit: 'contain', display: 'block' }} />
                  </button>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                    {/* La radio. Le composant decide seul s'il se pose :
                        module masque, ou rond decoche dans le hub, et il ne
                        rend rien. Il partage la requete du bloc du Village. */}
                    <RadioPastille />
                    {/* Partager l'application. Écrit en toutes lettres : une
                        icône seule se confond avec « partager cette page ». */}
                    <button
                      onClick={partagerApp}
                      aria-label="Partager l’application"
                      style={{
                        display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer',
                        height: 34, padding: '0 11px', borderRadius: 999,
                        background: '#F7F1E6', border: '1px solid #E6DCC8', color: '#2D5A3D',
                        fontFamily: 'var(--font-body), sans-serif', fontWeight: 800, fontSize: 12.5,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/>
                        <polyline points="16 6 12 2 8 6"/>
                        <line x1="12" y1="2" x2="12" y2="15"/>
                      </svg>
                      Partager
                    </button>
                    <button
                      onClick={() => setInfoOpen(true)}
                      aria-label="Infos / FAQ"
                      style={{ width: 38, height: 38, borderRadius: '50%', background: 'transparent', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#1A1209', cursor: 'pointer', flexShrink: 0 }}
                    >
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                        <circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>
                      </svg>
                    </button>
                  </div>
                </div>
                {/* La molette des modes : Événements au milieu, deux de chaque côté. */}
                <SelecteurModes
                  modes={[
                    { id: 'prod' as const, label: 'Producteurs' },
                    { id: 'etab' as const, label: 'Commerces' },
                    { id: 'evt' as const, label: 'Événements' },
                    // La carte de Noël, en saison (cf. modeNoel).
                    ...(noelDisponible || modeNoel ? [{ id: 'noel' as const, label: 'Noël', icone: <IconeSapin /> }] : []),
                    { id: 'bonsplans' as const, label: 'Bons plans' },
                    { id: 'transport' as const, label: 'Transport', icone: <IconeBus /> },
                  ]}
                  actif={modeTransport ? 'transport' : modeBonsPlans ? 'bonsplans' : modeNoel ? 'noel' : mapMode}
                  onChoisir={id => {
                    if (id === 'noel') entrerNoel()
                    else if (id === 'transport') { setModeBonsPlans(false); setModeNoel(false); setModeTransport(true) }
                    else if (id === 'bonsplans') { setModeTransport(false); setModeNoel(false); setSelectedEtabId(null); setModeBonsPlans(true) }
                    // La sélection d'un commerce ne passe pas d'un mode à l'autre.
                    else { if (modeBonsPlans) setSelectedEtabId(null); setMapMode(id) }
                  }}
                />
              </div>
            )}

            {/* ── Barre d'outils de la carte, version ordinateur ─────────────
                Pleine largeur sous l'en-tête (maquette « carte-pc ») : à gauche
                les modes, au centre le bloc de l'app (Que faire, Quand,
                calendrier), à droite la zone et ses réglages. Elle remplace la
                colonne de filtres et le bloc flottant sur la carte.
                MÊME état que le téléphone (filtres, types, modes) : rien n'est
                dupliqué, seuls les exemplaires mobiles sont masqués. */}
            {showBtns && (
              <div className="pcv-only pcv-mapBarre">
                <div className="pcv-mapCtlSegs" role="tablist" aria-label="Que montre la carte">
                  {MODES.map(m => {
                    const on = !modeTransport && !modeNoel && !modeBonsPlans && mapMode === m.id
                    return (
                      <button key={m.id} role="tab" aria-selected={on} className={on ? 'pcv-mapCtlOn' : undefined}
                              onClick={() => { if (modeBonsPlans) setSelectedEtabId(null); setMapMode(m.id) }}>
                        {m.label}
                      </button>
                    )
                  })}
                  {(noelDisponible || modeNoel) && (
                    <button role="tab" aria-selected={modeNoel} onClick={entrerNoel} className={modeNoel ? 'pcv-mapCtlOn' : undefined}>
                      <IconeSapin />Noël
                    </button>
                  )}
                  <button role="tab" aria-selected={modeBonsPlans} className={modeBonsPlans ? 'pcv-mapCtlOn' : undefined}
                          onClick={() => { setModeTransport(false); setModeNoel(false); setSelectedEtabId(null); setModeBonsPlans(true) }}>
                    Bons plans
                  </button>
                  <button role="tab" aria-selected={modeTransport} onClick={() => { setModeBonsPlans(false); setModeNoel(false); setModeTransport(true) }}
                          className={modeTransport ? 'pcv-mapCtlOn' : undefined}>
                    <IconeBus />Transport
                  </button>
                </div>

                <div className="pcv-barreFlt">
                  {appMode === 'agenda' && !modeTransport && !modeBonsPlans && (
                    <DesktopMapFilters
                      filtres={filtres}
                      onFiltresChange={setFiltres}
                      evenements={evenementsZoneToutesCats}
                      categories={categoriesNoel}
                    />
                  )}
                  {appMode === 'annuaire' && !modeTransport && !modeBonsPlans && (
                    <DesktopAnnuaireFilters
                      onglet={annuaireTab}
                      etablissements={etablissementsZoneTousTypes}
                      producteurs={producteursZoneToutesCats}
                      typeActif={selectedEtabType}
                      onTypeChange={setSelectedEtabType}
                      catsActives={selectedCats}
                      onCatsChange={c => setSelectedCats(c as typeof selectedCats)}
                    />
                  )}
                </div>

                {/* La zone en cours, qui ouvre les réglages de la carte. */}
                <button type="button" className="pcv-barreZone" aria-haspopup="dialog" aria-expanded={zonePopup}
                        onClick={() => setZonePopup(o => !o)}>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M12 22s-7-7.5-7-12a7 7 0 0 1 14 0c0 4.5-7 12-7 12z" /><circle cx="12" cy="10" r="2.5" />
                  </svg>
                  <span>
                    {(zonePersoActive ? userCentre?.nom : null) ?? territoireVu?.nom ?? 'Ganges'}
                    {' · '}
                    {zonePersoActive ? rayonVu : (rayonAffichage && rayonAffichage > 0 ? rayonAffichage : rayonVu)} km
                  </span>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
                  </svg>
                </button>
              </div>
            )}



            {/* Stack boutons flottants à gauche (sous la top bar) : réglages · loupe */}
            {showBtns && (
              <div className="pcv-mapTools" style={{ position: 'absolute', top: 'calc(env(safe-area-inset-top, 0px) + 116px)', left: 14, zIndex: 200, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <button onClick={() => setZonePopup(true)} style={FBTN} aria-label="Réglages de la carte">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="3"/>
                    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
                  </svg>
                </button>
                <button onClick={() => setSearchOpen(true)} style={FBTN} aria-label="Recherche">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
                  </svg>
                </button>
              </div>
            )}

            {/* (Le « + » Publier est revenu dans la bottom nav — plus de bouton flottant ici) */}

            {/* Chip filtre texte actif — vient de la recherche du hub, retirable */}
            {/* pcv-hide : sur ordinateur, ce filtre est une puce de la ligne
                « Filtres : » en tête de liste. */}
            {showBtns && !modeBonsPlans && activeSearch.trim() && (
              <div className="pcv-hide" style={{
                position: 'absolute', top: 'calc(env(safe-area-inset-top, 0px) + 116px)', left: 64, right: 68, zIndex: 200,
                display: 'flex', justifyContent: 'flex-start',
              }}>
                <div style={{
                  display: 'inline-flex', alignItems: 'center', gap: 6,
                  maxWidth: '100%',
                  background: '#fff', border: '1px solid #E8E0D4', borderRadius: 999,
                  padding: '7px 6px 7px 12px',
                  boxShadow: '0 3px 12px rgba(0,0,0,0.12)',
                }}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#7A6A5A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                    <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
                  </svg>
                  <span style={{
                    fontSize: 12, fontWeight: 700, color: '#1A1209',
                    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                    maxWidth: 180,
                  }}>
                    {activeSearch}
                  </span>
                  <button
                    type="button"
                    onClick={clearActiveSearch}
                    aria-label="Retirer le filtre"
                    style={{
                      width: 22, height: 22, borderRadius: '50%',
                      background: '#F0EAE0', border: 'none',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      color: '#7A6A5A', cursor: 'pointer', flexShrink: 0, padding: 0,
                    }}
                  >
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
                      <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
                    </svg>
                  </button>
                </div>
              </div>
            )}
          </>
        )
      })()}

      {/* Réglages de la carte — V3 */}
      {zonePopup && (
        <>
          {/* Sur ordinateur (`pcv-zoneFond` / `pcv-zonePop`, desktop-carte.css) :
              une fenêtre de 400 px sous le bouton de zone de la barre, au lieu
              du tiroir plein écran qui monte du bas. */}
          <div
            className="pcv-zoneFond"
            onClick={() => setZonePopup(false)}
            style={{ position: 'fixed', inset: 0, zIndex: 300, background: 'rgba(26,18,9,0.55)', backdropFilter: 'blur(3px)' }}
          />
          <div className="pcv-zonePop" role="dialog" aria-label="Réglages de la carte" style={{
            position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 301,
            backgroundColor: '#fff', borderRadius: '22px 22px 0 0',
            display: 'flex', flexDirection: 'column',
            maxHeight: '88dvh',
            fontFamily: 'var(--font-body), sans-serif',
          }}>
            {/* Grabber */}
            <div className="pcv-hide" style={{ width: 40, height: 4, borderRadius: 999, background: '#E4DED2', margin: '10px auto 6px', flexShrink: 0 }} />

            {/* Header DM Serif + reset link */}
            <div style={{ padding: '8px 20px 14px', display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, flexShrink: 0 }}>
              <h2 style={{
                margin: 0, fontFamily: 'var(--font-display), Georgia, serif',
                fontSize: 22, color: '#1A1209', letterSpacing: '-0.01em', lineHeight: 1.1,
              }}>
                Réglages de la carte
              </h2>
              {zonePersoActive && (
                <button
                  onClick={() => {
                    localStorage.removeItem('pdv-zone-user')
                    setUserZoneActive(false)
                    setUserCentre(null)
                    setUserVille('')
                  }}
                  style={{ background: 'none', border: 'none', color: '#2D5A3D', fontSize: 12, fontWeight: 800, cursor: 'pointer', padding: 0, fontFamily: 'inherit' }}
                >
                  Réinitialiser
                </button>
              )}
            </div>

            {/* Scroll body */}
            <div style={{ flex: 1, overflowY: 'auto', padding: '0 16px' }}>
              {/* CENTRÉ SUR */}
              <p style={{ fontSize: 11, fontWeight: 800, color: '#7A6A5A', textTransform: 'uppercase', letterSpacing: 1, margin: '6px 4px 8px' }}>Centré sur</p>
              <div style={{
                background: '#FDFAF5', border: '1px solid #F0EAE0', borderRadius: 14,
                padding: '12px 14px', display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16,
              }}>
                <div style={{
                  width: 36, height: 36, borderRadius: 10,
                  background: '#E8F2EB', color: '#2D5A3D', flexShrink: 0,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
                    <circle cx="12" cy="10" r="3"/>
                  </svg>
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 800, color: '#1A1209', letterSpacing: '-0.01em' }}>
                    {userCentre?.nom ?? userVille ?? 'Ganges'}
                  </div>
                  <div style={{ fontSize: 11, color: '#7A6A5A', marginTop: 2 }}>
                    {zonePersoActive
                      ? 'Zone personnelle active'
                      : userZoneActive
                        ? `Ta zone est réglée sur un autre territoire — ici, celle de ${territoireVu?.nom ?? 'la ville'}`
                        : 'Zone par défaut du village'}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    value={userVille}
                    onChange={e => setUserVille(e.target.value)}
                    onKeyDown={async e => {
                      if (e.key === 'Enter' && userVille.trim()) {
                        setGeocoding(true)
                        /* Le repere suit la ville regardee : « Pau, Hérault »
                           n'existe pas, et Google rendrait n'importe quoi. */
                        const r = await fetch(`/api/admin/geocode?q=${encodeURIComponent(userVille + ', ' + (territoireVu?.nom ?? 'Hérault') + ', France')}`)
                        const d = await r.json()
                        if (d.lat) setUserCentre({ lat: d.lat, lng: d.lng, nom: userVille.trim() })
                        setGeocoding(false)
                      }
                    }}
                    placeholder="Changer…"
                    style={{ width: 110, border: '1px solid #E0D8CE', borderRadius: 10, padding: '7px 10px', fontSize: 12, outline: 'none', background: '#fff', fontFamily: 'inherit' }}
                  />
                </div>
              </div>

              {/* RAYON DE RECHERCHE */}
              <p style={{ fontSize: 11, fontWeight: 800, color: '#7A6A5A', textTransform: 'uppercase', letterSpacing: 1, margin: '14px 4px 8px' }}>Rayon de recherche</p>
              <div style={{ background: '#FDFAF5', border: '1px solid #F0EAE0', borderRadius: 14, padding: '14px 14px 16px', marginBottom: 16 }}>
                <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'center', gap: 6, marginBottom: 12 }}>
                  <span style={{ fontFamily: 'var(--font-display), Georgia, serif', fontSize: 32, color: '#2D5A3D', lineHeight: 1 }}>{rayonVu}</span>
                  <span style={{ fontSize: 13, fontWeight: 700, color: '#2D5A3D' }}>km</span>
                </div>
                <div style={{ display: 'flex', gap: 6, justifyContent: 'center', marginBottom: 12, flexWrap: 'wrap' }}>
                  {/* Jamais au-delà de la limite réglée en admin : elle est le
                      dernier choix proposé (40 km → 10, 30, 40). */}
                  {Array.from(new Set([...[10, 30, 45, 65, 100].filter(km => km < rayonMax), ...(rayonMax <= 200 ? [rayonMax] : [])])).map(km => {
                    const active = rayonVu === km
                    return (
                      <button
                        key={km}
                        onClick={() => setUserRayon(km)}
                        style={{
                          padding: '6px 12px', borderRadius: 999,
                          fontSize: 12, fontWeight: 800, cursor: 'pointer',
                          background: active ? '#2D5A3D' : '#fff',
                          color: active ? '#fff' : '#7A6A5A',
                          border: `1px solid ${active ? '#2D5A3D' : '#E5DDD2'}`,
                          fontFamily: 'inherit',
                        }}
                      >
                        {km} km
                      </button>
                    )
                  })}
                </div>
                {/* Le curseur s'arrête à la limite fixée en admin pour tous :
                    au-delà, rien ne s'afficherait (il allait jusqu'à 200). */}
                <input
                  type="range" min={5} max={rayonMax} step={5}
                  value={rayonVu}
                  onChange={e => setUserRayon(Number(e.target.value))}
                  style={{ width: '100%', accentColor: '#2D5A3D' }}
                />
              </div>

              {/* Admin : le rayon de TOUS (même réglage que « Outils zone géo »). */}
              {isAdmin && (() => {
                const km = rayonAdminEdite ?? rayonAffichage ?? 0
                const modifie = rayonAdminEdite != null && rayonAdminEdite !== rayonAffichage
                return (
                  <div style={{ background: '#FDFAF5', border: '1px solid #F0EAE0', borderRadius: 14, padding: '12px 14px 14px', marginBottom: 16 }}>
                    <div style={{ fontSize: 13, fontWeight: 800, color: '#1A1209' }}>Rayon d’affichage <span style={{ fontSize: 10, fontWeight: 800, color: '#B07E1F', background: '#FFF8E8', border: '1px solid #E8A627', borderRadius: 999, padding: '1px 6px', marginLeft: 4 }}>admin · pour tous</span></div>
                    <div style={{ fontSize: 11, color: '#7A6A5A', margin: '2px 0 10px', lineHeight: 1.45 }}>
                      Aucun événement au-delà, pour personne. Chacun règle sa zone à l’intérieur. Le même réglage que « Outils zone géo ».
                    </div>
                    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'center', gap: 6, marginBottom: 8 }}>
                      <span style={{ fontFamily: 'var(--font-display), Georgia, serif', fontSize: 28, color: '#B07E1F', lineHeight: 1 }}>{km}</span>
                      <span style={{ fontSize: 13, fontWeight: 700, color: '#B07E1F' }}>km</span>
                    </div>
                    <input
                      type="range" min={5} max={200} step={5}
                      value={km}
                      onChange={e => setRayonAdminEdite(Number(e.target.value))}
                      style={{ width: '100%', accentColor: '#B07E1F' }}
                    />
                    {modifie && (
                      <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                        <button
                          onClick={() => setRayonAdminEdite(null)}
                          style={{ flex: 1, height: 36, borderRadius: 10, border: '1px solid #E5DDD2', background: '#fff', color: '#7A6A5A', fontWeight: 800, fontSize: 12, cursor: 'pointer', fontFamily: 'inherit' }}
                        >
                          Annuler
                        </button>
                        <button
                          onClick={enregistrerRayonAdmin}
                          disabled={rayonAdminEnCours}
                          style={{ flex: 2, height: 36, borderRadius: 10, border: 'none', background: '#B07E1F', color: '#fff', fontWeight: 800, fontSize: 12, cursor: 'pointer', fontFamily: 'inherit', opacity: rayonAdminEnCours ? 0.6 : 1 }}
                        >
                          {rayonAdminEnCours ? 'Enregistrement…' : `Enregistrer ${km} km pour tous`}
                        </button>
                      </div>
                    )}
                  </div>
                )
              })()}

              {/* COMPORTEMENT */}
              <p style={{ fontSize: 11, fontWeight: 800, color: '#7A6A5A', textTransform: 'uppercase', letterSpacing: 1, margin: '14px 4px 8px' }}>Comportement</p>
              <div style={{ background: '#FDFAF5', border: '1px solid #F0EAE0', borderRadius: 14, marginBottom: 16, overflow: 'hidden' }}>
                <button
                  onClick={() => setFixedMap(!fixedMap)}
                  style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '13px 14px', border: 'none', background: 'transparent', cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left' }}
                >
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 800, color: '#1A1209' }}>Fixer la carte</div>
                    <div style={{ fontSize: 11, color: '#7A6A5A', marginTop: 2 }}>Empêche le déplacement libre.</div>
                  </div>
                  <div style={{
                    width: 36, height: 22, borderRadius: 999,
                    background: fixedMap ? '#2D5A3D' : '#E5DDD2',
                    position: 'relative', transition: 'background 0.18s', flexShrink: 0,
                  }}>
                    <div style={{
                      position: 'absolute', top: 2, left: fixedMap ? 16 : 2,
                      width: 18, height: 18, borderRadius: '50%',
                      background: '#fff', transition: 'left 0.18s',
                      boxShadow: '0 1px 2px rgba(0,0,0,0.2)',
                    }} />
                  </div>
                </button>
              </div>

              {/* Admin : la liste descend quand on touche la carte (pour tous). */}
              {isAdmin && (
                <button
                  onClick={basculerFeuilleDescend}
                  style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '12px 14px', marginBottom: 10, background: '#FDFAF5', border: '1px solid #F0EAE0', borderRadius: 14, cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left' }}
                >
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 800, color: '#1A1209' }}>La liste s’abaisse quand on touche la carte <span style={{ fontSize: 10, fontWeight: 800, color: '#B07E1F', background: '#FFF8E8', border: '1px solid #E8A627', borderRadius: 999, padding: '1px 6px', marginLeft: 4 }}>admin · pour tous</span></div>
                    <div style={{ fontSize: 11, color: '#7A6A5A', marginTop: 2, lineHeight: 1.45 }}>Elle descend au toucher de la carte et remonte au lâcher. Décoché : elle reste où elle est.</div>
                  </div>
                  <div style={{ width: 36, height: 22, borderRadius: 999, background: feuilleDescend ? '#2D5A3D' : '#E5DDD2', position: 'relative', transition: 'background 0.18s', flexShrink: 0 }}>
                    <div style={{ position: 'absolute', top: 2, left: feuilleDescend ? 16 : 2, width: 18, height: 18, borderRadius: '50%', background: '#fff', transition: 'left 0.18s', boxShadow: '0 1px 2px rgba(0,0,0,0.2)' }} />
                  </div>
                </button>
              )}

              {/* Admin : essai « aperçu sous le doigt » — pour moi ou pour tous. */}
              {isAdmin && (
                <div style={{ background: '#FDFAF5', border: '1px solid #F0EAE0', borderRadius: 14, padding: '12px 14px', marginBottom: 10 }}>
                  <div style={{ fontSize: 13, fontWeight: 800, color: '#1A1209' }}>Aperçu sous le doigt <span style={{ fontSize: 10, fontWeight: 800, color: '#5B4BB3', background: '#F1EEFF', border: '1px solid #B9AEF0', borderRadius: 999, padding: '1px 6px', marginLeft: 4 }}>essai</span></div>
                  <div style={{ fontSize: 11, color: '#7A6A5A', margin: '2px 0 10px', lineHeight: 1.45 }}>
                    Doigt posé sur un événement de la liste : il s’ouvre sous le doigt, on le parcourt en glissant, il rentre au lâcher. Remplace le clic long de sélection admin.
                  </div>
                  <div style={{ display: 'flex', background: '#F2ECE2', borderRadius: 10, padding: 3, gap: 2 }}>
                    {([['off', 'Désactivé'], ['moi', 'Pour moi'], ['tous', 'Pour tous']] as [ModeListeSuit, string][]).map(([m, libelle]) => (
                      <button key={m} onClick={() => changerApercu(m)} style={{
                        flex: 1, padding: '7px 4px', borderRadius: 8, border: 'none', cursor: 'pointer', fontFamily: 'inherit',
                        fontSize: 12, fontWeight: 800,
                        background: modeApercu === m ? '#2D5A3D' : 'transparent',
                        color: modeApercu === m ? '#fff' : '#7A6A5A',
                      }}>{libelle}</button>
                    ))}
                  </div>
                </div>
              )}

              {/* Admin : regroupement des punaises en bulles (pour tous). */}
              {isAdmin && (
                <div style={{ background: '#FDFAF5', border: '1px solid #F0EAE0', borderRadius: 14, padding: '12px 14px', marginBottom: 10 }}>
                  <div style={{ fontSize: 13, fontWeight: 800, color: '#1A1209' }}>Regroupement des punaises <span style={{ fontSize: 10, fontWeight: 800, color: '#B07E1F', background: '#FFF8E8', border: '1px solid #E8A627', borderRadius: 999, padding: '1px 6px', marginLeft: 4 }}>admin · pour tous</span></div>
                  <div style={{ fontSize: 11, color: '#7A6A5A', margin: '2px 0 10px', lineHeight: 1.45 }}>
                    Les punaises proches fusionnent en bulles chiffrées. « Aucun » peut faire ramer un vieux téléphone dézoomé.
                  </div>
                  <div style={{ display: 'flex', background: '#F2ECE2', borderRadius: 10, padding: 3, gap: 2 }}>
                    {(Object.keys(CRANS_REGROUPEMENT) as CranRegroupement[]).map(c => (
                      <button key={c} onClick={() => changerRegroupement(c)} style={{
                        flex: 1, padding: '7px 4px', borderRadius: 8, border: 'none', cursor: 'pointer', fontFamily: 'inherit',
                        fontSize: 12, fontWeight: 800,
                        background: regroupement === c ? '#2D5A3D' : 'transparent',
                        color: regroupement === c ? '#fff' : '#7A6A5A',
                      }}>{CRANS_REGROUPEMENT[c].libelle}</button>
                    ))}
                  </div>
                </div>
              )}

              {/* Admin : la liste suit la carte (Événements, Commerces). */}
              {isAdmin && (
                <div style={{ background: '#FDFAF5', border: '1px solid #F0EAE0', borderRadius: 14, padding: '12px 14px', marginBottom: 16 }}>
                  <div style={{ fontSize: 13, fontWeight: 800, color: '#1A1209' }}>La liste suit la carte <span style={{ fontSize: 10, fontWeight: 800, color: '#B07E1F', background: '#FFF8E8', border: '1px solid #E8A627', borderRadius: 999, padding: '1px 6px', marginLeft: 4 }}>admin</span></div>
                  <div style={{ fontSize: 11, color: '#7A6A5A', margin: '2px 0 10px', lineHeight: 1.45 }}>
                    Événements et Commerces : la liste ne garde que ce qui est visible sur la carte quand on zoome ou qu’on se déplace.
                  </div>
                  <div style={{ display: 'flex', background: '#F2ECE2', borderRadius: 10, padding: 3, gap: 2 }}>
                    {([['off', 'Désactivé'], ['moi', 'Pour moi'], ['tous', 'Pour tous']] as [ModeListeSuit, string][]).map(([m, libelle]) => (
                      <button key={m} onClick={() => changerListeSuit(m)} style={{
                        flex: 1, padding: '7px 4px', borderRadius: 8, border: 'none', cursor: 'pointer', fontFamily: 'inherit',
                        fontSize: 12, fontWeight: 800,
                        background: modeListeSuit === m ? '#2D5A3D' : 'transparent',
                        color: modeListeSuit === m ? '#fff' : '#7A6A5A',
                      }}>{libelle}</button>
                    ))}
                  </div>
                </div>
              )}

              {isAdmin && (
                <>
                  <div style={{ borderTop: '1px solid #F0EBE3', margin: '8px 0 12px' }} />
                  <button
                    onClick={async () => {
                      const cam = mapCameraRef.current
                      if (!cam) return
                      const pos = { lat: cam.lat, lng: cam.lng, zoom: cam.zoom }
                      const { data: { session: sess } } = await supabase.auth.getSession()
                      const tk = sess?.access_token
                      // Le cadrage appartient au territoire regarde : sans ce
                      // parametre, definir la vue de Pau ecraserait celle des
                      // Cevennes.
                      await fetch(`/api/admin/zone${slugTerritoire ? `?territoire=${encodeURIComponent(slugTerritoire)}` : ''}`, {
                        method: 'PATCH',
                        headers: {
                          'Content-Type': 'application/json',
                          ...(tk ? { Authorization: `Bearer ${tk}` } : {}),
                        },
                        body: JSON.stringify({ carte_depart_lat: pos.lat, carte_depart_lng: pos.lng, carte_depart_zoom: pos.zoom }),
                      })
                      try { localStorage.setItem(cleLocale('pdv-carte-depart', slugTerritoire, !!territoireVu?.par_defaut), JSON.stringify(pos)) } catch {}
                      setVueARestaurer(pos)
                      setAdminMapSaved(true)
                      setTimeout(() => setAdminMapSaved(false), 2000)
                    }}
                    style={{
                      width: '100%', padding: '12px', borderRadius: 14, border: 'none',
                      background: adminMapSaved ? '#2D5A3D' : '#1C3829',
                      color: '#fff', fontWeight: 700, fontSize: 13, cursor: 'pointer',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                      transition: 'background-color 0.3s', fontFamily: 'inherit',
                      marginBottom: 12,
                    }}
                  >
                    <span>{adminMapSaved ? '✓' : '📍'}</span>
                    {adminMapSaved ? 'Point de départ enregistré !' : 'Fixer le point de départ ici'}
                  </button>

                  {/* Le territoire regarde. Reserve a l'admin : un visiteur
                      reste toujours sur celui par defaut, et rien ne change
                      pour lui. Le composant se tait s'il n'y a qu'un
                      territoire. */}
                  <div style={{ marginBottom: 14 }}><TerritoirePicker /></div>

                  {/* Le style s'applique a TOUS les visiteurs, pas au seul
                      appareil : c'est pour ca qu'il est sous la barre admin,
                      avec le point de depart, et pas dans les preferences
                      d'apparence de chacun. */}
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#1A1209', marginBottom: 2 }}>
                    Fond de carte
                  </div>
                  <div style={{ fontSize: 11, color: '#7A6A5A', marginBottom: 8 }}>
                    Pour tout le monde. « Standard » est le seul qui dessine les bâtiments —
                    sans eux, une rue étroite se lit mal. Enregistré dès le clic.
                  </div>
                  <div style={{ marginBottom: 12 }}>
                    <MapStylePicker />
                  </div>
                </>
              )}
            </div>

            {/* Sticky CTA "Appliquer" */}
            <div style={{ padding: '12px 16px 16px', borderTop: '1px solid #F0EAE0', background: '#fff', flexShrink: 0, paddingBottom: 'max(20px, env(safe-area-inset-bottom, 20px))' }}>
              <button
                onClick={() => {
                  /*
                   * LE RAYON SEUL DOIT SUFFIRE.
                   *
                   * Tout etait conditionne a `userCentre`, qui n'existe que si
                   * l'on a tape une ville. Qui deplacait seulement le curseur
                   * voyait donc « Appliquer » ne RIEN faire : rien d'enregistre,
                   * l'app restait sur le rayon de l'admin, et le reglage etait
                   * perdu au rechargement. A defaut de ville choisie, on prend
                   * le centre de la zone administrative.
                   */
                  /*
                   * LE CENTRE DOIT APPARTENIR A LA VILLE QU'ON REGARDE.
                   *
                   * `userCentre` survit a un changement de territoire : en
                   * basculant sur Pau, il valait encore Ganges. Enregistrer
                   * alors sans avoir choisi de ville produisait une zone
                   * « centree sur Ganges, etiquetee Pau » — 200 km autour de
                   * Ganges appliques en vue Pau, donc plus rien a l'ecran, et
                   * aucun moyen de comprendre pourquoi.
                   *
                   * On ne reprend donc `userCentre` que s'il vaut pour CE
                   * territoire ; sinon on part du centre de la ville regardee.
                   */
                  const centre = (zonePersoActive ? userCentre : null)
                    ?? (zoneCentres[0] ? { lat: zoneCentres[0].lat, lng: zoneCentres[0].lng, nom: zoneCentres[0].nom } : null)
                    ?? { lat: GANGES.lat, lng: GANGES.lng, nom: 'Ganges' }

                  localStorage.setItem('pdv-zone-user', JSON.stringify({
                    rayon: rayonVu, nom: centre.nom, lat: centre.lat, lng: centre.lng,
                    // Une zone personnelle appartient au territoire ou elle a
                    // ete reglee : 45 km autour de Ganges n'a aucun sens en
                    // vue Pau.
                    territoire: territoireVu?.slug ?? null,
                  }))
                  setUserZoneTerritoire(territoireVu?.slug ?? null)
                  setUserRayon(rayonVu)
                  setUserCentre(centre)
                  setUserZoneActive(true)
                  // On ne recadre QUE si la personne a choisi une ville : bouger
                  // la carte parce qu'on a touche un curseur est desagreable.
                  if (zonePersoActive && userCentre) setLieuAViser({ lat: userCentre.lat, lng: userCentre.lng })
                  setZonePopup(false)
                }}
                style={{ width: '100%', padding: 14, borderRadius: 14, background: '#2D5A3D', color: '#fff', border: 'none', fontSize: 14, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontFamily: 'inherit' }}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                Appliquer
              </button>
            </div>
          </div>
        </>
      )}

      {/* FAB haut centre — mode-aware */}

      {/* ProBandeau flottant sur la carte — 2/3 largeur, se fait avaler par le sheet (zIndex 19 < 20) */}
      {(proEvents.length > 0 || herosDiapo) && appMode === 'agenda' && navTab !== 'profil' && navTab !== 'favoris' && navTab !== 'notifs' && navTab !== 'village' && (
        <div className="pcv-proBandeau" style={{
          position: 'absolute', left: 0, right: '33%',
          bottom: NAV_H + sheetPeekH,
          zIndex: 19,
          opacity: sheetMode === 'full' ? 0 : 1,
          pointerEvents: sheetMode === 'full' ? 'none' : 'auto',
          transition: 'opacity 0.2s',
        }}>
          <ProBandeau events={proEvents} onDiscover={openEvent} compact={false} heros={herosDiapo} />
        </div>
      )}


      {/* Bottom Sheet — masqué sur le hub */}
      {<BottomSheet
        /* Ordinateur : sous le compteur de la liste, la ligne des filtres
           actifs (« Filtres : [Concert ×] [Ce week-end ×] · Tout effacer ») et
           l'encart partenaire, qui flottait sur la carte. */
        enteteBureau={(() => {
          const puces: { cle: string; label: string; retirer: () => void }[] = []
          if (appMode === 'agenda') {
            const c = filtres.categories[0]
            if (c) puces.push({ cle: 'cat', label: CATEGORIES[c]?.label ?? c, retirer: () => setFiltres(f => ({ ...f, categories: [] })) })
            const d = libelleDate(filtres)
            if (d) puces.push({ cle: 'date', label: d, retirer: () => setFiltres(f => ({ ...f, date: null, dateFin: null })) })
            else if (filtres.quand !== 'toujours') puces.push({ cle: 'quand', label: QUAND.find(q => q.value === filtres.quand)?.label ?? '', retirer: () => setFiltres(f => ({ ...f, quand: 'toujours' })) })
            if (searchQuery.trim()) puces.push({ cle: 'q', label: `« ${searchQuery.trim()} »`, retirer: () => setSearchQuery('') })
          } else if (annuaireTab === 1) {
            const t = ETAB_TYPE_LIST.find(x => x.id === selectedEtabType)
            if (t) puces.push({ cle: 'type', label: t.label, retirer: () => setSelectedEtabType(null) })
            if (etabSearch.trim()) puces.push({ cle: 'q', label: `« ${etabSearch.trim()} »`, retirer: () => setEtabSearch('') })
          } else {
            const c = PRODUIT_CATS.find(x => x.id === selectedCats[0])
            if (c) puces.push({ cle: 'cat', label: c.label, retirer: () => setSelectedCats([]) })
            if (producerSearch.trim()) puces.push({ cle: 'q', label: `« ${producerSearch.trim()} »`, retirer: () => setProducerSearch('') })
          }
          const pro = appMode === 'agenda' && (proEvents.length > 0 || herosDiapo)
          if (!puces.length && !pro) return null
          return (
            <div className="pcv-only pcv-listeTete">
              {puces.length > 0 && (
                <div className="pcv-fActifs">
                  <span className="l">Filtres :</span>
                  {puces.map(p => (
                    <button key={p.cle} type="button" onClick={p.retirer} aria-label={`Retirer le filtre ${p.label}`}>
                      {p.label}<span aria-hidden>×</span>
                    </button>
                  ))}
                  {puces.length > 1 && (
                    <button type="button" className="tout" onClick={() => puces.forEach(p => p.retirer())}>Tout effacer</button>
                  )}
                </div>
              )}
              {pro && (
                <div className="pcv-listePro">
                  <ProBandeau events={proEvents} onDiscover={openEvent} compact heros={herosDiapo} />
                </div>
              )}
            </div>
          )
        })()}
        /* Le transport prend la liste, il ne se superpose pas : c'est un mode
           de la carte au meme titre qu'Evenements ou Commerces. La feuille
           garde sa poignee, ses paliers et son defilement. */
        contenuTransport={modeBonsPlans ? (
          // Le mode Bons plans prend la feuille comme le transport (cf. BonsPlansCarte).
          <ListeBonsPlans
            promos={bonsPlans}
            chargement={bonsPlansLoading}
            favIds={favorisBonsPlans.favIds}
            onFavori={favorisBonsPlans.basculer}
            onDecouvrir={setBonPlanOuvert}
            onLocaliser={p => {
              const e = p.etablissement
              if (!e || e.lat == null || e.lng == null) return
              setSelectedEtabId(e.id)
              setSheetMode('half')
              setLieuAViser({ lat: e.lat, lng: e.lng, zoom: ZOOM_FICHE, cle: e.id, avecVignette: true })
            }}
          />
        ) : modeTransport && ligneTransport && !ligneTransport.lignes.length ? (
          /*
           * Le territoire regarde n'a pas de reseau importe. Le dire comme un
           * fait, pas comme une panne : la personne comprend qu'il n'y a rien
           * a chercher, au lieu de croire que l'ecran est casse.
           */
          <div style={{ padding: '28px 22px', textAlign: 'center', fontFamily: 'var(--font-body), sans-serif' }}>
            <div style={{ fontSize: 30, marginBottom: 10 }}>🚌</div>
            <p style={{ fontWeight: 700, color: '#1A1209', fontSize: 15, margin: '0 0 6px' }}>
              Pas encore de cars {territoireVu?.nom ? `sur ${territoireVu.nom}` : 'ici'}
            </p>
            <p style={{ color: '#7A6A5A', fontSize: 13, lineHeight: 1.5, margin: 0 }}>
              Les horaires viennent du fichier officiel du réseau. Celui de ce
              territoire n&apos;est pas encore branché.
            </p>
          </div>
        ) : modeTransport && ligneTransport ? (
          <TransportPanneau
            lignes={ligneTransport.lignes}
            arrets={ligneTransport.arrets}
            trajetChoisi={trajetChoisi}
            arretsDesservis={arretsDesservis}
            onCommunesChange={majCommunes}
            onArretsRetenus={majArretsRetenus}
            onDemanderConnexion={() => openAuthModal()}
            onDemanderAbonnement={() => setUpgradePrompt({ label: 'la recherche vocale de cars', plan: 'habitants' })}
            onChoisirTrajet={choisirTrajet}
            onFermer={() => {
              setModeTransport(false)
              setArretsRetenus({ depart: null, arrivee: null })
              setTrajetChoisi(null); setTroncon(null)
            }}
          />
        ) : undefined}
        // La liste suit la carte : Événements et Commerces seulement.
        zoneListe={listeSuitActive && !modeTransport && !modeBonsPlans && (appMode === 'agenda' || annuaireTab === 1) ? zoneCarte : null}
        // « Tout voir » : la liste complète, jusqu'au prochain geste sur la carte.
        onToutVoir={() => setZoneCarte(null)}
        enteteMode={modeBonsPlans ? (
          <EnteteBonsPlans total={bonsPlans.length} types={typesBonsPlans} typeActif={typeBonsPlans} onType={setTypeBonsPlans} />
        ) : undefined}
        restoreToId={restoreToId}
        onListStateRestored={handleListStateRestored}
        evenements={evenements}
        loading={loading}
        selectedId={selectedId}
        onSelectEvent={setSelectedId}
        onViewOnMap={handleViewOnMap}
        filtres={filtres}
        onFiltresChange={setFiltres}
        categoriesProposees={categoriesNoel}
        mode={sheetMode}
        onModeChange={setSheetMode}
        sheetY={sheetY}
        sheetYRepos={sheetYRepos}
        navHeight={NAV_H}
        screenH={screenH}
        onPeekHeightChange={setSheetPeekH}
        proEvents={proEvents}
        herosDiapo={herosDiapo}
        onDiscoverPro={openEvent}
        // Bureau : ouvre la fiche en fenêtre. Mobile : mémorise l'état de
        // navigation avant que le lien de la carte change de page.
        onOpenEvent={openEvent}
        favIds={favIds}
        onToggleFav={toggleFav}
        appMode={appMode}
        onAppModeChange={setAppMode}
        producers={filteredProducers}
        producerLoading={producerLoading}
        selectedProducerId={selectedProducerId}
        onSelectProducer={setSelectedProducerId}
        onViewProducerOnMap={handleViewProducerOnMap}
        selectedCats={selectedCats}
        onSelectedCatsChange={setSelectedCats}
        availableProducerCats={availableProducerCats}
        availableProducts={availableProducts}
        producerSearch={producerSearch}
        onProducerSearchChange={setProducerSearch}
        producerFavIds={producerFavIds}
        onToggleProducerFav={toggleProducerFav}
        featuredProducers={featuredProducers}
        onOpenProducer={openProducer}
        etablissements={etablissementsAffiches}
        etablissementLoading={etablissementLoading}
        selectedEtabType={selectedEtabType}
        onEtabTypeChange={setSelectedEtabType}
        onOpenEtablissement={openEtablissement}
        selectedEtabId={selectedEtabId}
        onSelectEtab={setSelectedEtabId}
        onViewEtabOnMap={handleViewEtabOnMap}
        onEtabsDisplayedChange={setDisplayedEtabs}
        etabSearch={etabSearch}
        onEtabSearchChange={setEtabSearch}
        annuaireTab={annuaireTab}
        onAnnuaireTabChange={setAnnuaireTab}
        topBarV3
        isAdmin={isAdmin}
        apercuDoigt={apercuDoigt}
        onAdminMutated={() => mutateAgenda()}
      />}

      {/* Bon plan ouvert par-dessus la carte (mode Bons plans). « J'en profite »
          seul mène à la page Bons plans, qui porte la confirmation sur place. */}
      {bonPlanOuvert && (
        <DiscoverPromoModal
          promo={bonPlanOuvert}
          favorited={favorisBonsPlans.favIds.has(bonPlanOuvert.id)}
          onToggleFav={() => favorisBonsPlans.basculer(bonPlanOuvert.id)}
          onClose={() => setBonPlanOuvert(null)}
          onUse={() => { const id = bonPlanOuvert.id; setBonPlanOuvert(null); router.push(lienBonPlan(id, true)) }}
        />
      )}

      {/* Fiche événement en fenêtre — bureau seulement (openEvent ne la pose
          qu'au-dessus de 1024 px). */}
      {eventModalId && navTab === 'carte' && (
        <DesktopEventModal
          id={eventModalId}
          onClose={fermerFicheCarte}
          href={(() => { const e = evenementsConnusRef.current.find(x => x.id === eventModalId); return e ? lienEvenement(e) : undefined })()}
          retour={`${evenements.length} événement${evenements.length > 1 ? 's' : ''}`}
        />
      )}

      {/* Favoris — panneau inline au-dessus de la carte */}
      {navTab === 'favoris' && (
        <div className="pcv-panel" style={{
          position: 'absolute', top: 0, left: 0, right: 0, bottom: NAV_H,
          zIndex: 25, overflowY: 'auto', backgroundColor: 'var(--creme)',
        }}>
          <FavorisView
            events={allEvenements.filter(e => favIds.includes(e.id))}
            onToggleFav={toggleFav}
            onOpenProducer={openProducer}
            onOpenEtablissement={openEtablissement}
          />
        </div>
      )}

      {/* Notifications — panneau inline au-dessus de la carte */}
      {navTab === 'notifs' && (
        <div className="pcv-panel" style={{
          position: 'absolute', top: 0, left: 0, right: 0, bottom: NAV_H,
          zIndex: 25, overflowY: 'auto', backgroundColor: 'var(--creme)',
        }}>
          <NotificationsView
            notifications={notifications}
            loading={notifLoading}
            loaded={notifLoaded}
            onOpen={fetchNotifs}
            onMarkRead={markNotifRead}
            onMarkAllRead={markAllNotifsRead}
            onDelete={removeNotif}
            onOpenProducer={openProducer}
            onBack={() => handleNavTab('accueil')}
            initialPostId={notifPostId}
            onInitialPostConsumed={() => setNotifPostId(null)}
          />
        </div>
      )}

      {/* Profil — panneau inline au-dessus de la carte (refonte V3 — hybride social) */}
      {navTab === 'profil' && (
        <div className="pcv-panel" style={{
          position: 'absolute', top: 0, left: 0, right: 0, bottom: NAV_H,
          zIndex: 25, overflowY: 'auto', backgroundColor: 'var(--creme)',
        }}>
          <ProfilHybridView
            onOpenNotifs={() => handleNavTab('notifs')}
            notifUnread={notifCount}
          />
        </div>
      )}

      {/* Décor du thème saisonnier : FIXE, sous le panneau du Village (rendu
          transparent) — le fil défile par-dessus. Téléphone seulement.
          Un voile sombre par-dessus, plus marqué en haut et en bas : le titre
          blanc du haut doit se lire sur les zones claires du décor. */}
      {navTab === 'village' && fondVillageTheme && (
        <div aria-hidden className="pcv-hide" style={{
          position: 'absolute', top: 0, left: 0, right: 0, bottom: NAV_H, zIndex: 24,
          pointerEvents: 'none', backgroundColor: 'var(--creme)',
          backgroundImage: `linear-gradient(to bottom, rgba(0,0,0,0.5) 0%, rgba(0,0,0,0) 33%, rgba(0,0,0,0) 67%, rgba(0,0,0,0.5) 100%), url(${fondVillageTheme})`,
          backgroundSize: 'cover', backgroundPosition: 'center top',
        }} />
      )}
      {/* Village — mur du village (refonte app simple) */}
      {navTab === 'village' && (
        <div ref={villagePanelRef} className="pcv-panel" onScroll={e => {
          const el = e.currentTarget
          const auBout = el.scrollTop + el.clientHeight >= el.scrollHeight - 24
          if (auBout !== villageAuBout) setVillageAuBout(auBout)
          // Le haut des effets arrive à mesure que la barre du haut sort :
          // 0 tant qu'elle est entière, 1 une fois partie. Écrit sur la bande
          // de flou elle-même : ni état React, ni variable sur <html>.
          majBordsHaut(el)
          // Le voile du bas s'efface pendant le défilement. Marqué sur le
          // voile lui-même (globals.css, .lpv-voile-bas) et non par un état
          // React : chaque début et fin de défilement recalculait toute la
          // page, carte comprise — ~60 ms d'à-coup sur un téléphone moyen.
          const voile = voileVillageRef.current
          if (voile && voile.dataset.defile !== '1') voile.dataset.defile = '1'
          clearTimeout(finDefileVillage.current)
          finDefileVillage.current = setTimeout(() => { if (voileVillageRef.current) voileVillageRef.current.dataset.defile = '0' }, 250)
        }} style={{
          position: 'absolute', top: 0, left: 0, right: 0, bottom: NAV_H,
          // overflowX hidden : les blocs penchés du tambour s'élargissent au
          // bord de l'écran, et la page semblait pouvoir défiler de côté.
          zIndex: 25, overflowY: 'auto', overflowX: 'hidden',
          backgroundColor: fondVillageTheme ? 'transparent' : 'var(--creme)',
        }}>
          <TambourContexte.Provider value={effetsVillage.courbe || effetsVillage.enfoncement}>
          <VillageView
            onOpenProfil={() => setNavTab('profil')}
            onOpenSplash={() => setSplashOpen(true)}
            onOpenNotifs={() => handleNavTab('notifs')}
            unreadCount={notifCount}
            onOpenAgendaToday={() => { enterAgendaToday(); setSheetMode('half') }}
            onUpgradePrompt={(plan, label) => setUpgradePrompt({ plan, label })}
          />
          </TambourContexte.Provider>
        </div>
      )}
      {/* VOILE DE BAS DE PAGE — la couleur du fond qui monte en s'effaçant
          juste au-dessus de la barre. Les tuiles du cinéma démarrent au ras
          de la barre : légèrement voilées, elles disent « il y a une suite,
          descends ». Crème et non blanc : c'est le fond du Village, un blanc
          y ferait une bande. S'efface pendant le défilement et tout en bas,
          pour ne pas manger le dernier élément. Téléphone seulement (pcv-hide). */}
      {navTab === 'village' && (effetsVillage.flou || effetsVillage.vignette !== 'aucune') && (
        <FlouBords bas={NAV_H} auBout={villageAuBout} reglages={effetsVillage} refHaut={flouHautRef} refVignette={vignetteRef} barre={barreVillage} />
      )}
      {navTab === 'village' && effetsVillage.voile !== 'aucun' && (
        <div ref={voileVillageRef} aria-hidden className="pcv-hide lpv-voile-bas" style={{
          position: 'absolute', left: 0, right: 0, bottom: NAV_H, height: 56,
          zIndex: 27, pointerEvents: 'none',
          // Sa couleur se règle en admin (crème = le fond, blanc, noir).
          background: effetsVillage.voile === 'blanc' ? 'linear-gradient(to top, rgba(255,255,255,1), rgba(255,255,255,0))'
            : effetsVillage.voile === 'noir' ? 'linear-gradient(to top, rgba(0,0,0,.55), rgba(0,0,0,0))'
            : 'linear-gradient(to top, var(--creme) 0%, rgba(0,0,0,0) 100%)',
          // Part VITE dès qu'on fait défiler (on veut voir ce qui monte),
          // revient DOUCEMENT une fois le doigt au repos. Le « pendant le
          // défilement » passe par data-defile (cf. onScroll du panneau).
          opacity: villageAuBout ? 0 : 1,
          transition: villageAuBout ? 'opacity .15s ease-out' : 'opacity 1.2s ease-in-out',
        }} />
      )}

      {/* Fiches producteur/établissement : sous-étape 5.2 — rendues via
          intercepting routes Next.js dans le slot @modal du root layout.
          Plus de rendu local : router.push('/producteur/[id]') depuis la
          carte ouvre la fiche par-dessus children sans démonter la home. */}

      <MaxSplash events={splashEvents} loading={loading} passer={!!arriveeSurEvenement.current} />

      {/* Splash éditorial — « salon » d'entrée (obligatoire pour l'instant) */}
      {splashOpen && (
        <EditorialSplash
          onExplore={() => {
            setSplashOpen(false)
            // « Explorer la Place » mène à la page d'arrivée réglée en admin :
            // c'est la même porte que celle du lancement, il n'y a pas de
            // raison qu'elle donne sur autre chose.
            const page = lireEntreeEnCache().page
            if (page === 'village') setNavTab('village')
            else if (page === 'promotions') router.push('/promotions')
            else if (page === 'annonces')   router.push('/annonces')
            else if (window.matchMedia('(min-width: 1024px)').matches) {
              // Sur ordinateur, « la carte » veut dire Le village : c'est
              // l'accueil de la version bureau. Même point de rupture que
              // desktop.css.
              setNavTab('village')
            } else {
              enterAgenda()
            }
          }}
          onRubrique={(href) => { setSplashOpen(false); router.push(href) }}
          onToday={() => { setSplashOpen(false); enterAgendaToday(); setSheetMode('half') }}
          isAdmin={isAdmin}
        />
      )}

      {showWelcome && <WelcomeModal onClose={() => {
        setShowWelcome(false)
        localStorage.setItem('pdv-welcome-shown', '1')
      }} />}

      {commerceFormOpen && <CommerceRequestModal onClose={() => setCommerceFormOpen(false)} />}
      {infoOpen && <AppInfoModal onClose={() => setInfoOpen(false)} />}

      {/* Modale recherche globale — accessible depuis hub (loupe header) et carte (loupe gauche) */}
      {/* Montée seulement ouverte : fermée elle ne rendait rien, et elle se
          remet à zéro à chaque ouverture de toute façon. */}
      {searchOpen && (
        <HubSearchModal
          open={searchOpen}
          onClose={() => setSearchOpen(false)}
          onViewAll={handleSearchViewAll}
        />
      )}

      {/* Modale "Publier" — 5 options (event, annonce, capture, commerce, producteur) */}
      {fabOpen && (
        <PublishMenuModal
          open={fabOpen}
          onClose={() => setFabOpen(false)}
          onPick={handlePublishPick}
        />
      )}

      {/* Bottom Nav — composant unifié, navigation par state interne via onNavigate */}
      <BottomNavBar
        activeTab={navTab}
        onNavigate={(id) => handleNavTab(id as NavTab)}
        onPlus={handlePublierClick}
      />

    </div>
  )
}

