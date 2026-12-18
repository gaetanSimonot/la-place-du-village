import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import PageAgendaPublic from '@/components/PageAgendaPublic'
import NoelVitrine, { NoelBandeau } from '@/components/NoelVitrine'
import { aLaCommune, evenementsDeNoel, navNoel, suiteDuResume, typeParSlug, dansLeTerritoire, territoirePublic, PAR_PAGE } from '@/lib/agendaPublic'
import { territoireParSlug } from '@/lib/territoires'
import { immanquablesDe, jusquAu, vitrineDe, type DefRangee } from '@/lib/vitrineAgenda'
import { SITE } from '@/lib/seo'
import type { Evenement } from '@/lib/types'

/** Toujours lue fraîche : à jour à chaque ouverture (choix du 27/11). */
export const revalidate = 0

type Props = {
  params: Promise<{ territoire: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

/**
 * /agenda/<territoire>/noel[?type=marches] — « Que faire à Noël dans les
 * Cévennes ? » : tous les rendez-vous de Noël du périmètre (marchés,
 * concerts, crèches, Père Noël…), filtrables par type en haut. Page faite
 * pour être partagée. Territoire fermé (Pau) ou type inconnu → 404.
 *
 * Sans filtre, la page s'ouvre sur la vitrine (maquette « B — Les
 * immanquables ») : la sélection en grand, une rangée par catégorie, puis
 * « Tout le programme ». « Les N → » et le 📍 des cartouches mènent à la
 * CARTE DE NOËL (le mode Noël de la carte, ?noel=1) : pas de pages en plus.
 */
async function lire(params: Props['params'], searchParams: Props['searchParams']) {
  const { territoire } = await params
  const sp = await searchParams
  const typeSlug = typeof sp.type === 'string' ? sp.type : null
  const communeSlug = typeof sp.commune === 'string' && /^[a-z0-9-]{1,80}$/.test(sp.commune) ? sp.commune : null
  const t = await territoireParSlug(territoire)
  if (!t || !t.actif || !territoirePublic(t)) return null
  const type = typeSlug ? typeParSlug(typeSlug) : null
  if (typeSlug && !type) return null
  let [evenements, nav] = await Promise.all([
    evenementsDeNoel(t.slug, type?.cat, communeSlug),
    navNoel(t, type, communeSlug),
  ])
  // Une commune qui n'a aucun rendez-vous de Noël (ou mal écrite) : on
  // l'ignore et on montre tout, plutôt qu'une page vide.
  if (communeSlug && !nav.communeNom) {
    ;[evenements, nav] = await Promise.all([evenementsDeNoel(t.slug, type?.cat), navNoel(t, type, null)])
    return { t, type, communeSlug: null, evenements, nav }
  }
  return { t, type, communeSlug, evenements, nav }
}

const titreDe = (t: { slug: string; nom: string }, type: { nom: string } | null, commune: string | null) => {
  const ou = commune ? aLaCommune(commune) : dansLeTerritoire(t)
  return type ? `Noël ${ou} : ${type.nom.toLowerCase()}` : `Que faire à Noël ${ou} ?`
}

/* ── La vitrine (lib/vitrineAgenda) ───────────────────────────────────── */

/**
 * Les rangées : une par catégorie de la carte de Noël, pour que « Les N » soit
 * ce que la carte montre. Mêmes catégories que CATEGORIES_NOEL (lib/agendaPublic) :
 * ce sont les seules que « Que faire » propose sur la carte de Noël.
 */
const RANGEES: DefRangee[] = [
  { cle: 'marche', titre: 'Marchés de Noël', sousTitre: 'Artisans, producteurs, vin chaud', fond: '#FEF3E2' },
  { cle: 'fete', titre: 'Illuminations & fêtes', sousTitre: 'Lancements, parades, santons', fond: '#FCE4EC' },
  { cle: 'atelier', titre: 'Ateliers de Noël', sousTitre: 'Créations, contes, pour petits et grands', fond: '#E3F0FB' },
  { cle: 'concert', titre: 'Concerts de Noël', sousTitre: 'Chorales, philharmonies, veillées', fond: '#FDECEA' },
]

/** Marchés et fêtes : les grands rendez-vous de la saison, en tête des immanquables. */
const PHARES = ['marche', 'fete'] as const

const vitrineNoel = (evts: Evenement[]) => vitrineDe(evts, {
  rangees: RANGEES,
  hrefCarte: cat => `/?mode=agenda&noel=1&cat=${cat}`,
  phares: PHARES,
  // Le bandeau sous le titre : marchés, fêtes, concerts — ceux qui en ont.
  chiffres: [{ cle: 'marche', un: 'marché', plusieurs: 'marchés' }, { cle: 'fete', un: 'fête', plusieurs: 'fêtes' }, { cle: 'concert', un: 'concert', plusieurs: 'concerts' }],
})

/**
 * La phrase d'intro du héros (ordinateur) : « Marchés, illuminations, ateliers
 * et concerts dans les Cévennes, jusqu’au 3 janvier. » — la date est celle du
 * dernier rendez-vous de la liste.
 */
function chapoDe(evts: Evenement[], ou: string): string {
  const fin = jusquAu(evts)
  return `Marchés, illuminations, ateliers et concerts ${ou}${fin ? `, ${fin}` : ''}.`
}

/* ── La page ───────────────────────────────────────────────────────────── */

/** Images de partage faites à la main, par territoire (1200×630, < 600 Ko pour WhatsApp). */
const OG_NOEL: Record<string, { url: string; alt: string }> = {
  cevennes: { url: '/og/noel-cevennes.jpg', alt: "L'agenda de Noël des Cévennes — marchés, illuminations, concerts, ateliers" },
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const p = await lire(params, searchParams)
  if (!p) return { title: 'La Place', robots: { index: false } }
  const n = p.evenements.length
  // Cévennes : l'image de partage faite pour la page. Ailleurs : la première immanquable.
  const ogFixe = OG_NOEL[p.t.slug]
  const imm = immanquablesDe(p.evenements, PHARES)[0]?.image_url
  const images = ogFixe
    ? [{ url: `${SITE}${ogFixe.url}`, width: 1200, height: 630, alt: ogFixe.alt }]
    : imm && /^https:\/\//.test(imm) ? [{ url: imm }] : undefined
  return {
    title: `${titreDe(p.t, p.type, p.nav.communeNom)} Marchés de Noël, animations — La Place`,
    description: n
      ? `${n} rendez-vous de Noël ${dansLeTerritoire(p.t)} : marchés de Noël, concerts, crèches, Père Noël… ${p.evenements.slice(0, 3).map(e => e.titre).join(', ')}…`
      : `Les marchés de Noël et animations de Noël ${dansLeTerritoire(p.t)}, sur La Place.`,
    // Une seule adresse pour Google : la page entière. Les filtres sont pour le visiteur.
    alternates: { canonical: `${SITE}/agenda/${p.t.slug}/noel` },
    openGraph: {
      title: titreDe(p.t, p.type, p.nav.communeNom), url: `${SITE}/agenda/${p.t.slug}/noel`, siteName: 'La Place', type: 'website',
      ...(images ? { images } : {}),
    },
    ...(images ? { twitter: { card: 'summary_large_image', images: images.map(i => i.url) } } : {}),
  }
}

export default async function Noel({ params, searchParams }: Props) {
  const p = await lire(params, searchParams)
  if (!p) notFound()
  const n = p.evenements.length
  const { communes, communeNom, toutesCommunes, ...nav } = p.nav
  /*
   * Un filtre (type, commune) ne change QUE « Tout le programme » : le haut
   * de page (titre, chiffres, immanquables, rangées) reste celui de la page
   * entière, calculé sur tous les rendez-vous. Avant, filtrer faisait
   * disparaître tout ça et la page changeait de mise en page sous les yeux.
   */
  const filtre = !!p.type || !!p.communeSlug
  const tous = filtre ? await evenementsDeNoel(p.t.slug) : p.evenements
  const v = tous.length > 0 ? vitrineNoel(tous) : null
  const ou = dansLeTerritoire(p.t)
  // « dans les Cévennes » → « dans les <em>Cévennes</em> » : le nom en couleur.
  const [avant, nom] = ou.endsWith(p.t.nom) ? [ou.slice(0, -p.t.nom.length), p.t.nom] : [ou + ' ', '']
  const sousTitreProgramme = `${n} événement${n > 1 ? 's' : ''}${filtre ? [p.type ? ` · ${p.type.nom.toLowerCase()}` : '', communeNom ? ` · ${communeNom}` : ''].join('') : ''}, du plus proche au plus lointain`
  return (
    <PageAgendaPublic
      titre={titreDe(p.t, p.type, p.nav.communeNom)}
      titreH1={<>Que faire à Noël<br />{avant}{nom && <em style={{ fontStyle: 'normal', color: '#C84B2F' }}>{nom}</em>} ?</>}
      arianeIci="Noël"
      resume={{ n: tous.length, suite: suiteDuResume(tous.length, nav.onglets.map(o => ({ ...o, actif: false }))) }}
      ordinateur
      heros={v ? (
        <NoelBandeau chiffres={v.chiffres} hrefCarte="/?mode=agenda&noel=1" titre={titreDe(p.t, null, null)} />
      ) : undefined}
      chapo={v ? chapoDe(tous, ou) : undefined}
      vitrine={v ? <NoelVitrine immanquables={v.immanquables} rangees={v.rangees} /> : undefined}
      programme={{ titre: 'Tout le programme', sousTitre: sousTitreProgramme }}
      garderDefilement
      paramsCarte="noel=1"
      evenements={p.evenements.slice(0, PAR_PAGE)}
      total={n}
      source={{ niveau: 'noel', slug: p.t.slug, ...(p.type ? { type: p.type.slug } : {}), ...(p.communeSlug ? { commune: p.communeSlug } : {}) }}
      vide="Rien de prévu pour Noël pour l’instant. La carte montre tout ce qui vient."
      {...nav}
      filtreCommune={{
        communes,
        actuelle: p.communeSlug && communeNom ? { slug: p.communeSlug, nom: communeNom } : null,
        toutes: toutesCommunes,
      }}
    />
  )
}
